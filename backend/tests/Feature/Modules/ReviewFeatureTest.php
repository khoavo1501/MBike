<?php

namespace Tests\Feature\Modules;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use Database\Seeders\RoleSeeder;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class ReviewFeatureTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
        $this->createOrderAndCatalogTables();
    }

    public function test_customer_can_review_only_after_delivered_order_via_variant_join(): void
    {
        $this->postJson('/api/v1/products/1/reviews', [])->assertUnauthorized();

        $buyer = $this->createUserWithRole(RoleName::Customer);
        $otherUser = $this->createUserWithRole(RoleName::Customer);

        $categoryId = DB::table('categories')->insertGetId([
            'name' => 'Road', 'slug' => 'road', 'sort_order' => 0, 'is_active' => true,
            'created_at' => now(), 'updated_at' => now(),
        ]);
        $brandId = DB::table('brands')->insertGetId([
            'name' => 'Giant', 'slug' => 'giant', 'created_at' => now(), 'updated_at' => now(),
        ]);
        $productId = DB::table('products')->insertGetId([
            'category_id' => $categoryId,
            'brand_id' => $brandId,
            'name' => 'Giant Escape 3',
            'slug' => 'giant-escape-3',
            'base_price' => 10000000,
            'avg_rating' => 0,
            'review_count' => 0,
        ]);
        $variantId = DB::table('product_variants')->insertGetId([
            'product_id' => $productId,
            'sku' => 'GE3-M-BLK',
            'price' => 10000000,
        ]);

        $pendingOrderId = DB::table('orders')->insertGetId([
            'user_id' => $buyer->id,
            'status' => 'pending',
            'payment_status' => 'unpaid',
            'channel' => 'online',
            'grand_total' => 10000000,
        ]);
        $pendingItemId = DB::table('order_items')->insertGetId([
            'order_id' => $pendingOrderId,
            'variant_id' => $variantId,
            'quantity' => 1,
            'line_total' => 10000000,
        ]);

        // Pending order cannot be reviewed
        $this->actingAs($buyer, 'sanctum')
            ->postJson("/api/v1/products/{$productId}/reviews", [
                'order_item_id' => $pendingItemId,
                'rating' => 5,
            ])
            ->assertUnprocessable();

        $deliveredOrderId = DB::table('orders')->insertGetId([
            'user_id' => $buyer->id,
            'status' => 'delivered',
            'payment_status' => 'paid',
            'channel' => 'online',
            'grand_total' => 10000000,
        ]);
        $deliveredItemId = DB::table('order_items')->insertGetId([
            'order_id' => $deliveredOrderId,
            'variant_id' => $variantId,
            'quantity' => 1,
            'line_total' => 10000000,
        ]);

        // Other user cannot review buyer's order item
        $this->actingAs($otherUser, 'sanctum')
            ->postJson("/api/v1/products/{$productId}/reviews", [
                'order_item_id' => $deliveredItemId,
                'rating' => 5,
            ])
            ->assertUnprocessable();

        // Buyer can review delivered order item
        $reviewRes = $this->actingAs($buyer, 'sanctum')
            ->postJson("/api/v1/products/{$productId}/reviews", [
                'order_item_id' => $deliveredItemId,
                'rating' => 5,
                'comment' => 'Xe chạy rất êm.',
            ])
            ->assertCreated();

        $reviewId = $reviewRes->json('data.id');

        $this->getJson("/api/v1/products/{$productId}/reviews")
            ->assertOk()
            ->assertJsonPath('summary.review_count', 1);

        // Other user cannot update buyer's review
        $this->actingAs($otherUser, 'sanctum')
            ->putJson("/api/v1/reviews/{$reviewId}", ['rating' => 1])
            ->assertNotFound();

        $this->actingAs($buyer, 'sanctum')
            ->putJson("/api/v1/reviews/{$reviewId}", ['rating' => 4])
            ->assertOk()
            ->assertJsonPath('data.rating', 4);
    }

    public function test_internal_review_moderation_enforces_staff_or_manager_role(): void
    {
        $this->getJson('/api/v1/internal/reviews')->assertUnauthorized();

        $customer = $this->createUserWithRole(RoleName::Customer);
        $this->actingAs($customer, 'sanctum')->getJson('/api/v1/internal/reviews')->assertForbidden();

        $admin = $this->createUserWithRole(RoleName::Admin, 'ad001');
        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/internal/reviews')->assertForbidden();

        $staff = $this->createUserWithRole(RoleName::Staff, 'st001');
        $this->actingAs($staff, 'sanctum')->getJson('/api/v1/internal/reviews')->assertOk();

        $reviewId = DB::table('reviews')->insertGetId([
            'product_id' => 1,
            'user_id' => $customer->id,
            'order_item_id' => 999,
            'rating' => 5,
            'comment' => 'Good',
            'is_visible' => true,
        ]);

        $this->actingAs($staff, 'sanctum')
            ->postJson("/api/v1/internal/reviews/{$reviewId}/reply", ['content' => 'Cảm ơn bạn!'])
            ->assertCreated();

        // Staff can reply but cannot hide/show reviews; only Manager can.
        $this->actingAs($staff, 'sanctum')
            ->patchJson("/api/v1/internal/reviews/{$reviewId}/visibility", ['is_visible' => false])
            ->assertForbidden();

        $manager = $this->createUserWithRole(RoleName::Manager, 'mg001');
        $this->actingAs($manager, 'sanctum')
            ->patchJson("/api/v1/internal/reviews/{$reviewId}/visibility", ['is_visible' => false])
            ->assertOk()
            ->assertJsonPath('data.is_visible', false);
    }

    private function createOrderAndCatalogTables(): void
    {
        Schema::create('orders', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('user_id')->nullable();
            $table->string('status');
            $table->string('payment_status');
            $table->string('channel');
            $table->unsignedBigInteger('grand_total');
            $table->timestamps();
        });

        Schema::create('order_items', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('order_id');
            $table->unsignedBigInteger('variant_id');
            $table->integer('quantity');
            $table->unsignedBigInteger('line_total');
        });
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
