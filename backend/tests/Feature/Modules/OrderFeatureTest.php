<?php

namespace Tests\Feature\Modules;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Inventory\Contracts\InventoryServiceInterface;
use App\Modules\Order\Models\Order;
use App\Modules\Order\Models\OrderStatusHistory;
use App\Modules\Promo\Contracts\CouponServiceInterface;
use App\Support\Enums\OrderChannel;
use App\Support\Enums\OrderStatus;
use App\Support\Enums\PaymentStatus;
use Mockery;

class OrderFeatureTest extends CartModuleTestCase
{
    public function test_order_list_only_contains_the_authenticated_customers_orders(): void
    {
        $customer = $this->makeCustomer('orders-owner@example.com');
        $otherCustomer = $this->makeCustomer('orders-other@example.com');
        $ownedPending = $this->createOrder($customer, OrderStatus::Pending);
        $ownedConfirmed = $this->createOrder($customer, OrderStatus::Confirmed);
        $this->createOrder($otherCustomer, OrderStatus::Pending);

        $this->actingAs($customer, 'sanctum')
            ->getJson('/api/v1/orders?per_page=1&page=1')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $ownedConfirmed->id)
            ->assertJsonPath('meta.total', 2);

        $this->actingAs($customer, 'sanctum')
            ->getJson('/api/v1/orders?status=pending')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $ownedPending->id);
    }

    public function test_customer_cannot_view_update_or_cancel_another_customers_order(): void
    {
        $owner = $this->makeCustomer('order-private-owner@example.com');
        $customer = $this->makeCustomer('order-private-customer@example.com');
        $order = $this->createOrder($owner, OrderStatus::Pending);

        $this->actingAs($customer, 'sanctum')
            ->getJson("/api/v1/orders/{$order->id}")
            ->assertNotFound();

        $this->actingAs($customer, 'sanctum')
            ->putJson("/api/v1/orders/{$order->id}", ['receiver_phone' => '0912345678'])
            ->assertNotFound();

        $this->actingAs($customer, 'sanctum')
            ->postJson("/api/v1/orders/{$order->id}/cancel", ['reason' => 'Không phải đơn của tôi'])
            ->assertNotFound();
    }

    public function test_customer_can_update_pending_order_but_cannot_update_confirmed_order(): void
    {
        $customer = $this->makeCustomer('order-edit@example.com');
        $pending = $this->createOrder($customer, OrderStatus::Pending);
        $confirmed = $this->createOrder($customer, OrderStatus::Confirmed);

        $this->actingAs($customer, 'sanctum')
            ->putJson("/api/v1/orders/{$pending->id}", ['receiver_phone' => '0912345678'])
            ->assertOk()
            ->assertJsonPath('data.receiver_phone', '0912345678');

        $this->actingAs($customer, 'sanctum')
            ->putJson("/api/v1/orders/{$confirmed->id}", ['receiver_phone' => '0987654321'])
            ->assertStatus(409);
    }

    public function test_customer_can_cancel_pending_order_and_release_inventory_and_coupon_once(): void
    {
        $customer = $this->makeCustomer('order-cancel@example.com');
        $order = $this->createOrder($customer, OrderStatus::Pending, couponCode: 'ORDER10');

        $inventory = Mockery::mock(InventoryServiceInterface::class);
        $inventory->shouldReceive('releaseForOrder')->once()->with((int) $order->id);
        $this->app->instance(InventoryServiceInterface::class, $inventory);

        $coupons = Mockery::mock(CouponServiceInterface::class);
        $coupons->shouldReceive('releaseUsage')->once()->with((int) $order->id);
        $this->app->instance(CouponServiceInterface::class, $coupons);

        $this->actingAs($customer, 'sanctum')
            ->postJson("/api/v1/orders/{$order->id}/cancel", ['reason' => 'Đổi ý'])
            ->assertOk()
            ->assertJsonPath('data.status', OrderStatus::Cancelled->value)
            ->assertJsonPath('data.cancel_reason', 'Đổi ý');

        $this->assertDatabaseHas('orders', [
            'id' => $order->id,
            'status' => OrderStatus::Cancelled->value,
            'cancel_reason' => 'Đổi ý',
        ]);
        $this->assertDatabaseHas('order_status_histories', [
            'order_id' => $order->id,
            'from_status' => OrderStatus::Pending->value,
            'to_status' => OrderStatus::Cancelled->value,
            'actor_id' => $customer->id,
            'note' => 'Đổi ý',
        ]);
    }

    public function test_second_cancel_returns_conflict_without_releasing_inventory_again(): void
    {
        $customer = $this->makeCustomer('order-cancel-twice@example.com');
        $order = $this->createOrder($customer, OrderStatus::Pending);

        $inventory = Mockery::mock(InventoryServiceInterface::class);
        $inventory->shouldReceive('releaseForOrder')->once()->with((int) $order->id);
        $this->app->instance(InventoryServiceInterface::class, $inventory);

        $this->actingAs($customer, 'sanctum')
            ->postJson("/api/v1/orders/{$order->id}/cancel")
            ->assertOk();

        $this->actingAs($customer, 'sanctum')
            ->postJson("/api/v1/orders/{$order->id}/cancel")
            ->assertStatus(409);
    }

    public function test_order_timeline_is_returned_in_created_order(): void
    {
        $customer = $this->makeCustomer('order-timeline@example.com');
        $order = $this->createOrder($customer, OrderStatus::Packing);

        foreach ([
            [OrderStatus::Pending, OrderStatus::Confirmed],
            [OrderStatus::Confirmed, OrderStatus::Packing],
        ] as $index => [$from, $to]) {
            OrderStatusHistory::query()->create([
                'order_id' => $order->id,
                'from_status' => $from->value,
                'to_status' => $to->value,
                'actor_id' => $customer->id,
                'created_at' => now()->subMinutes(2 - $index),
            ]);
        }

        $this->actingAs($customer, 'sanctum')
            ->getJson("/api/v1/orders/{$order->id}/timeline")
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.to_status', OrderStatus::Confirmed->value)
            ->assertJsonPath('data.1.to_status', OrderStatus::Packing->value);
    }

    private function makeCustomer(string $email): User
    {
        $customer = User::factory()->create(['email' => $email]);
        $customer->assignRole(RoleName::Customer->value);

        return $customer;
    }

    private function createOrder(User $customer, OrderStatus $status, ?string $couponCode = null): Order
    {
        return Order::query()->create([
            'order_code' => 'TEST-'.strtoupper(bin2hex(random_bytes(6))),
            'channel' => OrderChannel::Online->value,
            'user_id' => $customer->id,
            'status' => $status->value,
            'payment_status' => PaymentStatus::Unpaid->value,
            'payment_method' => 'cod',
            'receiver_name' => 'Test Customer',
            'receiver_phone' => '0901234567',
            'shipping_address' => '1 Test Street, Test Ward, Test City',
            'subtotal' => 100000,
            'shipping_fee' => 0,
            'discount_total' => 0,
            'grand_total' => 100000,
            'coupon_code' => $couponCode,
        ]);
    }
}
