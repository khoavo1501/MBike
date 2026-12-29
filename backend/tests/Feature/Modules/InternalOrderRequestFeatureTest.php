<?php

namespace Tests\Feature\Modules;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Inventory\Models\Inventory;
use App\Modules\Inventory\Services\InventoryService;
use App\Modules\Order\Models\Order;
use App\Modules\Order\Models\OrderRequest;
use App\Modules\Payment\Services\RefundService;
use App\Modules\Promo\Models\Coupon;
use App\Modules\Promo\Models\CouponUsage;
use Mockery;

class InternalOrderRequestFeatureTest extends CartModuleTestCase
{
    public function test_manager_can_list_pending_requests_and_approve_paid_order_with_refund(): void
    {
        $customer = $this->makeUser('order-request-customer@example.com', RoleName::Customer);
        $manager = $this->makeUser('order-request-manager@example.com', RoleName::Manager);
        $order = $this->createOrder($customer, 'delivered', 'paid');
        $orderRequest = $this->createRequest($order, $customer, 'return');

        $refunds = Mockery::mock(RefundService::class);
        $refunds->shouldReceive('createPendingForOrder')
            ->once()
            ->with((int) $order->id, (int) $customer->id, (int) $manager->id, null, $orderRequest->reason, (int) $orderRequest->id)
            ->andReturn(987);
        $refunds->shouldReceive('process')
            ->once()
            ->with(987)
            ->andReturn(['id' => 're_test_123', 'status' => 'succeeded', 'amount' => 2500]);
        $this->app->instance(RefundService::class, $refunds);
        $token = $manager->createToken('manager-order-requests')->plainTextToken;

        $this->withToken($token)
            ->getJson('/api/v1/internal/order-requests')
            ->assertOk()
            ->assertJsonPath('data.0.id', $orderRequest->id)
            ->assertJsonPath('data.0.status', 'pending')
            ->assertJsonPath('data.0.order.order_code', $order->order_code);

        $this->withToken($token)
            ->patchJson('/api/v1/internal/order-requests/'.$orderRequest->id, [
                'decision' => 'approved',
                'note' => 'Đã nhận hàng trả lại, hoàn tiền.',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'approved')
            ->assertJsonPath('data.decided_by', $manager->id)
            ->assertJsonPath('refund.id', 're_test_123')
            ->assertJsonPath('refund.status', 'succeeded');

        $this->assertDatabaseHas('order_requests', [
            'id' => $orderRequest->id,
            'status' => 'approved',
            'decided_by' => $manager->id,
            'decision_note' => 'Đã nhận hàng trả lại, hoàn tiền.',
        ]);
        $this->assertNotNull($orderRequest->fresh()->decided_at);
    }

    public function test_manager_cannot_decide_a_request_twice(): void
    {
        $customer = $this->makeUser('request-once-customer@example.com', RoleName::Customer);
        $manager = $this->makeUser('request-once-manager@example.com', RoleName::Manager);
        $order = $this->createOrder($customer, 'confirmed');
        $orderRequest = $this->createRequest($order, $customer, 'cancel');
        $token = $manager->createToken('manager-order-requests')->plainTextToken;

        $this->withToken($token)
            ->patchJson('/api/v1/internal/order-requests/'.$orderRequest->id, [
                'decision' => 'rejected',
                'note' => 'Không đủ điều kiện.',
            ])
            ->assertOk();

        $this->withToken($token)
            ->patchJson('/api/v1/internal/order-requests/'.$orderRequest->id, [
                'decision' => 'approved',
            ])
            ->assertStatus(409);

        $this->assertDatabaseHas('order_requests', [
            'id' => $orderRequest->id,
            'status' => 'rejected',
            'decided_by' => $manager->id,
        ]);
    }

    public function test_manager_cannot_approve_return_before_order_is_delivered(): void
    {
        $customer = $this->makeUser('return-not-received-customer@example.com', RoleName::Customer);
        $manager = $this->makeUser('return-not-received-manager@example.com', RoleName::Manager);
        $order = $this->createOrder($customer, 'shipping');
        $orderRequest = $this->createRequest($order, $customer, 'return');
        $token = $manager->createToken('manager-order-requests')->plainTextToken;

        $this->withToken($token)
            ->patchJson('/api/v1/internal/order-requests/'.$orderRequest->id, [
                'decision' => 'approved',
            ])
            ->assertStatus(409);

        $this->assertDatabaseHas('order_requests', [
            'id' => $orderRequest->id,
            'status' => 'pending',
            'decided_at' => null,
        ]);
        $this->assertDatabaseHas('orders', [
            'id' => $order->id,
            'status' => 'shipping',
        ]);
    }

    public function test_approving_received_return_restores_stock_and_coupon_once_in_order_history(): void
    {
        $customer = $this->makeUser('return-stock-customer@example.com', RoleName::Customer);
        $manager = $this->makeUser('return-stock-manager@example.com', RoleName::Manager);
        $order = $this->createOrder($customer, 'delivered');
        $coupon = $this->attachCouponUsage($order, $customer);
        $product = $this->createProduct();
        $variant = $this->createVariant($product, 'RETURN-RESTOCK-001');
        $stock = Inventory::query()->create([
            'variant_id' => $variant->id,
            'on_hand' => 5,
            'reserved' => 0,
        ]);
        $order->items()->create([
            'variant_id' => $variant->id,
            'product_name' => $product->name,
            'variant_label' => 'M / Blue',
            'sku' => $variant->sku,
            'unit_price' => 1000,
            'quantity' => 2,
            'line_total' => 2000,
        ]);
        app(InventoryService::class)->deduct((int) $variant->id, 2, (int) $order->id, (int) $manager->id);
        $orderRequest = $this->createRequest($order, $customer, 'return');
        $token = $manager->createToken('manager-order-requests')->plainTextToken;

        $this->withToken($token)
            ->patchJson('/api/v1/internal/order-requests/'.$orderRequest->id, [
                'decision' => 'approved',
                'note' => 'Đã nhận lại xe.',
            ])
            ->assertOk()
            ->assertJsonPath('data.order.status', 'returned');

        $this->assertSame(5, $stock->refresh()->on_hand);
        $this->assertDatabaseHas('inventory_movements', [
            'order_id' => $order->id,
            'type' => 'restore',
            'quantity' => 2,
        ]);
        $this->assertDatabaseMissing('coupon_usages', ['order_id' => $order->id]);
        $this->assertSame(0, $coupon->refresh()->used_count);
        $this->assertDatabaseHas('order_status_histories', [
            'order_id' => $order->id,
            'from_status' => 'delivered',
            'to_status' => 'returned',
            'actor_id' => $manager->id,
        ]);

        $this->withToken($token)
            ->patchJson('/api/v1/internal/order-requests/'.$orderRequest->id, [
                'decision' => 'approved',
            ])
            ->assertStatus(409);

        $this->assertSame(5, $stock->refresh()->on_hand);
        $this->assertSame(1, Inventory::query()->findOrFail($stock->id)->movements()
            ->where('type', 'restore')->count());
    }

    public function test_approving_cancellation_releases_coupon_usage(): void
    {
        $customer = $this->makeUser('cancel-coupon-customer@example.com', RoleName::Customer);
        $manager = $this->makeUser('cancel-coupon-manager@example.com', RoleName::Manager);
        $order = $this->createOrder($customer, 'confirmed');
        $coupon = $this->attachCouponUsage($order, $customer);
        $orderRequest = $this->createRequest($order, $customer, 'cancel');
        $token = $manager->createToken('manager-order-requests')->plainTextToken;

        $this->withToken($token)
            ->patchJson('/api/v1/internal/order-requests/'.$orderRequest->id, [
                'decision' => 'approved',
                'note' => 'Đồng ý hủy.',
            ])
            ->assertOk()
            ->assertJsonPath('data.order.status', 'cancelled');

        $this->assertDatabaseMissing('coupon_usages', ['order_id' => $order->id]);
        $this->assertSame(0, $coupon->refresh()->used_count);
        $this->assertDatabaseHas('order_status_histories', [
            'order_id' => $order->id,
            'from_status' => 'confirmed',
            'to_status' => 'cancelled',
            'actor_id' => $manager->id,
        ]);
    }

    public function test_approving_cancellation_for_confirmed_order_restores_on_hand_stock(): void
    {
        $customer = $this->makeUser('confirmed-cancel-stock-customer@example.com', RoleName::Customer);
        $manager = $this->makeUser('confirmed-cancel-stock-manager@example.com', RoleName::Manager);
        $order = $this->createOrder($customer, 'confirmed');
        $product = $this->createProduct();
        $variant = $this->createVariant($product, 'CONFIRMED-CANCEL-001');
        $stock = Inventory::query()->create([
            'variant_id' => $variant->id,
            'on_hand' => 5,
            'reserved' => 0,
        ]);
        $order->items()->create([
            'variant_id' => $variant->id,
            'product_name' => $product->name,
            'variant_label' => 'M / Black',
            'sku' => $variant->sku,
            'unit_price' => 1000,
            'quantity' => 2,
            'line_total' => 2000,
        ]);
        app(InventoryService::class)->deduct((int) $variant->id, 2, (int) $order->id, (int) $manager->id);
        $orderRequest = $this->createRequest($order, $customer, 'cancel');
        $token = $manager->createToken('confirmed-cancel-stock')->plainTextToken;

        $this->withToken($token)
            ->patchJson('/api/v1/internal/order-requests/'.$orderRequest->id, [
                'decision' => 'approved',
            ])
            ->assertOk()
            ->assertJsonPath('data.order.status', 'cancelled');

        $this->assertSame(5, $stock->refresh()->on_hand);
        $this->assertSame(0, $stock->reserved);
        $this->assertSame(1, $stock->movements()->where('type', 'restore')->count());
        $this->assertSame(0, $stock->movements()->where('type', 'release')->count());
    }

    public function test_cancelling_pending_order_releases_reserved_stock_without_changing_on_hand(): void
    {
        $customer = $this->makeUser('pending-cancel-stock-customer@example.com', RoleName::Customer);
        $order = $this->createOrder($customer, 'pending');
        $coupon = $this->attachCouponUsage($order, $customer);
        $product = $this->createProduct();
        $variant = $this->createVariant($product, 'PENDING-CANCEL-001');
        $stock = Inventory::query()->create([
            'variant_id' => $variant->id,
            'on_hand' => 5,
            'reserved' => 0,
        ]);
        $order->items()->create([
            'variant_id' => $variant->id,
            'product_name' => $product->name,
            'variant_label' => 'M / Black',
            'sku' => $variant->sku,
            'unit_price' => 1000,
            'quantity' => 2,
            'line_total' => 2000,
        ]);
        app(InventoryService::class)->reserve((int) $variant->id, 2, (int) $order->id, (int) $customer->id);
        $token = $customer->createToken('pending-cancel-stock')->plainTextToken;

        $this->withToken($token)
            ->postJson('/api/v1/orders/'.$order->id.'/cancel', ['reason' => 'Customer cancelled'])
            ->assertOk()
            ->assertJsonPath('data.status', 'cancelled');

        $this->assertSame(5, $stock->refresh()->on_hand);
        $this->assertSame(0, $stock->reserved);
        $this->assertSame(1, $stock->movements()->where('type', 'release')->count());
        $this->assertSame(0, $stock->movements()->where('type', 'restore')->count());
        $this->assertDatabaseMissing('coupon_usages', ['order_id' => $order->id]);
        $this->assertSame(0, $coupon->refresh()->used_count);
    }

    public function test_rejecting_cancellation_does_not_change_inventory_or_coupon_usage(): void
    {
        $customer = $this->makeUser('rejected-cancel-stock-customer@example.com', RoleName::Customer);
        $manager = $this->makeUser('rejected-cancel-stock-manager@example.com', RoleName::Manager);
        $order = $this->createOrder($customer, 'confirmed');
        $coupon = $this->attachCouponUsage($order, $customer);
        $product = $this->createProduct();
        $variant = $this->createVariant($product, 'REJECTED-CANCEL-001');
        $stock = Inventory::query()->create([
            'variant_id' => $variant->id,
            'on_hand' => 5,
            'reserved' => 0,
        ]);
        $order->items()->create([
            'variant_id' => $variant->id,
            'product_name' => $product->name,
            'variant_label' => 'M / Black',
            'sku' => $variant->sku,
            'unit_price' => 1000,
            'quantity' => 2,
            'line_total' => 2000,
        ]);
        app(InventoryService::class)->deduct((int) $variant->id, 2, (int) $order->id, (int) $manager->id);
        $orderRequest = $this->createRequest($order, $customer, 'cancel');
        $token = $manager->createToken('rejected-cancel-stock')->plainTextToken;

        $this->withToken($token)
            ->patchJson('/api/v1/internal/order-requests/'.$orderRequest->id, [
                'decision' => 'rejected',
                'note' => 'Request declined.',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'rejected');

        $this->assertSame(3, $stock->refresh()->on_hand);
        $this->assertSame(0, $stock->reserved);
        $this->assertSame(0, $stock->movements()->whereIn('type', ['restore', 'release'])->count());
        $this->assertDatabaseHas('coupon_usages', [
            'coupon_id' => $coupon->id,
            'order_id' => $order->id,
        ]);
        $this->assertSame(1, $coupon->refresh()->used_count);
        $this->assertDatabaseHas('orders', ['id' => $order->id, 'status' => 'confirmed']);
    }

    public function test_staff_cannot_access_manager_order_request_endpoints(): void
    {
        $staff = $this->makeUser('request-staff@example.com', RoleName::Staff);
        $token = $staff->createToken('staff-order-requests')->plainTextToken;

        $this->withToken($token)
            ->getJson('/api/v1/internal/order-requests')
            ->assertForbidden();
    }

    private function makeUser(string $email, RoleName $role): User
    {
        $user = User::factory()->create(['email' => $email]);
        $user->assignRole($role->value);

        return $user;
    }

    private function createOrder(User $customer, string $status, string $paymentStatus = 'unpaid'): Order
    {
        return Order::query()->create([
            'order_code' => 'REVIEW-'.strtoupper(bin2hex(random_bytes(5))),
            'channel' => 'online',
            'user_id' => $customer->id,
            'status' => $status,
            'payment_status' => $paymentStatus,
            'payment_method' => 'stripe',
            'receiver_name' => 'Review Test Customer',
            'receiver_phone' => '0901234567',
            'shipping_address' => '1 Test Street',
            'subtotal' => 2500,
            'shipping_fee' => 0,
            'discount_total' => 0,
            'grand_total' => 2500,
        ]);
    }

    private function createRequest(Order $order, User $customer, string $type): OrderRequest
    {
        return OrderRequest::query()->create([
            'order_id' => $order->id,
            'requested_by' => $customer->id,
            'type' => $type,
            'reason' => 'Khách gửi yêu cầu xử lý.',
            'status' => 'pending',
        ]);
    }

    private function attachCouponUsage(Order $order, User $customer): Coupon
    {
        $coupon = Coupon::query()->create([
            'code' => 'ORDER-'.strtoupper(bin2hex(random_bytes(4))),
            'type' => 'fixed',
            'value' => 100,
            'used_count' => 1,
            'per_user_limit' => 1,
            'starts_at' => now()->subDay(),
            'ends_at' => now()->addDay(),
        ]);
        $order->update([
            'coupon_id' => $coupon->id,
            'coupon_code' => $coupon->code,
        ]);
        CouponUsage::query()->create([
            'coupon_id' => $coupon->id,
            'user_id' => $customer->id,
            'order_id' => $order->id,
            'discount_amount' => 100,
        ]);

        return $coupon;
    }
}
