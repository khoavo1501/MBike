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
use App\Modules\Order\Models\Order;
use App\Modules\Notify\Events\OrderStatusChanged;
use App\Modules\Notify\Models\AppNotification;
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
    ): Order
    {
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

    private function createUserWithRole(RoleName $role, ?string $username = null): User
    {
        $user = User::factory()->create(['username' => $username]);
        $user->assignRole($role->value);

        return $user;
    }
}
