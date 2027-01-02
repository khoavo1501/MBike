<?php

namespace Tests\Feature\Modules;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Order\Models\Order;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;

class CustomerRefundHistoryTest extends CartModuleTestCase
{
    public function test_guest_cannot_view_refunds(): void
    {
        $this->getJson('/api/v1/refunds')->assertUnauthorized();
    }

    public function test_customer_sees_only_own_refunds(): void
    {
        $mine = $this->customerWithRefund('MINE');
        $this->customerWithRefund('OTHER');

        Sanctum::actingAs($mine);

        $this->getJson('/api/v1/refunds')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.order_code', 'MINE')
            ->assertJsonPath('data.0.amount', 1000)
            ->assertJsonMissingPath('data.0.provider_ref')
            ->assertJsonMissingPath('data.0.error_message');
    }

    private function customerWithRefund(string $code): User
    {
        $customer = User::factory()->create();
        $customer->assignRole(RoleName::Customer->value);

        $order = Order::query()->create([
            'order_code' => $code,
            'channel' => 'online',
            'user_id' => $customer->id,
            'status' => 'returned',
            'payment_status' => 'refunded',
            'payment_method' => 'stripe',
            'receiver_name' => 'Test',
            'receiver_phone' => '0901234567',
            'shipping_address' => '1 Test Street',
            'subtotal' => 1000,
            'shipping_fee' => 0,
            'discount_total' => 0,
            'grand_total' => 1000,
        ]);

        $paymentId = DB::table('payments')->insertGetId([
            'order_id' => $order->id,
            'method' => 'stripe',
            'provider' => 'stripe',
            'provider_ref' => 'pi_'.$code,
            'amount' => 1000,
            'currency' => 'VND',
            'status' => 'refunded',
            'paid_at' => now(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        DB::table('refunds')->insert([
            'payment_id' => $paymentId,
            'order_id' => $order->id,
            'amount' => 1000,
            'reason' => 'Test',
            'status' => 'succeeded',
            'provider_ref' => 're_'.$code,
            'requested_by' => $customer->id,
            'created_at' => now(),
        ]);

        return $customer;
    }
}
