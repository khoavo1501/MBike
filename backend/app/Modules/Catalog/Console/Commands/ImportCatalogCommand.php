<?php

namespace App\Modules\Catalog\Console\Commands;

use App\Modules\Catalog\Services\CatalogImporter;
use Illuminate\Console\Command;
use RuntimeException;

class ImportCatalogCommand extends Command
{
    protected $signature = 'catalog:import
        {--path= : Đường dẫn file JSON sản phẩm đã làm sạch (mặc định database/seeders/data/products.json)}
        {--dry-run : Chỉ kiểm tra dữ liệu, không ghi vào CSDL}';

    protected $description = 'Import danh mục, thương hiệu, sản phẩm, biến thể và ảnh từ file JSON đã làm sạch';

    public function handle(CatalogImporter $importer): int
    {
        $path = $this->option('path') ?: database_path('seeders/data/products.json');
        $dryRun = (bool) $this->option('dry-run');

        try {
            $stats = $importer->importFile($path, $dryRun);
        } catch (RuntimeException $exception) {
            $this->error($exception->getMessage());

            return self::FAILURE;
        }

        $this->info(($dryRun ? '[dry-run] ' : '')."Import Catalog từ: {$path}");

        $this->table(['Hạng mục', 'Tạo mới', 'Cập nhật', 'Bỏ qua'], [
            ['Danh mục', $stats['categories_created'], '-', '-'],
            ['Thương hiệu', $stats['brands_created'], '-', '-'],
            ['Sản phẩm', $stats['products_created'], $stats['products_updated'], $stats['products_skipped']],
            ['Biến thể', $stats['variants_created'], $stats['variants_updated'], $stats['variants_skipped']],
            ['Ảnh', $stats['images_created'], $stats['images_updated'], '-'],
        ]);

        if ($stats['ignored_stock_fields'] > 0) {
            $this->line("Bỏ qua trường stock của {$stats['ignored_stock_fields']} biến thể (tồn kho thuộc Inventory — P2).");
        }

        foreach (array_slice($stats['warnings'], 0, 20) as $warning) {
            $this->warn($warning);
        }

        if (count($stats['warnings']) > 20) {
            $this->warn('... và '.(count($stats['warnings']) - 20).' cảnh báo khác.');
        }

        return self::SUCCESS;
    }
}
