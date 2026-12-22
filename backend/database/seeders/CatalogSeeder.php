<?php

namespace Database\Seeders;

use App\Modules\Catalog\Services\CatalogImporter;
use Illuminate\Database\Seeder;

class CatalogSeeder extends Seeder
{
    /**
     * Seed danh mục, thương hiệu, 95 sản phẩm / 388 biến thể / ảnh từ dữ liệu đã làm sạch.
     * File nguồn: tools/scraper/output/products.json (bản sao đồng bộ tại database/seeders/data/products.json).
     */
    public function run(): void
    {
        $stats = app(CatalogImporter::class)->importFile(
            database_path('seeders/data/products.json'),
        );

        $this->command?->info(sprintf(
            'Catalog: %d sản phẩm mới, %d cập nhật, %d bỏ qua; %d biến thể mới, %d cập nhật; %d ảnh mới.',
            $stats['products_created'],
            $stats['products_updated'],
            $stats['products_skipped'],
            $stats['variants_created'],
            $stats['variants_updated'],
            $stats['images_created'],
        ));
    }
}
