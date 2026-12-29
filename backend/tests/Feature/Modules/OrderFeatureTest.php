<?php

namespace Tests\Feature\Modules;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Account\Models\Address;
use App\Modules\Cart\Models\Cart;
use App\Modules\Cart\Models\CartItem;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Inventory\Contracts\InventoryServiceInterface;
use App\Modules\Inventory\Models\Inventory;
use App\Modules\Notify\Events\OrderPlaced;
use App\Modules\Notify\Events\OrderStatusChanged;
use App\Modules\Order\Http\Resources\CustomerOrderResource;
use App\Modules\Order\Http\Resources\InternalOrderResource;
use App\Modules\Order\Models\Order;
use App\Modules\Order\Models\OrderStatusHistory;
use App\Modules\Promo\Contracts\CouponServiceInterface;
use App\Modules\Promo\Models\Coupon;
use App\Support\Enums\OrderChannel;
use App\Support\Enums\OrderStatus;
use App\Support\Enums\PaymentStatus;
use Illuminate\Support\Facades\Event;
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
        Event::fake([OrderStatusChanged::class]);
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

        Event::assertNotDispatched(OrderStatusChanged::class);
    }

    public function test_placing_order_dispatches_order_placed_after_transaction(): void
    {
        Event::fake([OrderPlaced::class]);
        [$customer, $address, $variant, $cart] = $this->orderScenario('order-placed@example.com');

        $inventory = Mockery::mock(InventoryServiceInterface::class);
        $inventory->shouldReceive('reserveForOrder')
            ->once()
            ->with(Mockery::type('int'), [[
                'variant_id' => (int) $variant->id,
                'quantity' => 2,
            ]]);
        $this->app->instance(InventoryServiceInterface::class, $inventory);

        $response = $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/orders', ['address_id' => $address->id, 'payment_method' => 'cod'])
            ->assertCreated();

        $orderId = $response->json('data.id');
        $this->assertDatabaseCount('orders', 1);
        $this->assertDatabaseHas('orders', [
            'id' => $orderId,
            'user_id' => $customer->id,
            'status' => OrderStatus::Pending->value,
            'receiver_name' => $address->receiver_name,
        ]);
        $this->assertDatabaseHas('order_items', [
            'order_id' => $orderId,
            'variant_id' => $variant->id,
            'quantity' => 2,
            'line_total' => 2000,
        ]);
        $this->assertDatabaseCount('cart_items', 0);

        Event::assertDispatched(OrderPlaced::class, fn (OrderPlaced $event): bool => $event->userId === $customer->id
            && $event->email === $customer->email
            && $event->order['code'] !== ''
            && $event->order['items'][0]['quantity'] === 2
        );
    }

    public function test_cannot_place_order_with_an_empty_cart(): void
    {
        [$customer, $address, , $cart] = $this->orderScenario('order-empty-cart@example.com');
        $cart->items()->delete();

        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/orders', ['address_id' => $address->id, 'payment_method' => 'cod'])
            ->assertUnprocessable();

        $this->assertDatabaseCount('orders', 0);
    }

    public function test_cannot_place_order_with_an_inactive_variant(): void
    {
        [$customer, $address, $variant] = $this->orderScenario('order-inactive-variant@example.com');
        $variant->update(['is_active' => false]);

        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/orders', ['address_id' => $address->id, 'payment_method' => 'cod'])
            ->assertUnprocessable();

        $this->assertDatabaseCount('orders', 0);
    }

    public function test_placing_order_reserves_real_stock_and_cancel_releases_it(): void
    {
        Event::fake([OrderPlaced::class, OrderStatusChanged::class]);
        [$customer, $address, $variant] = $this->orderScenario('stock-ok@example.com');
        $stock = Inventory::query()->create([
            'variant_id' => $variant->id,
            'on_hand' => 5,
            'reserved' => 0,
        ]);

        $orderId = $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/orders', ['address_id' => $address->id, 'payment_method' => 'cod'])
            ->assertCreated()
            ->json('data.id');

        $this->assertSame(2, $stock->refresh()->reserved);

        $this->actingAs($customer, 'sanctum')
            ->postJson("/api/v1/orders/{$orderId}/cancel")
            ->assertOk();

        $this->assertSame(0, $stock->refresh()->reserved);
        $this->assertSame(5, $stock->on_hand);
    }

    public function test_cannot_place_order_when_real_stock_is_insufficient(): void
    {
        [$customer, $address, $variant] = $this->orderScenario('stock-low@example.com');
        Inventory::query()->create([
            'variant_id' => $variant->id,
            'on_hand' => 1,
            'reserved' => 0,
        ]);

        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/orders', ['address_id' => $address->id, 'payment_method' => 'cod'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('cart');

        $this->assertDatabaseCount('orders', 0);
        $this->assertDatabaseCount('cart_items', 1);
    }

    public function test_cannot_place_order_with_an_invalid_coupon(): void
    {
        [$customer, $address] = $this->orderScenario('order-invalid-coupon@example.com');
        $coupons = Mockery::mock(CouponServiceInterface::class);
        $coupons->shouldReceive('validateAndCalculate')
            ->once()
            ->with('NOT-REAL', (int) $customer->id, 2000)
            ->andReturn([
                'valid' => false,
                'coupon_id' => null,
                'code' => 'NOT-REAL',
                'discount_amount' => 0,
                'message' => 'Coupon không hợp lệ.',
            ]);
        $this->app->instance(CouponServiceInterface::class, $coupons);

        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/orders', [
                'address_id' => $address->id,
                'payment_method' => 'cod',
                'coupon_code' => 'NOT-REAL',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('coupon_code');

        $this->assertDatabaseCount('orders', 0);
    }

    public function test_order_uses_coupon_attached_to_cart_when_request_does_not_include_code(): void
    {
        Event::fake([OrderPlaced::class]);
        [$customer, $address, , $cart] = $this->orderScenario('order-cart-coupon@example.com');
        $coupon = Coupon::query()->create([
            'code' => 'CART500',
            'type' => 'fixed',
            'value' => 500,
            'min_order_value' => 0,
            'per_user_limit' => 1,
            'starts_at' => now()->subMinute(),
            'ends_at' => now()->addDay(),
            'is_active' => true,
        ]);
        $cart->update(['coupon_id' => $coupon->id]);

        $inventory = Mockery::mock(InventoryServiceInterface::class);
        $inventory->shouldReceive('reserveForOrder')->once();
        $this->app->instance(InventoryServiceInterface::class, $inventory);

        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/orders', ['address_id' => $address->id, 'payment_method' => 'cod'])
            ->assertCreated()
            ->assertJsonPath('data.coupon_code', 'CART500')
            ->assertJsonPath('data.discount_total', 500)
            ->assertJsonPath('data.grand_total', 1500);
    }

    public function test_cannot_place_order_using_another_customers_address(): void
    {
        [$customer] = $this->orderScenario('order-foreign-address@example.com');
        $otherCustomer = $this->makeCustomer('order-address-owner@example.com');
        $otherAddress = $this->createAddress($otherCustomer);

        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/orders', [
                'address_id' => $otherAddress->id,
                'payment_method' => 'cod',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('address_id');

        $this->assertDatabaseCount('orders', 0);
    }

    public function test_staff_cannot_place_customer_order(): void
    {
        [, $address] = $this->orderScenario('order-staff-gate@example.com');
        $staff = User::factory()->create(['email' => 'order-staff@example.com']);
        $staff->assignRole(RoleName::Staff->value);

        $this->actingAs($staff, 'sanctum')
            ->postJson('/api/v1/orders', ['address_id' => $address->id, 'payment_method' => 'cod'])
            ->assertForbidden();

        $this->assertDatabaseCount('orders', 0);
    }

    public function test_customer_can_cancel_pending_order_and_release_inventory_and_coupon_once(): void
    {
        Event::fake([OrderStatusChanged::class]);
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
        Event::assertDispatched(OrderStatusChanged::class, fn (OrderStatusChanged $event): bool => $event->userId === $customer->id
            && $event->fromStatus === OrderStatus::Pending->value
            && $event->toStatus === OrderStatus::Cancelled->value
        );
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

    public function test_customer_and_internal_order_resources_have_separate_shapes(): void
    {
        $customer = $this->makeCustomer('order-resource-shape@example.com');
        $order = $this->createOrder($customer, OrderStatus::Pending);
        $orderWithItems = Order::query()->with('items')->findOrFail($order->id);
        $orderForInternal = Order::query()->with(['user', 'items'])->withCount('items')->findOrFail($order->id);

        $customerData = (new CustomerOrderResource($orderWithItems))->resolve();
        $internalData = (new InternalOrderResource($orderForInternal))->resolve();

        $this->assertArrayHasKey('receiver_name', $customerData);
        $this->assertArrayHasKey('receiver_phone', $customerData);
        $this->assertArrayHasKey('order_items', $customerData);
        $this->assertArrayNotHasKey('customer', $customerData);
        $this->assertArrayNotHasKey('items', $customerData);

        $this->assertArrayHasKey('customer', $internalData);
        $this->assertArrayHasKey('items', $internalData);
        $this->assertArrayHasKey('carrier', $internalData);
        $this->assertArrayNotHasKey('receiver_name', $internalData);
        $this->assertArrayNotHasKey('order_items', $internalData);
    }

    private function makeCustomer(string $email): User
    {
        $customer = User::factory()->create(['email' => $email]);
        $customer->assignRole(RoleName::Customer->value);

        return $customer;
    }

    /**
     * @return array{User, Address, ProductVariant, Cart}
     */
    private function orderScenario(string $email): array
    {
        $customer = $this->makeCustomer($email);
        $address = $this->createAddress($customer);
        $product = $this->createProduct();
        $variant = $this->createVariant($product, 'ORDER-'.strtoupper(bin2hex(random_bytes(5))));
        $cart = Cart::query()->create(['user_id' => $customer->id]);
        CartItem::query()->create([
            'cart_id' => $cart->id,
            'variant_id' => $variant->id,
            'quantity' => 2,
        ]);

        return [$customer, $address, $variant, $cart];
    }

    private function createAddress(User $customer): Address
    {
        return Address::query()->create([
            'user_id' => $customer->id,
            'receiver_name' => 'Order Buyer',
            'receiver_phone' => '0901234567',
            'province' => 'Hanoi',
            'district' => 'Ba Dinh',
            'ward' => 'Doi Can',
            'street' => '1 Test Street',
            'is_default' => true,
        ]);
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
