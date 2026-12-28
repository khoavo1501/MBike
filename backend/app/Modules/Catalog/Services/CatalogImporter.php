<?php

namespace App\Modules\Catalog\Services;

use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Models\Category;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductImage;
use App\Modules\Catalog\Models\ProductVariant;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

/**
 * Nạp dữ liệu sản phẩm đã làm sạch (tools/scraper/output/products.json) vào các bảng Catalog.
 *
 * - Idempotent: khóa theo slug sản phẩm, SKU biến thể, URL ảnh; chạy lại không nhân bản dữ liệu.
 * - Không ghi đè trạng thái (status) / is_featured mà quản lý đã đặt trên sản phẩm đã tồn tại.
 * - Trường "stock" trong JSON không nằm ở bảng Catalog (tồn kho thuộc InventoryService — P2).
 */
class CatalogImporter
{
    private const CATEGORY_NAMES = [
        'xe-dap-dia-hinh' => 'Xe đạp địa hình',
        'xe-dap-dua' => 'Xe đạp đua',
        'xe-dap-nu' => 'Xe đạp nữ',
        'xe-dap-the-thao-duong-pho' => 'Xe đạp thể thao đường phố',
        'xe-dap-tre-em' => 'Xe đạp trẻ em',
    ];

    /**
     * @return array{
     *     categories_created:int, brands_created:int,
     *     products_created:int, products_updated:int, products_skipped:int,
     *     variants_created:int, variants_updated:int, variants_skipped:int,
     *     images_created:int, images_updated:int,
     *     ignored_stock_fields:int, warnings:list<string>
     * }
     */
    public function importFile(string $path, bool $dryRun = false): array
    {
        if (! is_file($path)) {
            throw new RuntimeException("Không tìm thấy file dữ liệu: {$path}");
        }

        $payload = json_decode((string) file_get_contents($path), true);

        if (! is_array($payload) || ! isset($payload['products']) || ! is_array($payload['products'])) {
            throw new RuntimeException("File dữ liệu không hợp lệ (thiếu mảng products): {$path}");
        }

        return $this->importPayload($payload, $dryRun);
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array{
     *     categories_created:int, brands_created:int,
     *     products_created:int, products_updated:int, products_skipped:int,
     *     variants_created:int, variants_updated:int, variants_skipped:int,
     *     images_created:int, images_updated:int,
     *     ignored_stock_fields:int, warnings:list<string>
     * }
     */
    public function importPayload(array $payload, bool $dryRun = false): array
    {
        $stats = $this->emptyStats();
        $products = array_values(array_filter($payload['products'], 'is_array'));

        DB::beginTransaction();

        try {
            $categories = $this->syncCategories($payload, $products, $stats);

            $seenSlugs = [];
            $seenSkus = [];

            foreach ($products as $index => $raw) {
                $productData = $this->validateProduct($raw, $index, $categories, $seenSlugs, $seenSkus, $stats);

                if ($productData === null) {
                    $stats['products_skipped']++;

                    continue;
                }

                $brand = $this->resolveBrand($productData['brand'], $stats);

                $product = Product::withTrashed()->where('slug', $productData['slug'])->first();

                $attributes = [
                    'category_id' => $productData['category']->id,
                    'brand_id' => $brand->id,
                    'name' => $productData['name'],
                    'slug' => $productData['slug'],
                    'description' => $productData['description'],
                    'specs' => $productData['specs'],
                    'bike_type' => $productData['bike_type'],
                    'base_price' => $productData['base_price'],
                    'source_url' => $productData['source_url'],
                ];

                if ($product === null) {
                    $product = Product::create($attributes + ['status' => 'active', 'is_featured' => false]);
                    $stats['products_created']++;
                } else {
                    if ($product->trashed()) {
                        $product->restore();
                    }
                    $product->update($attributes);
                    $stats['products_updated']++;
                }

                [$variants, $variantImages] = $this->syncVariants($product, $productData['variants'], $stats);

                $this->syncImages($product, $raw, $variants, $variantImages, $stats);

                $stats['ignored_stock_fields'] += count(array_filter(
                    $productData['variants'],
                    fn (array $variant): bool => ($variant['stock'] ?? null) !== null
                ));
            }

            if ($dryRun) {
                DB::rollBack();
            } else {
                DB::commit();
            }
        } catch (Throwable $exception) {
            DB::rollBack();

            throw $exception;
        }

        return $stats;
    }

    /**
     * @return array<string, int|list<string>>
     */
    private function emptyStats(): array
    {
        return [
            'categories_created' => 0,
            'brands_created' => 0,
            'products_created' => 0,
            'products_updated' => 0,
            'products_skipped' => 0,
            'variants_created' => 0,
            'variants_updated' => 0,
            'variants_skipped' => 0,
            'images_created' => 0,
            'images_updated' => 0,
            'ignored_stock_fields' => 0,
            'warnings' => [],
        ];
    }

    /**
     * @param  array<string, mixed>  $payload
     * @param  list<array<string, mixed>>  $products
     * @param  array<string, int|list<string>>  $stats
     * @return array<string, Category>
     */
    private function syncCategories(array $payload, array $products, array &$stats): array
    {
        $names = self::CATEGORY_NAMES;

        foreach ($products as $product) {
            $slug = trim((string) ($product['category_slug'] ?? ''));
            $name = trim((string) ($product['category'] ?? ''));

            if ($slug !== '' && $name !== '') {
                $names[$slug] = $name;
            }
        }

        $slugs = [];

        foreach (($payload['meta']['categories'] ?? []) as $slug) {
            if (is_string($slug) && trim($slug) !== '') {
                $slugs[] = trim($slug);
            }
        }

        foreach ($products as $product) {
            $slug = trim((string) ($product['category_slug'] ?? ''));
            if ($slug !== '') {
                $slugs[] = $slug;
            }
        }

        $categories = [];

        foreach (array_values(array_unique($slugs)) as $order => $slug) {
            if (! preg_match('/^[a-z0-9-]+$/', $slug)) {
                $stats['warnings'][] = "Bỏ qua danh mục không hợp lệ: {$slug}";

                continue;
            }

            $category = Category::withTrashed()->where('slug', $slug)->first();

            if ($category === null) {
                $category = Category::create([
                    'name' => $names[$slug] ?? Str::headline($slug),
                    'slug' => $slug,
                    'sort_order' => $order,
                    'is_active' => true,
                ]);
                $stats['categories_created']++;
            } else {
                if ($category->trashed()) {
                    $category->restore();
                }

                $updates = [];
                if (isset($names[$slug]) && $names[$slug] !== $category->name) {
                    $updates['name'] = $names[$slug];
                }
                if ($category->sort_order !== $order) {
                    $updates['sort_order'] = $order;
                }
                if ($updates !== []) {
                    $category->update($updates);
                }
            }

            $categories[$slug] = $category;
        }

        return $categories;
    }

    /**
     * @param  array<string, mixed>  $raw
     * @param  array<string, Category>  $categories
     * @param  array<string, bool>  $seenSlugs
     * @param  array<string, string>  $seenSkus
     * @param  array<string, int|list<string>>  $stats
     * @return array<string, mixed>|null
     */
    private function validateProduct(array $raw, int $index, array $categories, array &$seenSlugs, array &$seenSkus, array &$stats): ?array
    {
        $label = '#'.($index + 1);

        $slug = trim((string) ($raw['slug'] ?? ''));
        if ($slug === '' || ! preg_match('/^[a-z0-9-]+$/', $slug)) {
            $stats['warnings'][] = "Sản phẩm {$label}: slug không hợp lệ, bỏ qua.";

            return null;
        }

        if (isset($seenSlugs[$slug])) {
            $stats['warnings'][] = "Sản phẩm {$label} ({$slug}): trùng slug trong file, bỏ qua.";

            return null;
        }

        $name = trim((string) ($raw['name'] ?? ''));
        if ($name === '') {
            $stats['warnings'][] = "Sản phẩm {$slug}: thiếu tên, bỏ qua.";

            return null;
        }

        $categorySlug = trim((string) ($raw['category_slug'] ?? ''));
        if ($categorySlug === '' && ! empty($raw['category'])) {
            $categorySlug = Str::slug((string) $raw['category']);
        }

        if ($categorySlug === '' || ! isset($categories[$categorySlug])) {
            $stats['warnings'][] = "Sản phẩm {$slug}: danh mục không hợp lệ, bỏ qua.";

            return null;
        }

        $brandName = trim((string) ($raw['brand'] ?? ''));
        if ($brandName === '') {
            $stats['warnings'][] = "Sản phẩm {$slug}: thiếu thương hiệu, bỏ qua.";

            return null;
        }

        $basePrice = filter_var($raw['base_price'] ?? null, FILTER_VALIDATE_INT);
        if ($basePrice === false || $basePrice < 0) {
            $stats['warnings'][] = "Sản phẩm {$slug}: base_price không hợp lệ, bỏ qua.";

            return null;
        }

        $rawVariants = is_array($raw['variants'] ?? null) ? $raw['variants'] : [];
        $variants = [];

        foreach ($rawVariants as $rawVariant) {
            if (! is_array($rawVariant)) {
                continue;
            }

            $sku = trim((string) ($rawVariant['sku'] ?? ''));
            if ($sku === '' || $sku === '0' || mb_strlen($sku) > 100) {
                $stats['variants_skipped']++;
                $stats['warnings'][] = "Sản phẩm {$slug}: bỏ qua biến thể có SKU không hợp lệ.";

                continue;
            }

            if (isset($variants[$sku]) || (isset($seenSkus[$sku]) && $seenSkus[$sku] !== $slug)) {
                $stats['variants_skipped']++;
                $stats['warnings'][] = "Sản phẩm {$slug}: bỏ qua SKU trùng {$sku}.";

                continue;
            }

            $price = filter_var($rawVariant['price'] ?? null, FILTER_VALIDATE_INT);
            if ($price === false || $price < 0) {
                $stats['variants_skipped']++;
                $stats['warnings'][] = "Sản phẩm {$slug}: bỏ qua SKU {$sku} có giá không hợp lệ.";

                continue;
            }

            $salePrice = null;
            if (array_key_exists('sale_price', $rawVariant) && $rawVariant['sale_price'] !== null) {
                $candidate = filter_var($rawVariant['sale_price'], FILTER_VALIDATE_INT);
                if ($candidate === false || $candidate <= 0 || $candidate > $price) {
                    $stats['warnings'][] = "Sản phẩm {$slug}: SKU {$sku} có sale_price không hợp lệ, bỏ giá khuyến mãi.";
                } else {
                    $salePrice = $candidate;
                }
            }

            $frameSize = $this->nullableString($rawVariant['frame_size'] ?? null, 30);
            $color = $this->nullableString($rawVariant['color'] ?? null, 80);
            if ($frameSize === null && is_string($rawVariant['frame_size'] ?? null) && trim($rawVariant['frame_size']) !== '') {
                $stats['warnings'][] = "Sản phẩm {$slug}: SKU {$sku} có frame_size quá dài, bỏ kích cỡ.";
            }
            if ($color === null && is_string($rawVariant['color'] ?? null) && trim($rawVariant['color']) !== '') {
                $stats['warnings'][] = "Sản phẩm {$slug}: SKU {$sku} có color quá dài, bỏ màu.";
            }

            $variantImageUrls = [];
            foreach ((is_array($rawVariant['images'] ?? null) ? $rawVariant['images'] : []) as $imageUrl) {
                if (is_string($imageUrl)) {
                    $imageUrl = trim($imageUrl);
                    if ($imageUrl !== '' && preg_match('#^https?://#i', $imageUrl)) {
                        $variantImageUrls[$imageUrl] = true;
                    }
                }
            }

            $variants[$sku] = [
                'sku' => $sku,
                'frame_size' => $frameSize,
                'color' => $color,
                'price' => $price,
                'sale_price' => $salePrice,
                'is_active' => true,
                'stock' => $rawVariant['stock'] ?? null,
                'images' => array_keys($variantImageUrls),
            ];
        }

        if ($variants === []) {
            $stats['warnings'][] = "Sản phẩm {$slug}: không có biến thể hợp lệ, bỏ qua.";

            return null;
        }

        $seenSlugs[$slug] = true;
        foreach (array_keys($variants) as $sku) {
            $seenSkus[$sku] = $slug;
        }

        $computedBasePrice = min(array_map(
            fn (array $variant): int => $variant['sale_price'] ?? $variant['price'],
            $variants
        ));

        $description = isset($raw['description']) && is_string($raw['description'])
            ? trim($raw['description'])
            : '';

        $specs = (isset($raw['specs']) && is_array($raw['specs']) && $raw['specs'] !== [])
            ? $raw['specs']
            : null;

        return [
            'slug' => $slug,
            'name' => $name,
            'category' => $categories[$categorySlug],
            'brand' => $brandName,
            'description' => $description !== '' ? $description : null,
            'specs' => $specs,
            'bike_type' => isset($raw['bike_type']) && is_string($raw['bike_type']) && trim($raw['bike_type']) !== ''
                ? trim($raw['bike_type'])
                : null,
            'base_price' => $computedBasePrice >= 0 ? $computedBasePrice : $basePrice,
            'source_url' => isset($raw['source_url']) && is_string($raw['source_url']) && trim($raw['source_url']) !== ''
                ? trim($raw['source_url'])
                : null,
            'variants' => $variants,
        ];
    }

    /**
     * @param  array<string, int|list<string>>  $stats
     */
    private function resolveBrand(string $name, array &$stats): Brand
    {
        $slug = Str::slug($name);
        if ($slug === '') {
            $slug = 'brand-'.substr(md5($name), 0, 8);
        }

        $brand = Brand::withTrashed()->where('slug', $slug)->first()
            ?? Brand::withTrashed()->where('name', $name)->first();

        if ($brand === null) {
            $stats['brands_created']++;

            return Brand::create(['name' => $name, 'slug' => $slug]);
        }

        if ($brand->trashed()) {
            $brand->restore();
        }

        return $brand;
    }

    /**
     * @param  array<string, array<string, mixed>>  $variants
     * @param  array<string, int|list<string>>  $stats
     * @return array{0: array<string, ProductVariant>, 1: array<string, list<int>>}
     */
    private function syncVariants(Product $product, array $variants, array &$stats): array
    {
        $models = [];

        foreach ($variants as $sku => $attributes) {
            $variant = ProductVariant::withTrashed()->where('sku', $sku)->first();

            if ($variant !== null && $variant->product_id !== $product->id) {
                $stats['variants_skipped']++;
                $stats['warnings'][] = "SKU {$sku} đã thuộc sản phẩm khác (#{$variant->product_id}), bỏ qua.";

                continue;
            }

            $payload = [
                'frame_size' => $attributes['frame_size'],
                'color' => $attributes['color'],
                'price' => $attributes['price'],
                'sale_price' => $attributes['sale_price'],
            ];

            if ($variant === null) {
                $variant = $product->variants()->create($payload + [
                    'sku' => $sku,
                    'is_active' => true,
                ]);
                $stats['variants_created']++;
            } else {
                if ($variant->trashed()) {
                    $variant->restore();
                }
                // Giữ is_active hiện tại để không bật lại biến thể quản lý đã tắt.
                $variant->update($payload);
                $stats['variants_updated']++;
            }

            $models[$sku] = $variant;
        }

        $variantImages = [];
        foreach ($variants as $sku => $attributes) {
            if (! isset($models[$sku])) {
                continue;
            }
            foreach ($attributes['images'] as $url) {
                $variantImages[$url][] = $models[$sku]->id;
            }
        }

        return [$models, $variantImages];
    }

    /**
     * @param  array<string, mixed>  $raw
     * @param  array<string, ProductVariant>  $variants
     * @param  array<string, list<int>>  $variantImages
     * @param  array<string, int|list<string>>  $stats
     */
    private function syncImages(Product $product, array $raw, array $variants, array $variantImages, array &$stats): void
    {
        $seenUrls = [];
        $sortOrder = 0;

        $rawImages = is_array($raw['images'] ?? null) ? $raw['images'] : [];

        foreach ($rawImages as $rawImage) {
            $url = is_array($rawImage)
                ? trim((string) ($rawImage['url'] ?? ''))
                : trim((string) $rawImage);

            if ($url === '' || ! preg_match('#^https?://#i', $url) || isset($seenUrls[$url])) {
                continue;
            }

            $seenUrls[$url] = true;
            $primary = is_array($rawImage) && (bool) ($rawImage['is_primary'] ?? false);
            $variantIds = $variantImages[$url] ?? [];
            $variantId = count($variantIds) === 1 ? $variantIds[0] : null;

            $this->syncImage($product, $url, $primary, $sortOrder++, $variantId, $stats);
        }

        foreach ($variantImages as $url => $variantIds) {
            if (isset($seenUrls[$url])) {
                continue;
            }

            $seenUrls[$url] = true;
            $this->syncImage($product, $url, false, $sortOrder++, $variantIds[0] ?? null, $stats);
        }
    }

    /**
     * @param  array<string, int|list<string>>  $stats
     */
    private function syncImage(Product $product, string $url, bool $primary, int $sortOrder, ?int $variantId, array &$stats): void
    {
        $image = ProductImage::query()
            ->where('product_id', $product->id)
            ->where('url', $url)
            ->first();

        $payload = [
            'is_primary' => $primary,
            'sort_order' => $sortOrder,
            'variant_id' => $variantId,
        ];

        if ($image === null) {
            ProductImage::create($payload + [
                'product_id' => $product->id,
                'url' => $url,
            ]);
            $stats['images_created']++;
        } else {
            $image->update($payload);
            $stats['images_updated']++;
        }
    }

    private function nullableString(mixed $value, int $maxLength): ?string
    {
        if (! is_string($value)) {
            return null;
        }

        $trimmed = trim($value);
        if ($trimmed === '' || mb_strlen($trimmed) > $maxLength) {
            return null;
        }

        return $trimmed;
    }
}
