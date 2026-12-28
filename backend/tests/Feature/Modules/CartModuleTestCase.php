<?php

namespace Tests\Feature\Modules;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Models\Category;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductVariant;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

abstract class CartModuleTestCase extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
    }

    protected function customerToken(string $email): string
    {
        $user = User::factory()->create(['email' => $email]);
        $user->assignRole(RoleName::Customer->value);

        return $user->createToken('cart-feature-test', ['customer'])->plainTextToken;
    }

    protected function staffToken(string $email): string
    {
        $user = User::factory()->create(['email' => $email]);
        $user->assignRole(RoleName::Staff->value);

        return $user->createToken('cart-feature-test', ['staff'])->plainTextToken;
    }

    protected function createProduct(string $status = 'active'): Product
    {
        $suffix = Str::lower(Str::random(10));
        $category = Category::query()->create(['name' => "Category {$suffix}"]);
        $brand = Brand::query()->create(['name' => "Brand {$suffix}"]);

        return Product::query()->create([
            'category_id' => $category->id,
            'brand_id' => $brand->id,
            'name' => "Test bike {$suffix}",
            'slug' => "test-bike-{$suffix}",
            'base_price' => 1000,
            'status' => $status,
        ]);
    }

    protected function createVariant(
        Product $product,
        string $sku,
        int $price = 1000,
        ?int $salePrice = null,
        bool $active = true,
    ): ProductVariant {
        return ProductVariant::query()->create([
            'product_id' => $product->id,
            'sku' => $sku,
            'frame_size' => 'M',
            'color' => 'Blue',
            'price' => $price,
            'sale_price' => $salePrice,
            'is_active' => $active,
        ]);
    }
}
