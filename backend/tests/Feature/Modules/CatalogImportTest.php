<?php

namespace Tests\Feature\Modules;

use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Models\Category;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductImage;
use App\Modules\Catalog\Models\ProductVariant;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class CatalogImportTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
    }

    public function test_import_command_imports_catalog_data_and_is_idempotent(): void
    {
        $path = $this->writeFixture([
            'meta' => ['categories' => ['xe-dap-dia-hinh', 'xe-dap-tre-em']],
            'products' => [
                [
                    'name' => 'Xe Đạp Địa Hình Test A',
                    'slug' => 'xe-dap-dia-hinh-test-a',
                    'brand' => 'RAPTOR',
                    'category' => 'Xe đạp địa hình',
                    'category_slug' => 'xe-dap-dia-hinh',
                    'bike_type' => 'mtb',
                    'base_price' => 4990000,
                    'description' => 'Mô tả sản phẩm A',
                    'specs' => ['Nhà sản xuất' => 'RAPTOR', 'Năm sản xuất' => '2026'],
                    'source_url' => 'https://xedap.vn/shop/xe-dap-dia-hinh-test-a/',
                    'images' => [
                        ['url' => 'https://api.xedap.vn/products/RAPTOR/a.jpg', 'is_primary' => true],
                        ['url' => 'https://api.xedap.vn/products/RAPTOR/a-2.jpg', 'is_primary' => false],
                    ],
                    'variants' => [
                        [
                            'sku' => 'SKU-A-1', 'frame_size' => 'M', 'color' => 'Black',
                            'price' => 6990000, 'sale_price' => 4990000, 'stock' => 3,
                            'images' => ['https://api.xedap.vn/products/RAPTOR/a.jpg'],
                        ],
                        [
                            'sku' => 'SKU-A-2', 'frame_size' => null, 'color' => 'Grey',
                            'price' => 5990000, 'sale_price' => null, 'stock' => 1,
                            'images' => ['https://api.xedap.vn/products/RAPTOR/a-variant-only.jpg'],
                        ],
                    ],
                ],
                [
                    'name' => 'Xe Đạp Test B',
                    'slug' => 'xe-dap-test-b',
                    'brand' => 'GIANT',
                    'category' => 'Xe đạp trẻ em',
                    'category_slug' => 'xe-dap-tre-em',
                    'bike_type' => 'kids',
                    'base_price' => 2590000,
                    'description' => 'Mô tả sản phẩm B',
                    'specs' => [],
                    'source_url' => 'https://xedap.vn/shop/xe-dap-test-b/',
                    'images' => [['url' => 'https://api.xedap.vn/products/GIANT/b.jpg', 'is_primary' => true]],
                    'variants' => [
                        ['sku' => 'SKU-B-1', 'frame_size' => 'S', 'color' => null, 'price' => 2590000, 'sale_price' => null, 'stock' => 0, 'images' => []],
                        // SKU trùng với sản phẩm A (lỗi dữ liệu) phải bị bỏ qua.
                        ['sku' => 'SKU-A-1', 'frame_size' => 'S', 'color' => 'Black', 'price' => 2590000, 'sale_price' => null, 'stock' => 0, 'images' => []],
                    ],
                ],
                // Sản phẩm lỗi (không có biến thể) phải bị bỏ qua.
                [
                    'name' => 'Sản phẩm lỗi',
                    'slug' => 'san-pham-loi',
                    'brand' => 'RAPTOR',
                    'category_slug' => 'xe-dap-dia-hinh',
                    'base_price' => 1000000,
                    'variants' => [],
                ],
            ],
        ]);

        try {
            $this->artisan('catalog:import', ['--path' => $path])
                ->expectsOutputToContain('Import Catalog từ:')
                ->assertSuccessful();

            $this->assertSame(2, Category::count());
            $this->assertSame(2, Brand::count());
            $this->assertSame('Xe đạp trẻ em', Category::where('slug', 'xe-dap-tre-em')->value('name'));
            $this->assertSame(2, Product::count());
            $this->assertSame(3, ProductVariant::count());
            $this->assertSame(4, ProductImage::count());

            $productA = Product::where('slug', 'xe-dap-dia-hinh-test-a')->firstOrFail();
            $this->assertSame('active', $productA->status);
            $this->assertSame(4990000, $productA->base_price);
            $this->assertSame('RAPTOR', $productA->brand->name);
            $this->assertSame('Xe đạp địa hình', $productA->category->name);
            $this->assertSame(['Nhà sản xuất' => 'RAPTOR', 'Năm sản xuất' => '2026'], $productA->specs);
            $this->assertSame('https://xedap.vn/shop/xe-dap-dia-hinh-test-a/', $productA->source_url);

            $variantA1 = ProductVariant::where('sku', 'SKU-A-1')->firstOrFail();
            $this->assertSame(4990000, $variantA1->sale_price);
            $this->assertSame($productA->id, $variantA1->product_id);
            $variantA2 = ProductVariant::where('sku', 'SKU-A-2')->firstOrFail();
            $this->assertNull($variantA2->sale_price);
            $this->assertNull($variantA2->frame_size);

            // Ảnh đầu tiên là primary, ảnh riêng của biến thể được gắn variant_id.
            $this->assertTrue(ProductImage::where('product_id', $productA->id)->where('url', 'https://api.xedap.vn/products/RAPTOR/a.jpg')->value('is_primary'));
            $this->assertSame(
                $variantA1->id,
                ProductImage::where('product_id', $productA->id)->where('url', 'https://api.xedap.vn/products/RAPTOR/a.jpg')->value('variant_id')
            );
            $this->assertSame(
                $variantA2->id,
                ProductImage::where('product_id', $productA->id)->where('url', 'https://api.xedap.vn/products/RAPTOR/a-variant-only.jpg')->value('variant_id')
            );

            $productB = Product::where('slug', 'xe-dap-test-b')->firstOrFail();
            $this->assertNull($productB->specs);
            $this->assertSame(2590000, $productB->base_price);
            $this->assertSame(1, $productB->variants()->count());

            // Chạy lại không nhân bản dữ liệu.
            $this->artisan('catalog:import', ['--path' => $path])->assertSuccessful();

            $this->assertSame(2, Category::count());
            $this->assertSame(2, Brand::count());
            $this->assertSame(2, Product::count());
            $this->assertSame(3, ProductVariant::count());
            $this->assertSame(4, ProductImage::count());
            $this->assertSame(3, ProductImage::where('product_id', $productA->id)->count());
            $this->assertSame(1, ProductImage::where('product_id', $productA->id)->where('is_primary', true)->count());
        } finally {
            @unlink($path);
        }
    }

    public function test_dry_run_and_missing_file_are_handled(): void
    {
        $path = $this->writeFixture([
            'meta' => ['categories' => ['xe-dap-dua']],
            'products' => [[
                'name' => 'Xe Đạp Dry Run',
                'slug' => 'xe-dap-dry-run',
                'brand' => 'GIANT',
                'category' => 'Xe đạp đua',
                'category_slug' => 'xe-dap-dua',
                'bike_type' => 'road',
                'base_price' => 5000000,
                'description' => 'Mô tả',
                'specs' => [],
                'source_url' => 'https://xedap.vn/shop/xe-dap-dry-run/',
                'images' => [['url' => 'https://api.xedap.vn/products/GIANT/dry.jpg', 'is_primary' => true]],
                'variants' => [[
                    'sku' => 'SKU-DRY-1', 'frame_size' => 'M', 'color' => 'Blue',
                    'price' => 5000000, 'sale_price' => null, 'stock' => 2, 'images' => [],
                ]],
            ]],
        ]);

        try {
            $this->artisan('catalog:import', ['--path' => $path, '--dry-run' => true])
                ->expectsOutputToContain('[dry-run]')
                ->assertSuccessful();

            $this->assertSame(0, Product::count());
            $this->assertSame(0, Category::count());
            $this->assertSame(0, ProductVariant::count());
            $this->assertSame(0, ProductImage::count());
        } finally {
            @unlink($path);
        }

        $this->artisan('catalog:import', ['--path' => storage_path('framework/testing/khong-ton-tai.json')])
            ->expectsOutputToContain('Không tìm thấy file dữ liệu')
            ->assertFailed();
    }

    public function test_seed_dataset_matches_scraper_output_and_seeds_95_products(): void
    {
        $seedPath = database_path('seeders/data/products.json');
        $scraperPath = base_path('../tools/scraper/output/products.json');

        $this->assertFileExists($seedPath);
        if (is_file($scraperPath)) {
            $this->assertSame(
                hash_file('sha256', $scraperPath),
                hash_file('sha256', $seedPath),
                'Bản sao seed data và output scraper đã lệch nhau — cần đồng bộ lại.'
            );
        }

        $payload = json_decode((string) file_get_contents($seedPath), true);

        $this->assertGreaterThanOrEqual(80, count($payload['products']));
        $this->assertLessThanOrEqual(100, count($payload['products']));

        $this->seed(CatalogSeeder::class);

        $this->assertSame(95, Product::count());
        $this->assertSame(95, Product::where('status', 'active')->count());
        $this->assertSame(388, ProductVariant::count());
        $this->assertSame(5, Category::count());
        $this->assertSame(11, Brand::count());
        $this->assertSame(1445, ProductImage::count());
        $this->assertSame(95, ProductImage::where('is_primary', true)->count());
        $this->assertSame(0, Product::whereDoesntHave('variants')->count());
        $this->assertSame(0, Product::whereDoesntHave('images')->count());

        // base_price phải bằng giá thấp nhất sau khuyến mãi của biến thể đang bật.
        $mismatched = DB::table('products as p')
            ->whereRaw('p.base_price <> (select min(coalesce(v.sale_price, v.price)) from product_variants v where v.product_id = p.id and v.is_active = true)')
            ->count();
        $this->assertSame(0, $mismatched);

        $variantWithoutProduct = ProductVariant::whereNotIn('product_id', Product::pluck('id'))->count();
        $this->assertSame(0, $variantWithoutProduct);

        $first = Product::orderBy('name')->firstOrFail();
        $this->getJson('/api/v1/products?per_page=1&sort=name_asc')
            ->assertOk()
            ->assertJsonPath('meta.total', 95)
            ->assertJsonPath('data.0.slug', $first->slug);

        $this->getJson("/api/v1/products/{$first->slug}")
            ->assertOk()
            ->assertJsonPath('data.slug', $first->slug)
            ->assertJsonPath('data.base_price', $first->base_price);
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function writeFixture(array $payload): string
    {
        $path = tempnam(sys_get_temp_dir(), 'mbike-catalog-');
        file_put_contents($path, json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));

        return $path;
    }
}
