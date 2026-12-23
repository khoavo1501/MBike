<?php

namespace Tests\Feature\Modules;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Models\Category;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductImage;
use App\Modules\Catalog\Models\ProductVariant;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CatalogFeatureTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
    }

    public function test_account_and_catalog_public_routes_are_registered(): void
    {
        $this->getJson('/api/v1/me')->assertUnauthorized();
        $this->getJson('/api/v1/products')->assertOk();
        $this->getJson('/api/v1/categories')->assertOk();
        $this->getJson('/api/v1/brands')->assertOk();
    }

    public function test_public_catalog_filters_sorts_and_shows_product_detail(): void
    {
        $road = Category::create(['name' => 'Road', 'slug' => 'road']);
        $mtb = Category::create(['name' => 'MTB', 'slug' => 'mtb']);
        $giant = Brand::create(['name' => 'Giant', 'slug' => 'giant']);
        $trek = Brand::create(['name' => 'Trek', 'slug' => 'trek']);

        $escape = Product::create([
            'category_id' => $road->id, 'brand_id' => $giant->id, 'name' => 'Giant Escape 3', 'slug' => 'giant-escape-3',
            'bike_type' => 'road', 'base_price' => 1000, 'status' => 'active',
        ]);
        $talon = Product::create([
            'category_id' => $mtb->id, 'brand_id' => $giant->id, 'name' => 'Giant Talon 2', 'slug' => 'giant-talon-2',
            'bike_type' => 'mtb', 'base_price' => 800, 'status' => 'active',
        ]);
        $domane = Product::create([
            'category_id' => $road->id, 'brand_id' => $trek->id, 'name' => 'Trek Domane', 'slug' => 'trek-domane',
            'bike_type' => 'road', 'base_price' => 2000, 'status' => 'active',
        ]);
        Product::create([
            'category_id' => $road->id, 'brand_id' => $giant->id, 'name' => 'Secret Bike', 'slug' => 'secret-bike',
            'bike_type' => 'road', 'base_price' => 9999, 'status' => 'hidden',
        ]);

        ProductVariant::create(['product_id' => $escape->id, 'sku' => 'ESC-M', 'frame_size' => 'M', 'color' => 'Black', 'price' => 1000]);
        ProductVariant::create(['product_id' => $talon->id, 'sku' => 'TAL-L', 'frame_size' => 'L', 'color' => 'Blue', 'price' => 1200, 'sale_price' => 900]);
        ProductVariant::create(['product_id' => $domane->id, 'sku' => 'DOM-M', 'frame_size' => 'M', 'color' => 'Red', 'price' => 2000]);
        ProductImage::create(['product_id' => $escape->id, 'url' => 'https://example.com/escape.jpg', 'is_primary' => true]);

        $this->getJson('/api/v1/products?q=escape')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.slug', 'giant-escape-3');

        $this->getJson("/api/v1/products?category={$road->id}")
            ->assertOk()
            ->assertJsonCount(2, 'data');

        $this->getJson("/api/v1/products?brand={$giant->id}")
            ->assertOk()
            ->assertJsonCount(2, 'data');

        $this->getJson('/api/v1/products?type=mtb')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.slug', 'giant-talon-2');

        $this->getJson('/api/v1/products?price_min=900&price_max=1200')
            ->assertOk()
            ->assertJsonCount(2, 'data');

        $this->getJson('/api/v1/products?price_max=1200')
            ->assertOk()
            ->assertJsonCount(2, 'data');

        $this->getJson('/api/v1/products?frame_size=L&color=blue')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.slug', 'giant-talon-2');

        $this->getJson('/api/v1/products?sort=price_asc')
            ->assertOk()
            ->assertJsonPath('data.0.slug', 'giant-talon-2')
            ->assertJsonPath('data.1.slug', 'giant-escape-3')
            ->assertJsonPath('data.2.slug', 'trek-domane');

        $this->getJson('/api/v1/products?sort=price_desc')
            ->assertOk()
            ->assertJsonPath('data.0.slug', 'trek-domane');

        $this->getJson('/api/v1/products?sort=name_asc')
            ->assertOk()
            ->assertJsonPath('data.0.slug', 'giant-escape-3');

        $this->getJson('/api/v1/products?per_page=2')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.total', 3)
            ->assertJsonPath('meta.per_page', 2);

        $this->getJson('/api/v1/products/giant-escape-3')
            ->assertOk()
            ->assertJsonPath('data.name', 'Giant Escape 3')
            ->assertJsonPath('data.base_price', 1000)
            ->assertJsonPath('data.brand.name', 'Giant')
            ->assertJsonPath('data.variants.0.frame_size', 'M')
            ->assertJsonPath('data.images.0.url', 'https://example.com/escape.jpg');

        $this->getJson('/api/v1/products/secret-bike')->assertNotFound();
        $this->getJson('/api/v1/products')->assertJsonMissing(['slug' => 'secret-bike']);
    }

    public function test_related_products_and_search_suggestions(): void
    {
        $category = Category::create(['name' => 'Road', 'slug' => 'road']);
        $otherCategory = Category::create(['name' => 'MTB', 'slug' => 'mtb']);
        $brand = Brand::create(['name' => 'Giant', 'slug' => 'giant']);
        $base = ['category_id' => $category->id, 'brand_id' => $brand->id, 'base_price' => 1000, 'status' => 'active'];
        $current = Product::create($base + ['name' => 'Escape', 'slug' => 'escape']);
        $related = Product::create($base + ['name' => 'Talon', 'slug' => 'talon']);
        Product::create(['category_id' => $otherCategory->id, 'status' => 'hidden'] + $base + ['name' => 'Hidden', 'slug' => 'hidden']);

        $this->getJson("/api/v1/products/{$current->id}/related")
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $related->id);
        $this->getJson('/api/v1/products/suggest?q=g')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson('/api/v1/products/suggest?q=giant')->assertOk()->assertJsonCount(2, 'data')
            ->assertJsonMissing(['slug' => 'hidden']);
        $this->getJson('/api/v1/products?q=giant')->assertOk()->assertJsonCount(2, 'data');
    }

    public function test_public_catalog_filters_featured_products(): void
    {
        $category = Category::create(['name' => 'Road', 'slug' => 'road']);
        $brand = Brand::create(['name' => 'Giant', 'slug' => 'giant']);
        $base = ['category_id' => $category->id, 'brand_id' => $brand->id, 'base_price' => 1000];
        Product::create($base + ['name' => 'Featured', 'slug' => 'featured', 'status' => 'active', 'is_featured' => true]);
        Product::create($base + ['name' => 'Regular', 'slug' => 'regular', 'status' => 'active', 'is_featured' => false]);
        Product::create($base + ['name' => 'Hidden', 'slug' => 'hidden', 'status' => 'hidden', 'is_featured' => true]);

        $this->getJson('/api/v1/products?is_featured=1&per_page=4')
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.slug', 'featured');
        $this->getJson('/api/v1/products?is_featured=0')
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.slug', 'regular');
        $this->getJson('/api/v1/products')->assertOk()->assertJsonCount(2, 'data');
        $this->getJson('/api/v1/products?is_featured=invalid')
            ->assertUnprocessable()->assertJsonValidationErrors(['is_featured']);
    }

    public function test_internal_catalog_endpoints_require_auth_and_roles(): void
    {
        $payload = [
            'name' => 'Test Bike', 'base_price' => 500,
            'category_id' => Category::create(['name' => 'Road', 'slug' => 'road'])->id,
            'brand_id' => Brand::create(['name' => 'Giant', 'slug' => 'giant'])->id,
        ];

        $this->getJson('/api/v1/internal/products')->assertUnauthorized();
        $this->postJson('/api/v1/internal/products', $payload)->assertUnauthorized();

        $customer = $this->createUser(RoleName::Customer);
        $staff = $this->createUser(RoleName::Staff, 'st001');
        $manager = $this->createUser(RoleName::Manager, 'mg001');

        $this->actingAs($customer, 'sanctum')->getJson('/api/v1/internal/products')->assertForbidden();
        $this->actingAs($customer, 'sanctum')->postJson('/api/v1/internal/products', $payload)->assertForbidden();

        $this->actingAs($staff, 'sanctum')->getJson('/api/v1/internal/products')->assertOk();
        $this->actingAs($staff, 'sanctum')->getJson('/api/v1/internal/categories')->assertOk();
        $this->actingAs($staff, 'sanctum')->getJson('/api/v1/internal/brands')->assertOk();
        $this->actingAs($staff, 'sanctum')->postJson('/api/v1/internal/products', $payload)->assertForbidden();
        $this->actingAs($staff, 'sanctum')->postJson('/api/v1/internal/categories', ['name' => 'New'])->assertForbidden();

        $this->actingAs($manager, 'sanctum')->postJson('/api/v1/internal/products', $payload)->assertCreated();
    }

    public function test_manager_can_manage_catalog_and_validation_and_delete_guards_work(): void
    {
        $manager = $this->createUser(RoleName::Manager, 'mg001');
        $client = $this->actingAs($manager, 'sanctum');

        $categoryId = $client->postJson('/api/v1/internal/categories', [
            'name' => 'Road Bikes', 'slug' => 'road-bikes',
        ])->assertCreated()->json('data.id');

        $brandId = $client->postJson('/api/v1/internal/brands', [
            'name' => 'Giant', 'slug' => 'giant',
        ])->assertCreated()->json('data.id');

        $client->postJson('/api/v1/internal/categories', ['name' => 'Road Bikes', 'slug' => 'road-bikes'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['slug']);

        $productRes = $client->postJson('/api/v1/internal/products', [
            'category_id' => $categoryId, 'brand_id' => $brandId,
            'name' => 'Giant Escape 3', 'bike_type' => 'road', 'base_price' => 1000,
            'variants' => [['sku' => 'ESC-M', 'frame_size' => 'M', 'color' => 'Black', 'price' => 1200, 'sale_price' => 1000]],
        ])->assertCreated()
            ->assertJsonPath('data.status', 'hidden')
            ->assertJsonPath('data.base_price', 1000)
            ->assertJsonPath('data.is_featured', false)
            ->assertJsonPath('data.variants.0.is_active', true);

        $productId = $productRes->json('data.id');
        $variantId = $productRes->json('data.variants.0.id');

        $client->postJson('/api/v1/internal/products', [
            'category_id' => $categoryId, 'brand_id' => $brandId, 'name' => 'Bad', 'base_price' => 1000,
            'variants' => [['sku' => 'BAD-1', 'price' => 100, 'sale_price' => 200]],
        ])->assertUnprocessable();

        $client->putJson("/api/v1/internal/products/{$productId}", ['name' => 'Giant Escape 3 Updated'])
            ->assertOk()
            ->assertJsonPath('data.name', 'Giant Escape 3 Updated');

        $client->patchJson("/api/v1/internal/products/{$productId}/status", ['status' => 'active', 'is_featured' => true])
            ->assertOk()
            ->assertJsonPath('data.status', 'active')
            ->assertJsonPath('data.is_featured', true);

        // Hidden product is not exposed publicly until active.
        $client->patchJson("/api/v1/internal/products/{$productId}/status", ['status' => 'hidden'])->assertOk();
        $this->getJson('/api/v1/products/giant-escape-3')->assertNotFound();
        $client->patchJson("/api/v1/internal/products/{$productId}/status", ['status' => 'active'])->assertOk();

        $client->putJson("/api/v1/internal/products/{$productId}/variants/{$variantId}", ['sale_price' => 1300])
            ->assertUnprocessable();

        $newVariantId = $client->postJson("/api/v1/internal/products/{$productId}/variants", [
            'sku' => 'ESC-L', 'frame_size' => 'L', 'color' => 'Blue', 'price' => 1100,
        ])->assertCreated()->json('data.id');

        $client->putJson("/api/v1/internal/products/{$productId}/variants/{$newVariantId}", ['sale_price' => 1050])
            ->assertOk()
            ->assertJsonPath('data.sale_price', 1050);

        $imageId = $client->postJson("/api/v1/internal/products/{$productId}/images", [
            'url' => 'https://example.com/bike.jpg', 'is_primary' => true,
        ])->assertCreated()->json('data.id');

        $client->putJson("/api/v1/internal/products/{$productId}/images/{$imageId}", ['sort_order' => 5])
            ->assertOk()
            ->assertJsonPath('data.sort_order', 5);

        // Categories/brands with products cannot be deleted.
        $client->deleteJson("/api/v1/internal/categories/{$categoryId}")->assertStatus(409);
        $client->deleteJson("/api/v1/internal/brands/{$brandId}")->assertStatus(409);

        // Category tree validation on parent cycle.
        $client->putJson("/api/v1/internal/categories/{$categoryId}", ['parent_id' => $categoryId])
            ->assertUnprocessable();

        $client->deleteJson("/api/v1/internal/products/{$productId}/images/{$imageId}")->assertOk();
        $client->deleteJson("/api/v1/internal/products/{$productId}/variants/{$newVariantId}")->assertOk();
        $client->deleteJson("/api/v1/internal/products/{$productId}")->assertOk();

        $client->deleteJson("/api/v1/internal/categories/{$categoryId}")->assertOk();
        $client->deleteJson("/api/v1/internal/brands/{$brandId}")->assertOk();
    }

    private function createUser(RoleName $role, ?string $username = null): User
    {
        $user = User::factory()->create(['username' => $username]);
        $user->assignRole($role->value);

        return $user;
    }
}
