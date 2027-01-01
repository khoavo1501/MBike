<?php

namespace Tests\Feature\Modules;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Notify\Contracts\MailServiceInterface;
use App\Modules\Notify\Events\ComplaintUpdated;
use App\Modules\Notify\Events\OrderPlaced;
use App\Modules\Notify\Events\OrderStatusChanged;
use App\Modules\Notify\Mail\ComplaintUpdatedMail;
use App\Modules\Notify\Mail\OrderConfirmationMail;
use App\Modules\Notify\Mail\OrderStatusChangedMail;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class NotifyEventsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
    }

    public function test_order_placed_event_creates_notification_and_sends_mail(): void
    {
        Mail::fake();

        $customer = User::factory()->create(['email' => 'buyer@example.com']);

        OrderPlaced::dispatch(
            $customer->id,
            'buyer@example.com',
            ['id' => 101, 'code' => 'ORD-2026-001', 'grand_total' => 12500000]
        );

        $this->assertDatabaseHas('notifications', [
            'user_id' => $customer->id,
            'type' => 'order_status',
            'title' => 'Đặt hàng thành công',
        ]);

        Mail::assertSent(OrderConfirmationMail::class, fn (OrderConfirmationMail $mail) => $mail->hasTo('buyer@example.com'));
    }

    public function test_order_status_changed_event_creates_notification_and_sends_mail(): void
    {
        Mail::fake();

        $customer = User::factory()->create(['email' => 'buyer@example.com']);

        OrderStatusChanged::dispatch(
            $customer->id,
            'buyer@example.com',
            ['id' => 101, 'code' => 'ORD-2026-001'],
            'pending',
            'confirmed'
        );

        $this->assertDatabaseHas('notifications', [
            'user_id' => $customer->id,
            'type' => 'order_status',
            'title' => 'Cập nhật trạng thái đơn hàng',
        ]);

        Mail::assertSent(OrderStatusChangedMail::class, function (OrderStatusChangedMail $mail): bool {
            return $mail->hasTo('buyer@example.com')
                && $mail->fromStatus === 'pending'
                && $mail->toStatus === 'confirmed';
        });
    }

    public function test_complaint_updated_event_and_controller_trigger_notification_and_mail(): void
    {
        Mail::fake();

        $customer = User::factory()->create(['email' => 'c@example.com']);
        $customer->assignRole(RoleName::Customer->value);

        $staff = User::factory()->create(['username' => 'st001']);
        $staff->assignRole(RoleName::Staff->value);

        $complaintRes = $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/complaints', [
                'subject' => 'Lỗi giao hàng',
                'description' => 'Thiếu phụ kiện đi kèm.',
            ])
            ->assertCreated();

        $complaintId = $complaintRes->json('data.id');

        $this->actingAs($staff, 'sanctum')
            ->patchJson("/api/v1/internal/complaints/{$complaintId}/status", [
                'status' => 'processing',
                'note' => 'Đang kiểm tra kho.',
            ])
            ->assertOk();

        $this->assertDatabaseHas('notifications', [
            'user_id' => $customer->id,
            'type' => 'complaint_update',
        ]);

        Mail::assertSent(ComplaintUpdatedMail::class, fn (ComplaintUpdatedMail $mail) => $mail->hasTo('c@example.com'));

        // Direct event dispatch works as well
        ComplaintUpdated::dispatch($customer->id, 'c@example.com', ['id' => $complaintId, 'code' => 'KN123', 'status' => 'resolved'], 'Hoàn tất');
        Mail::assertSent(ComplaintUpdatedMail::class, 2);
    }

    public function test_mail_failure_does_not_break_notification_creation(): void
    {
        $customer = User::factory()->create(['email' => 'c@example.com']);

        $this->app->instance(MailServiceInterface::class, new class implements MailServiceInterface
        {
            public function sendOtp(string $toEmail, string $otpCode, string $purpose = 'reset_password', int $expiresInMinutes = 10): void {}

            public function sendEmailVerification(string $toEmail, string $userName, string $verificationUrlOrToken): void {}

            public function sendOrderConfirmation(string $toEmail, array $orderData): void
            {
                throw new \RuntimeException('SMTP down');
            }

            public function sendOrderStatusChanged(string $toEmail, array $orderData, string $fromStatus, string $toStatus): void
            {
                throw new \RuntimeException('SMTP down');
            }

            public function sendComplaintUpdated(string $toEmail, array $complaintData): void
            {
                throw new \RuntimeException('SMTP down');
            }

            public function sendBill(
                string $toEmail,
                string $pdfPath,
                string $invoiceNo,
                array $orderDetails = [],
            ): void {}
        });

        ComplaintUpdated::dispatch($customer->id, 'c@example.com', ['id' => 7, 'code' => 'KN007', 'status' => 'processing'], 'Đang xử lý');

        $this->assertDatabaseHas('notifications', [
            'user_id' => $customer->id,
            'type' => 'complaint_update',
        ]);
    }
}
