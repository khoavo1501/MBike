<?php

namespace Tests\Feature\Modules;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class StatsFeatureTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
        $this->createAndSeedAnalyticsTables();
    }

    public function test_stats_and_exports_enforce_authentication_and_rbac(): void
    {
        $this->getJson('/api/v1/internal/stats/overview')->assertUnauthorized();
        $this->getJson('/api/v1/internal/exports/orders')->assertUnauthorized();

        $customer = $this->createUserWithRole(RoleName::Customer);
        $staff = $this->createUserWithRole(RoleName::Staff, 'st001');
        $manager = $this->createUserWithRole(RoleName::Manager, 'mg001');
        $admin = $this->createUserWithRole(RoleName::Admin, 'ad001');

        // Customer is blocked from all internal stats & exports
        $this->actingAs($customer, 'sanctum')->getJson('/api/v1/internal/stats/overview')->assertForbidden();
        $this->actingAs($customer, 'sanctum')->getJson('/api/v1/internal/stats/revenue')->assertForbidden();
        $this->actingAs($customer, 'sanctum')->getJson('/api/v1/internal/exports/orders')->assertForbidden();

        // Staff: overview returns limited fields only; other stats & exports return 403
        $this->actingAs($staff, 'sanctum')
            ->getJson('/api/v1/internal/stats/overview')
            ->assertOk()
            ->assertJsonStructure(['data' => ['orders_count', 'products_count', 'open_complaints']])
            ->assertJsonMissingPath('data.revenue_total')
            ->assertJsonMissingPath('data.users_count');

        $this->actingAs($staff, 'sanctum')->getJson('/api/v1/internal/stats/revenue')->assertForbidden();
        $this->actingAs($staff, 'sanctum')->getJson('/api/v1/internal/stats/orders-by-status')->assertForbidden();
        $this->actingAs($staff, 'sanctum')->getJson('/api/v1/internal/stats/users-growth')->assertForbidden();
        $this->actingAs($staff, 'sanctum')->getJson('/api/v1/internal/exports/orders')->assertForbidden();

        // Manager: overview (with revenue), revenue, orders-by-status, top-products, channels, exports (except users)
        $this->actingAs($manager, 'sanctum')
            ->getJson('/api/v1/internal/stats/overview')
            ->assertOk()
            ->assertJsonPath('data.revenue_total', 15000000)
            ->assertJsonMissingPath('data.users_count');

        $this->actingAs($manager, 'sanctum')->getJson('/api/v1/internal/stats/revenue')->assertOk();
        $this->actingAs($manager, 'sanctum')->getJson('/api/v1/internal/stats/orders-by-status')->assertOk();
        $this->actingAs($manager, 'sanctum')
            ->getJson('/api/v1/internal/stats/top-products')
            ->assertOk()
            ->assertJsonPath('data.0.name', 'Trek Marlin 5')
            ->assertJsonPath('data.0.sold_qty', 2);
        $this->actingAs($manager, 'sanctum')->getJson('/api/v1/internal/stats/channels')->assertOk();
        $this->actingAs($manager, 'sanctum')->getJson('/api/v1/internal/stats/users-growth')->assertForbidden();
        $this->actingAs($manager, 'sanctum')->getJson('/api/v1/internal/exports/users')->assertForbidden();

        // Admin: overview (full), revenue, users-growth, exports including users; manager-only routes blocked
        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/internal/stats/overview')
            ->assertOk()
            ->assertJsonStructure(['data' => ['orders_count', 'products_count', 'open_complaints', 'revenue_total', 'users_count', 'open_reports']]);

        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/internal/stats/revenue')->assertOk();
        $growth = $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/internal/stats/users-growth')
            ->assertOk();
        // Only the customer account is counted; staff/manager/admin are internal accounts.
        $this->assertSame(1, (int) collect($growth->json('data'))->sum('new_users'));
        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/internal/stats/orders-by-status')->assertForbidden();
        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/internal/exports/invalid')->assertUnprocessable();

        $csvRes = $this->actingAs($admin, 'sanctum')
            ->get('/api/v1/internal/exports/orders')
            ->assertOk();

        $this->assertStringContainsString('text/csv', (string) $csvRes->headers->get('Content-Type'));
        $content = $csvRes->streamedContent();
        $this->assertStringContainsString('grand_total', $content);

        $this->actingAs($admin, 'sanctum')
            ->get('/api/v1/internal/exports/users')
            ->assertOk();
    }

    private function createAndSeedAnalyticsTables(): void
    {
        $categoryId = DB::table('categories')->insertGetId([
            'name' => 'MTB', 'slug' => 'mtb', 'sort_order' => 0, 'is_active' => true,
            'created_at' => now(), 'updated_at' => now(),
        ]);
        $brandId = DB::table('brands')->insertGetId([
            'name' => 'Trek', 'slug' => 'trek', 'created_at' => now(), 'updated_at' => now(),
        ]);
        $productId = DB::table('products')->insertGetId([
            'category_id' => $categoryId,
            'brand_id' => $brandId,
            'name' => 'Trek Marlin 5',
            'slug' => 'trek-marlin-5',
            'base_price' => 5000000,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $variantId = DB::table('product_variants')->insertGetId([
            'product_id' => $productId,
            'sku' => 'TM5-M-RED',
            'price' => 5000000,
        ]);

        $orderUserId = User::factory()->create()->id;

        $deliveredOrderId = DB::table('orders')->insertGetId([
            'order_code' => 'ORD-DELIVERED-1',
            'user_id' => $orderUserId,
            'status' => 'delivered',
            'payment_status' => 'paid',
            'channel' => 'online',
            'subtotal' => 10000000,
            'grand_total' => 10000000,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $posOrderId = DB::table('orders')->insertGetId([
            'order_code' => 'ORD-POS-1',
            'user_id' => null,
            'status' => 'completed',
            'payment_status' => 'paid',
            'channel' => 'pos',
            'subtotal' => 5000000,
            'grand_total' => 5000000,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        // Cancelled order must be excluded from revenue
        DB::table('orders')->insert([
            'order_code' => 'ORD-CANCELLED-1',
            'user_id' => $orderUserId,
            'status' => 'cancelled',
            'payment_status' => 'refunded',
            'channel' => 'online',
            'subtotal' => 9000000,
            'grand_total' => 9000000,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        DB::table('order_items')->insert([
            [
                'order_id' => $deliveredOrderId,
                'variant_id' => $variantId,
                'product_name' => 'Trek Marlin 5',
                'variant_label' => 'M / Red',
                'sku' => 'TM5-M-RED',
                'unit_price' => 10000000,
                'quantity' => 1,
                'line_total' => 10000000,
            ],
            [
                'order_id' => $posOrderId,
                'variant_id' => $variantId,
                'product_name' => 'Trek Marlin 5',
                'variant_label' => 'M / Red',
                'sku' => 'TM5-M-RED',
                'unit_price' => 5000000,
                'quantity' => 1,
                'line_total' => 5000000,
            ],
        ]);
    }

    private function createUserWithRole(RoleName $role, ?string $username = null): User
    {
        $user = User::factory()->create([
            'username' => $username,
        ]);
        $user->assignRole($role->value);

        return $user;
    }
}
