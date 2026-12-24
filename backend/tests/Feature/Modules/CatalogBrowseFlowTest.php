<?php

namespace Tests\Feature\Modules;

use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Models\Category;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductVariant;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CatalogBrowseFlowTest extends TestCase
{
    use RefreshDatabase;

    public function test_browsing_filters_and_pagination_work_together(): void
    {
        $category = Category::create(['name' => 'Road', 'slug' => 'road']);
        $brand = Brand::create(['name' => 'Giant', 'slug' => 'giant']);
        for ($i = 1; $i <= 3; $i++) {
            $product = Product::create([
                'category_id' => $category->id, 'brand_id' => $brand->id,
                'name' => 'Bike '.$i, 'slug' => 'bike-'.$i, 'base_price' => $i * 1000,
                'status' => 'active', 'bike_type' => 'road',
            ]);
            ProductVariant::create([
                'product_id' => $product->id, 'sku' => 'SKU-'.$i, 'frame_size' => 'M',
                'color' => 'Black', 'price' => $i * 1000,
            ]);
        }

        $this->getJson('/api/v1/products?q=Giant&type=road&frame_size=M&color=black&price_max=3000&sort=price_asc&per_page=2&page=2')
            ->assertOk()->assertJsonPath('meta.total', 3)->assertJsonPath('meta.current_page', 2)
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.slug', 'bike-3');
        $this->getJson('/api/v1/products?frame_size=XL')->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_related_products_are_limited_and_prefer_the_same_category(): void
    {
        $category = Category::create(['name' => 'Road', 'slug' => 'road']);
        $other = Category::create(['name' => 'Mountain', 'slug' => 'mountain']);
        $brand = Brand::create(['name' => 'Giant', 'slug' => 'giant']);
        $otherBrand = Brand::create(['name' => 'Trek', 'slug' => 'trek']);
        $base = ['category_id' => $category->id, 'brand_id' => $brand->id, 'base_price' => 1000, 'status' => 'active'];
        $current = Product::create($base + ['name' => 'Current', 'slug' => 'current']);
        for ($i = 1; $i <= 4; $i++) {
            Product::create(['brand_id' => $otherBrand->id] + $base + ['name' => 'Road '.$i, 'slug' => 'road-'.$i]);
        }
        $fallback = Product::create(['category_id' => $other->id] + $base + ['name' => 'Other', 'slug' => 'other']);
        Product::create(['status' => 'hidden'] + $base + ['name' => 'Hidden', 'slug' => 'hidden']);

        $response = $this->getJson('/api/v1/products/'.$current->id.'/related')
            ->assertOk()->assertJsonCount(4, 'data');
        $ids = $response->json('data.*.id');
        $this->assertNotContains($current->id, $ids);
        $this->assertNotContains($fallback->id, $ids);
        $this->assertNotContains('hidden', $response->json('data.*.slug'));
    }
}
