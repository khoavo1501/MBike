<?php

namespace Tests\Feature\Modules;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Cart\Models\Cart;
use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Models\Category;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductVariant;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CartFeatureTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
    }

    public function test_customer_can_add_update_and_delete_cart_items(): void
    {
        $customer = $this->createCustomer();
        $variant = $this->createVariant();
        $client = $this->actingAs($customer, 'sanctum');

        $client->postJson('/api/v1/cart/items', [
            'variant_id' => $variant->id,
            'quantity' => 2,
        ])->assertCreated()
            ->assertJsonPath('data.quantity', 2);

        $client->postJson('/api/v1/cart/items', [
            'variant_id' => $variant->id,
            'quantity' => 3,
        ])->assertOk()
            ->assertJsonPath('data.quantity', 5);

        $cart = $client->getJson('/api/v1/cart')
            ->assertOk()
            ->assertJsonCount(1, 'data.items')
            ->assertJsonPath('data.items.0.quantity', 5);
        $itemId = $cart->json('data.items.0.id');

        $client->putJson("/api/v1/cart/items/{$itemId}", ['quantity' => 1])
            ->assertOk()
            ->assertJsonPath('data.quantity', 1);

        $client->deleteJson("/api/v1/cart/items/{$itemId}")
            ->assertOk();

        $client->getJson('/api/v1/cart')
            ->assertOk()
            ->assertJsonCount(0, 'data.items');
    }

    public function test_cart_rejects_non_positive_quantities(): void
    {
        $customer = $this->createCustomer();
        $variant = $this->createVariant();

        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/cart/items', [
                'variant_id' => $variant->id,
                'quantity' => 0,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['quantity']);
    }

    public function test_customer_can_merge_guest_cart_and_invalid_variants_are_ignored(): void
    {
        $customer = $this->createCustomer();
        $variant = $this->createVariant();
        $client = $this->actingAs($customer, 'sanctum');

        $client->postJson('/api/v1/cart/items', [
            'variant_id' => $variant->id,
            'quantity' => 1,
        ])->assertCreated();

        $client->postJson('/api/v1/cart/merge', [
            'items' => [
                ['variant_id' => $variant->id, 'quantity' => 2],
                ['variant_id' => 999999, 'quantity' => 4],
            ],
        ])->assertOk()
            ->assertJsonCount(1, 'data.items')
            ->assertJsonPath('data.items.0.quantity', 3);
    }

    public function test_customer_can_add_list_and_remove_wishlist_product(): void
    {
        $customer = $this->createCustomer();
        $product = $this->createProduct();
        $client = $this->actingAs($customer, 'sanctum');

        $client->postJson("/api/v1/wishlist/{$product->id}")
            ->assertCreated();
        $client->postJson("/api/v1/wishlist/{$product->id}")
            ->assertCreated();

        $client->getJson('/api/v1/wishlist')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.product.id', $product->id);

        $client->deleteJson("/api/v1/wishlist/{$product->id}")
            ->assertOk();

        $client->getJson('/api/v1/wishlist')
            ->assertOk()
            ->assertJsonCount(0, 'data');
    }

    public function test_checkout_quote_uses_current_variant_price_and_quantity(): void
    {
        $customer = $this->createCustomer();
        $variant = $this->createVariant(price: 1200000, salePrice: 950000);
        $cart = Cart::query()->create(['user_id' => $customer->id]);
        $cart->items()->create([
            'variant_id' => $variant->id,
            'quantity' => 2,
        ]);

        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/checkout/quote')
            ->assertOk()
            ->assertJsonPath('data.items.0.unit_price', 950000)
            ->assertJsonPath('data.items.0.line_total', 1900000)
            ->assertJsonPath('data.subtotal', 1900000)
            ->assertJsonPath('data.shipping_fee', 0)
            ->assertJsonPath('data.discount_total', 0)
            ->assertJsonPath('data.grand_total', 1900000);
    }

    private function createCustomer(): User
    {
        $user = User::factory()->create();
        $user->assignRole(RoleName::Customer->value);

        return $user;
    }

    private function createProduct(): Product
    {
        $category = Category::query()->create(['name' => 'Road', 'slug' => 'road']);
        $brand = Brand::query()->create(['name' => 'Giant', 'slug' => 'giant']);

        return Product::query()->create([
            'category_id' => $category->id,
            'brand_id' => $brand->id,
            'name' => 'Giant Escape',
            'slug' => 'giant-escape',
            'bike_type' => 'road',
            'base_price' => 1200000,
            'status' => 'active',
        ]);
    }

    private function createVariant(int $price = 1200000, ?int $salePrice = null): ProductVariant
    {
        $product = $this->createProduct();

        return ProductVariant::query()->create([
            'product_id' => $product->id,
            'sku' => 'SKU-'.$product->id,
            'frame_size' => 'M',
            'color' => 'Black',
            'price' => $price,
            'sale_price' => $salePrice,
        ]);
    }
}
