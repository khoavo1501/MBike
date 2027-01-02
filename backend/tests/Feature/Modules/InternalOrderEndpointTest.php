<?php

namespace Tests\Feature\Modules;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Models\Category;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Inventory\Models\Inventory;
use App\Modules\Inventory\Services\InventoryService;
use App\Modules\Notify\Events\OrderStatusChanged;
use App\Modules\Notify\Models\AppNotification;
use App\Modules\Order\Models\Order;
use App\Modules\Promo\Models\Coupon;
use App\Modules\Promo\Models\CouponUsage;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
use Tests\TestCase;

class InternalOrderEndpointTest extends TestCase
{
    use RefreshDatabase;

    private ProductVariant $variant;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);

        $category = Category::query()->create(['name' => 'Road', 'slug' => 'road']);
        $brand = Brand::query()->create(['name' => 'Trek', 'slug' => 'trek']);
        $product = Product::query()->create([
            'category_id' => $category->id,
            'brand_id' => $brand->id,
            'name' => 'Test road bike',
            'slug' => 'test-road-bike',
            'bike_type' => 'road',
            'base_price' => 1000000,
            'status' => 'active',
        ]);
        $this->variant = ProductVariant::query()->create([
            'product_id' => $product->id,
            'sku' => 'TEST-ROAD-M',
            'frame_size' => 'M',
            'color' => 'Black',
            'price' => 1000000,
        ]);

        Inventory::query()->create([
            'variant_id' => $this->variant->id,
            'on_hand' => 10,
            'reserved' => 0,
        ]);
    }

    public function test_staff_can_confirm_reject_update_and_escalate_orders(): void
    {
        $staff = $this->createUserWithRole(RoleName::Staff, 'st001');
        $manager = $this->createUserWithRole(RoleName::Manager, 'mg001');
        $confirmOrder = $this->createOrder('ORD-CONFIRM-1');

        $this->actingAs($staff, 'sanctum')
            ->getJson('/api/v1/internal/orders?status=pending')
            ->assertOk()
            ->assertJsonPath('data.0.order_code', 'ORD-CONFIRM-1');

        $this->actingAs($staff, 'sanctum')
            ->getJson("/api/v1/internal/orders/{$confirmOrder->id}")
            ->assertOk()
            ->assertJsonPath('data.id', $confirmOrder->id);

        $this->actingAs($staff, 'sanctum')
            ->patchJson("/api/v1/internal/orders/{$confirmOrder->id}/confirm")
            ->assertOk()
            ->assertJsonPath('data.status', 'confirmed');
        $this->assertDatabaseHas('order_status_histories', [
            'order_id' => $confirmOrder->id,
            'from_status' => 'pending',
            'to_status' => 'confirmed',
            'actor_id' => $staff->id,
        ]);

        $rejectOrder = $this->createOrder('ORD-REJECT-1');
        app(InventoryService::class)->reserve($this->variant->id, 1, $rejectOrder->id);

        $this->actingAs($staff, 'sanctum')
            ->patchJson("/api/v1/internal/orders/{$rejectOrder->id}/reject", ['reason' => 'Hết hàng'])
            ->assertOk()
            ->assertJsonPath('data.status', 'rejected');
        $this->assertDatabaseHas('order_status_histories', [
            'order_id' => $rejectOrder->id,
            'from_status' => 'pending',
            'to_status' => 'rejected',
            'actor_id' => $staff->id,
            'note' => 'Hết hàng',
        ]);

        $statusOrder = $this->createOrder('ORD-STATUS-1', 'confirmed');

        $this->actingAs($staff, 'sanctum')
            ->patchJson("/api/v1/internal/orders/{$statusOrder->id}/status", ['status' => 'packing'])
            ->assertOk()
            ->assertJsonPath('data.status', 'packing');
        $this->assertDatabaseHas('order_status_histories', [
            'order_id' => $statusOrder->id,
            'from_status' => 'confirmed',
            'to_status' => 'packing',
            'actor_id' => $staff->id,
        ]);

        $escalateOrder = $this->createOrder('ORD-ESCALATE-1');

        $this->actingAs($staff, 'sanctum')
            ->postJson("/api/v1/internal/orders/{$escalateOrder->id}/escalate", ['note' => 'Cần quản lý hỗ trợ'])
            ->assertOk()
            ->assertJsonPath('data.escalated_to', $manager->id);
        $notification = AppNotification::query()
            ->where('user_id', $manager->id)
            ->where('type', 'order_escalation')
            ->firstOrFail();
        $this->assertSame($escalateOrder->id, $notification->data['order_id']);
        $this->assertSame($escalateOrder->order_code, $notification->data['order_code']);
        $this->assertSame($staff->id, $notification->data['escalated_by']);
        $this->assertSame('Cần quản lý hỗ trợ', $notification->data['note']);
    }

    public function test_order_workflow_rejects_invalid_transitions_with_conflict(): void
    {
        $staff = $this->createUserWithRole(RoleName::Staff, 'st002');
        $order = $this->createOrder('ORD-CONFLICT-1', 'confirmed');

        $this->actingAs($staff, 'sanctum')
            ->patchJson("/api/v1/internal/orders/{$order->id}/confirm")
            ->assertStatus(409);

        $this->actingAs($staff, 'sanctum')
            ->patchJson("/api/v1/internal/orders/{$order->id}/status", ['status' => 'shipping'])
            ->assertStatus(409);
    }

    public function test_delivering_cod_order_records_collection_and_marks_it_paid(): void
    {
        $staff = $this->createUserWithRole(RoleName::Staff, 'st-cod-delivered');
        $order = $this->createOrder('ORD-COD-DELIVERED', 'shipping');
        $order->update(['payment_method' => 'cod']);

        $this->actingAs($staff, 'sanctum')
            ->patchJson("/api/v1/internal/orders/{$order->id}/status", ['status' => 'delivered'])
            ->assertOk()
            ->assertJsonPath('data.status', 'delivered')
            ->assertJsonPath('data.payment_status', 'paid');

        $this->assertDatabaseHas('payments', [
            'order_id' => $order->id,
            'method' => 'cod',
            'provider' => null,
            'status' => 'succeeded',
            'amount' => $order->grand_total,
        ]);
        $this->assertDatabaseHas('orders', [
            'id' => $order->id,
            'status' => 'delivered',
            'payment_status' => 'paid',
        ]);

        $this->actingAs($staff, 'sanctum')
            ->patchJson("/api/v1/internal/orders/{$order->id}/status", ['status' => 'delivered'])
            ->assertStatus(409);
        $this->assertDatabaseCount('payments', 1);

        $manager = $this->createUserWithRole(RoleName::Manager, 'mg-cod-refund');
        $this->actingAs($manager, 'sanctum')
            ->postJson("/api/v1/internal/orders/{$order->id}/refund", [
                'amount' => $order->grand_total,
                'reason' => 'Hoàn tiền COD sau khi xác nhận đã thu.',
            ])
            ->assertCreated()
            ->assertJsonPath('data.status', 'succeeded');

        $this->assertDatabaseHas('payments', [
            'order_id' => $order->id,
            'provider' => null,
            'status' => 'refunded',
        ]);
    }

    public function test_delivering_stripe_order_does_not_create_cod_payment(): void
    {
        $staff = $this->createUserWithRole(RoleName::Staff, 'st-stripe-delivered');
        $order = $this->createOrder('ORD-STRIPE-DELIVERED', 'shipping');
        $order->update(['payment_method' => 'stripe']);

        $this->actingAs($staff, 'sanctum')
            ->patchJson("/api/v1/internal/orders/{$order->id}/status", ['status' => 'delivered'])
            ->assertOk()
            ->assertJsonPath('data.status', 'delivered')
            ->assertJsonPath('data.payment_status', 'unpaid');

        $this->assertDatabaseCount('payments', 0);
    }

    public function test_manager_approval_allows_staff_to_confirm_high_value_order(): void
    {
        config(['orders.special_approval_threshold' => 5000000]);
        $staff = $this->createUserWithRole(RoleName::Staff, 'st-special-approved');
        $manager = $this->createUserWithRole(RoleName::Manager, 'mg-special-approved');
        $order = $this->createHighValueOrder('ORD-SPECIAL-APPROVED');
        app(InventoryService::class)->reserve($this->variant->id, 1, (int) $order->id);

        $this->actingAs($manager, 'sanctum')
            ->postJson("/api/v1/internal/orders/{$order->id}/approve-special", [
                'decision' => 'approved',
                'note' => 'Reviewed and approved.',
            ])
            ->assertOk();

        $this->actingAs($staff, 'sanctum')
            ->patchJson("/api/v1/internal/orders/{$order->id}/confirm")
            ->assertOk()
            ->assertJsonPath('data.status', 'confirmed');

        $this->assertDatabaseHas('order_actions', [
            'order_id' => $order->id,
            'actor_id' => $manager->id,
            'action' => 'approve_special',
        ]);
        $this->assertSame(9, $this->stock()->on_hand);
        $this->assertSame(0, $this->stock()->reserved);
    }

    public function test_staff_cannot_confirm_unapproved_high_value_order_or_deduct_its_stock(): void
    {
        config(['orders.special_approval_threshold' => 5000000]);
        $staff = $this->createUserWithRole(RoleName::Staff, 'st-special-blocked');
        $order = $this->createHighValueOrder('ORD-SPECIAL-BLOCKED');
        app(InventoryService::class)->reserve($this->variant->id, 1, (int) $order->id);

        $this->actingAs($staff, 'sanctum')
            ->patchJson("/api/v1/internal/orders/{$order->id}/confirm")
            ->assertStatus(409);

        $this->assertDatabaseHas('orders', ['id' => $order->id, 'status' => 'pending']);
        $this->assertSame(10, $this->stock()->on_hand);
        $this->assertSame(1, $this->stock()->reserved);
        $this->assertSame(0, $this->stock()->movements()->where('type', 'deduct')->count());
    }

    public function test_rejected_high_value_order_cannot_be_confirmed_and_releases_stock_and_coupon(): void
    {
        config(['orders.special_approval_threshold' => 5000000]);
        $customer = $this->createUserWithRole(RoleName::Customer);
        $manager = $this->createUserWithRole(RoleName::Manager, 'mg-special-rejected');
        $staff = $this->createUserWithRole(RoleName::Staff, 'st-special-rejected');
        $order = $this->createHighValueOrder('ORD-SPECIAL-REJECTED', $customer);
        $coupon = $this->attachCouponUsage($order, $customer);
        app(InventoryService::class)->reserve($this->variant->id, 1, (int) $order->id);

        $this->actingAs($manager, 'sanctum')
            ->postJson("/api/v1/internal/orders/{$order->id}/approve-special", [
                'decision' => 'rejected',
                'note' => 'Order is over the approved limit.',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'rejected');

        $this->actingAs($staff, 'sanctum')
            ->patchJson("/api/v1/internal/orders/{$order->id}/confirm")
            ->assertStatus(409);

        $this->assertDatabaseHas('order_actions', [
            'order_id' => $order->id,
            'actor_id' => $manager->id,
            'action' => 'reject_special',
        ]);
        $this->assertSame(10, $this->stock()->on_hand);
        $this->assertSame(0, $this->stock()->reserved);
        $this->assertSame(1, $this->stock()->movements()->where('type', 'release')->count());
        $this->assertDatabaseMissing('coupon_usages', ['order_id' => $order->id]);
        $this->assertSame(0, $coupon->refresh()->used_count);
    }

    public function test_staff_can_confirm_order_below_special_approval_threshold(): void
    {
        config(['orders.special_approval_threshold' => 5000000]);
        $staff = $this->createUserWithRole(RoleName::Staff, 'st-special-normal');
        $order = $this->createOrder('ORD-SPECIAL-NORMAL');
        app(InventoryService::class)->reserve($this->variant->id, 1, (int) $order->id);

        $this->actingAs($staff, 'sanctum')
            ->patchJson("/api/v1/internal/orders/{$order->id}/confirm")
            ->assertOk()
            ->assertJsonPath('data.status', 'confirmed');

        $this->assertSame(9, $this->stock()->on_hand);
        $this->assertSame(0, $this->stock()->reserved);
    }

    public function test_staff_and_customer_cannot_decide_special_order(): void
    {
        $staff = $this->createUserWithRole(RoleName::Staff, 'st-special-forbidden');
        $customer = $this->createUserWithRole(RoleName::Customer);
        $order = $this->createHighValueOrder('ORD-SPECIAL-FORBIDDEN');

        $this->actingAs($staff, 'sanctum')
            ->postJson("/api/v1/internal/orders/{$order->id}/approve-special", ['decision' => 'approved'])
            ->assertForbidden();

        $this->actingAs($customer, 'sanctum')
            ->postJson("/api/v1/internal/orders/{$order->id}/approve-special", ['decision' => 'approved'])
            ->assertForbidden();
    }

    public function test_manager_cannot_decide_special_order_twice(): void
    {
        $manager = $this->createUserWithRole(RoleName::Manager, 'mg-special-once');
        $order = $this->createHighValueOrder('ORD-SPECIAL-ONCE');

        $this->actingAs($manager, 'sanctum')
            ->postJson("/api/v1/internal/orders/{$order->id}/approve-special", ['decision' => 'approved'])
            ->assertOk();

        $this->actingAs($manager, 'sanctum')
            ->postJson("/api/v1/internal/orders/{$order->id}/approve-special", ['decision' => 'approved'])
            ->assertStatus(409);

        $this->assertSame(1, $order->actions()->where('action', 'approve_special')->count());
    }

    public function test_order_list_exposes_special_approval_status_for_high_value_orders(): void
    {
        config(['orders.special_approval_threshold' => 5000000]);
        $manager = $this->createUserWithRole(RoleName::Manager, 'mg-special-list');
        $order = $this->createHighValueOrder('ORD-SPECIAL-LIST');

        $this->actingAs($manager, 'sanctum')
            ->getJson('/api/v1/internal/orders?status=pending')
            ->assertOk()
            ->assertJsonPath('data.0.id', $order->id)
            ->assertJsonPath('data.0.special_approval_status', null);

        $this->actingAs($manager, 'sanctum')
            ->postJson("/api/v1/internal/orders/{$order->id}/approve-special", ['decision' => 'approved'])
            ->assertOk();

        $this->actingAs($manager, 'sanctum')
            ->getJson('/api/v1/internal/orders?status=pending')
            ->assertOk()
            ->assertJsonPath('data.0.id', $order->id)
            ->assertJsonPath('data.0.special_approval_status', 'approved');
    }

    public function test_order_status_transition_dispatches_customer_notification_event(): void
    {
        Event::fake([OrderStatusChanged::class]);

        $staff = $this->createUserWithRole(RoleName::Staff, 'st003');
        $customer = $this->createUserWithRole(RoleName::Customer);
        $order = $this->createOrder('ORD-NOTIFY-1', 'confirmed', $customer);

        $this->actingAs($staff, 'sanctum')
            ->patchJson("/api/v1/internal/orders/{$order->id}/status", ['status' => 'packing'])
            ->assertOk();

        Event::assertDispatched(
            OrderStatusChanged::class,
            fn (OrderStatusChanged $event): bool => $event->userId === $customer->id
                && $event->email === $customer->email
                && $event->order['code'] === $order->order_code
                && $event->fromStatus === 'confirmed'
                && $event->toStatus === 'packing',
        );
    }

    public function test_internal_order_routes_enforce_role_access(): void
    {
        $customer = $this->createUserWithRole(RoleName::Customer);
        $manager = $this->createUserWithRole(RoleName::Manager, 'mg002');
        $order = $this->createOrder('ORD-RBAC-1');

        $this->actingAs($customer, 'sanctum')
            ->getJson('/api/v1/internal/orders')
            ->assertForbidden();

        $this->actingAs($manager, 'sanctum')
            ->postJson("/api/v1/internal/orders/{$order->id}/escalate")
            ->assertForbidden();
    }

    private function createOrder(
        string $orderCode,
        string $status = 'pending',
        ?User $customer = null,
    ): Order {
        $order = Order::query()->create([
            'order_code' => $orderCode,
            'channel' => 'online',
            'user_id' => $customer?->id,
            'status' => $status,
            'payment_status' => 'unpaid',
            'receiver_name' => 'Test customer',
            'subtotal' => 1000000,
            'grand_total' => 1000000,
        ]);
        $order->items()->create([
            'variant_id' => $this->variant->id,
            'product_name' => 'Test road bike',
            'variant_label' => 'M / Black',
            'sku' => $this->variant->sku,
            'unit_price' => 1000000,
            'quantity' => 1,
            'line_total' => 1000000,
        ]);

        return $order;
    }

    private function createHighValueOrder(string $orderCode, ?User $customer = null): Order
    {
        $order = $this->createOrder($orderCode, 'pending', $customer);
        $order->update(['grand_total' => 10_000_001]);

        return $order;
    }

    private function attachCouponUsage(Order $order, User $customer): Coupon
    {
        $coupon = Coupon::query()->create([
            'code' => 'SPECIAL-'.strtoupper(bin2hex(random_bytes(4))),
            'type' => 'fixed',
            'value' => 100,
            'used_count' => 1,
            'per_user_limit' => 1,
            'starts_at' => now()->subDay(),
            'ends_at' => now()->addDay(),
        ]);
        $order->update(['coupon_id' => $coupon->id, 'coupon_code' => $coupon->code]);
        CouponUsage::query()->create([
            'coupon_id' => $coupon->id,
            'user_id' => $customer->id,
            'order_id' => $order->id,
            'discount_amount' => 100,
        ]);

        return $coupon;
    }

    private function stock(): Inventory
    {
        return Inventory::query()->where('variant_id', $this->variant->id)->firstOrFail();
    }

    private function createUserWithRole(RoleName $role, ?string $username = null): User
    {
        $user = User::factory()->create(['username' => $username]);
        $user->assignRole($role->value);

        return $user;
    }
}
