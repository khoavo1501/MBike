<?php

namespace Tests\Feature\Modules;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Order\Models\Order;

class CustomerOrderRequestFeatureTest extends CartModuleTestCase
{
    public function test_customer_can_submit_cancel_and_return_requests_for_eligible_orders(): void
    {
        $customer = $this->makeCustomer('order-requests@example.com');
        $cancelOrder = $this->createOrder($customer, 'confirmed');
        $returnOrder = $this->createOrder($customer, 'delivered');

        foreach ([
            [$cancelOrder, 'cancel'],
            [$returnOrder, 'return'],
        ] as [$order, $type]) {
            $this->actingAs($customer, 'sanctum')
                ->postJson("/api/v1/orders/{$order->id}/return-request", [
                    'type' => $type,
                    'reason' => 'Khách đề nghị xử lý đơn hàng.',
                ])
                ->assertCreated()
                ->assertJsonPath('data.order_id', $order->id)
                ->assertJsonPath('data.requested_by', $customer->id)
                ->assertJsonPath('data.type', $type)
                ->assertJsonPath('data.status', 'pending');
        }

        $this->assertDatabaseCount('order_requests', 2);
    }

    public function test_customer_cannot_submit_request_for_another_customers_order(): void
    {
        $owner = $this->makeCustomer('order-request-owner@example.com');
        $customer = $this->makeCustomer('order-request-outsider@example.com');
        $order = $this->createOrder($owner, 'confirmed');

        $this->actingAs($customer, 'sanctum')
            ->postJson("/api/v1/orders/{$order->id}/return-request", [
                'type' => 'cancel',
                'reason' => 'Xin hủy đơn.',
            ])
            ->assertNotFound();

        $this->assertDatabaseCount('order_requests', 0);
    }

    public function test_request_type_must_match_order_status_and_customer_cannot_submit_refund(): void
    {
        $customer = $this->makeCustomer('order-request-status@example.com');
        $pendingOrder = $this->createOrder($customer, 'pending');
        $paidOrder = $this->createOrder($customer, 'completed', 'paid');

        $this->actingAs($customer, 'sanctum')
            ->postJson("/api/v1/orders/{$pendingOrder->id}/return-request", [
                'type' => 'return',
                'reason' => 'Muốn trả hàng.',
            ])
            ->assertStatus(409);

        $this->actingAs($customer, 'sanctum')
            ->postJson("/api/v1/orders/{$paidOrder->id}/return-request", [
                'type' => 'refund',
                'reason' => 'Xin hoàn tiền.',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('type');

        $this->assertDatabaseCount('order_requests', 0);
    }

    public function test_order_allows_only_one_pending_request(): void
    {
        $customer = $this->makeCustomer('order-request-once@example.com');
        $order = $this->createOrder($customer, 'confirmed');
        $payload = [
            'type' => 'cancel',
            'reason' => 'Xin hủy đơn.',
        ];

        $this->actingAs($customer, 'sanctum')
            ->postJson("/api/v1/orders/{$order->id}/return-request", $payload)
            ->assertCreated();

        $this->actingAs($customer, 'sanctum')
            ->postJson("/api/v1/orders/{$order->id}/return-request", $payload)
            ->assertStatus(409);

        $this->assertDatabaseCount('order_requests', 1);
    }

    private function makeCustomer(string $email): User
    {
        $customer = User::factory()->create(['email' => $email]);
        $customer->assignRole(RoleName::Customer->value);

        return $customer;
    }

    private function createOrder(User $customer, string $status, string $paymentStatus = 'unpaid'): Order
    {
        return Order::query()->create([
            'order_code' => 'REQUEST-'.strtoupper(bin2hex(random_bytes(5))),
            'channel' => 'online',
            'user_id' => $customer->id,
            'status' => $status,
            'payment_status' => $paymentStatus,
            'payment_method' => 'stripe',
            'receiver_name' => 'Request Test Customer',
            'receiver_phone' => '0901234567',
            'shipping_address' => '1 Test Street',
            'subtotal' => 2500,
            'shipping_fee' => 0,
            'discount_total' => 0,
            'grand_total' => 2500,
        ]);
    }
}
