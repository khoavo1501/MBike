<?php

namespace Tests\Feature\Modules;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Notify\Contracts\MailServiceInterface;
use App\Modules\Notify\Mail\PosBillMail;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Mockery;
use Tests\TestCase;

class PosBillEmailTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
        Storage::fake('local');
        Mail::fake();
    }

    public function test_staff_can_send_paid_pos_bill_pdf_to_customer_email(): void
    {
        $staff = $this->userWithRole(RoleName::Staff);
        $orderId = $this->createPosOrder('paid');

        $this->withToken($staff->createToken('pos-bill-test')->plainTextToken)
            ->postJson("/api/v1/internal/pos/bills/{$orderId}/email", ['email' => 'walkin@example.com'])
            ->assertOk()
            ->assertJsonPath('data.email', 'walkin@example.com');

        Mail::assertSent(PosBillMail::class, function (PosBillMail $mail): bool {
            $html = $mail->render();

            return $mail->hasTo('walkin@example.com')
                && count($mail->attachments()) === 1
                && str_contains($html, 'Mã đơn hàng')
                && str_contains($html, 'POS-BILL-')
                && str_contains($html, 'Tổng thanh toán')
                && str_contains($html, 'STRIPE');
        });

        $invoice = DB::table('invoices')->where('order_id', $orderId)->first();
        $this->assertNotNull($invoice?->pdf_path);
        Storage::disk('local')->assertExists($invoice->pdf_path);
    }

    public function test_invalid_email_is_rejected(): void
    {
        $staff = $this->userWithRole(RoleName::Staff);
        $orderId = $this->createPosOrder('paid');

        $this->withToken($staff->createToken('pos-bill-test')->plainTextToken)
            ->postJson("/api/v1/internal/pos/bills/{$orderId}/email", ['email' => 'not-an-email'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('email');

        Mail::assertNothingSent();
    }

    public function test_customer_cannot_send_pos_bill_email(): void
    {
        $customer = $this->userWithRole(RoleName::Customer);
        $orderId = $this->createPosOrder('paid');

        $this->withToken($customer->createToken('pos-bill-test')->plainTextToken)
            ->postJson("/api/v1/internal/pos/bills/{$orderId}/email", ['email' => 'walkin@example.com'])
            ->assertForbidden();

        Mail::assertNothingSent();
    }

    public function test_unpaid_pos_order_cannot_send_bill_email(): void
    {
        $staff = $this->userWithRole(RoleName::Staff);
        $orderId = $this->createPosOrder('unpaid');

        $this->withToken($staff->createToken('pos-bill-test')->plainTextToken)
            ->postJson("/api/v1/internal/pos/bills/{$orderId}/email", ['email' => 'walkin@example.com'])
            ->assertConflict();

        Mail::assertNothingSent();
    }

    public function test_staff_can_download_a_paid_pos_bill_pdf(): void
    {
        $staff = $this->userWithRole(RoleName::Staff);
        $orderId = $this->createPosOrder('paid');

        $this->withToken($staff->createToken('pos-bill-test')->plainTextToken)
            ->get("/api/v1/internal/pos/bills/{$orderId}/pdf")
            ->assertOk()
            ->assertHeader('Content-Type', 'application/pdf')
            ->assertSee('%PDF-', false);
    }

    public function test_customer_cannot_download_a_pos_bill_pdf(): void
    {
        $customer = $this->userWithRole(RoleName::Customer);
        $orderId = $this->createPosOrder('paid');

        $this->withToken($customer->createToken('pos-bill-customer')->plainTextToken)
            ->getJson("/api/v1/internal/pos/bills/{$orderId}/pdf")
            ->assertForbidden();
    }

    public function test_unpaid_pos_order_cannot_download_a_bill_pdf(): void
    {
        $staff = $this->userWithRole(RoleName::Staff);
        $orderId = $this->createPosOrder('unpaid');

        $this->withToken($staff->createToken('pos-bill-unpaid')->plainTextToken)
            ->getJson("/api/v1/internal/pos/bills/{$orderId}/pdf")
            ->assertConflict();
    }

    public function test_online_order_cannot_download_a_pos_bill_pdf(): void
    {
        $staff = $this->userWithRole(RoleName::Staff);
        $orderId = $this->createPosOrder('paid', channel: 'online');

        $this->withToken($staff->createToken('pos-bill-online')->plainTextToken)
            ->getJson("/api/v1/internal/pos/bills/{$orderId}/pdf")
            ->assertNotFound();
    }

    public function test_repeated_download_reuses_one_invoice_with_discounted_total(): void
    {
        $staff = $this->userWithRole(RoleName::Staff);
        $orderId = $this->createPosOrder(
            'paid',
            discountTotal: 300,
            grandTotal: 2200,
        );
        $token = $staff->createToken('pos-bill-repeat')->plainTextToken;

        $first = $this->withToken($token)
            ->get("/api/v1/internal/pos/bills/{$orderId}/pdf")
            ->assertOk()
            ->assertHeader('Content-Type', 'application/pdf');
        $invoiceId = DB::table('invoices')->where('order_id', $orderId)->value('id');

        $second = $this->withToken($token)
            ->get("/api/v1/internal/pos/bills/{$orderId}/pdf")
            ->assertOk()
            ->assertHeader('Content-Type', 'application/pdf');

        $this->assertSame($first->getContent(), $second->getContent());
        $this->assertDatabaseCount('invoices', 1);
        $this->assertDatabaseHas('invoices', [
            'id' => $invoiceId,
            'order_id' => $orderId,
            'total' => 2200,
        ]);
        $this->assertDatabaseHas('orders', [
            'id' => $orderId,
            'subtotal' => 2500,
            'discount_total' => 300,
            'grand_total' => 2200,
        ]);
    }

    public function test_mail_delivery_errors_return_a_localized_response(): void
    {
        $staff = $this->userWithRole(RoleName::Staff);
        $orderId = $this->createPosOrder('paid');
        $mailService = Mockery::mock(MailServiceInterface::class);
        $mailService->shouldReceive('sendBill')->once()->andThrow(new \RuntimeException('SMTP failed'));
        $this->app->instance(MailServiceInterface::class, $mailService);

        $this->withToken($staff->createToken('pos-bill-test')->plainTextToken)
            ->postJson("/api/v1/internal/pos/bills/{$orderId}/email", ['email' => 'walkin@example.com'])
            ->assertStatus(502)
            ->assertJsonPath('message', 'Không thể gửi email bill lúc này. Vui lòng thử lại.');
    }

    private function userWithRole(RoleName $role): User
    {
        $user = User::factory()->create();
        $user->assignRole($role->value);

        return $user;
    }

    private function createPosOrder(
        string $paymentStatus,
        string $channel = 'pos',
        int $discountTotal = 0,
        int $grandTotal = 2500,
    ): int {
        return (int) DB::table('orders')->insertGetId([
            'order_code' => 'POS-BILL-'.strtoupper(bin2hex(random_bytes(5))),
            'channel' => $channel,
            'status' => $paymentStatus === 'paid' ? 'completed' : 'pending',
            'payment_status' => $paymentStatus,
            'payment_method' => 'stripe',
            'receiver_name' => 'Walk-in customer',
            'receiver_phone' => '0901234567',
            'shipping_address' => 'In-store purchase',
            'subtotal' => 2500,
            'shipping_fee' => 0,
            'discount_total' => $discountTotal,
            'grand_total' => $grandTotal,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }
}
