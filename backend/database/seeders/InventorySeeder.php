<?php

namespace Database\Seeders;

use App\Modules\Catalog\Models\ProductVariant;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class InventorySeeder extends Seeder
{
    public function run(): void
    {
        $catalog = json_decode(
            file_get_contents(database_path('seeders/data/products.json')),
            true,
            512,
            JSON_THROW_ON_ERROR,
        );

        $stockBySku = [];
        foreach ($catalog['products'] ?? [] as $product) {
            foreach ($product['variants'] ?? [] as $variant) {
                if (isset($variant['sku'])) {
                    $stockBySku[(string) $variant['sku']] = max(0, (int) ($variant['stock'] ?? 0));
                }
            }
        }

        $now = now();
        $rows = ProductVariant::query()
            ->select(['id', 'sku'])
            ->get()
            ->map(fn (ProductVariant $variant): array => [
                'variant_id' => $variant->id,
                'on_hand' => $stockBySku[$variant->sku] ?? 0,
                'reserved' => 0,
                'created_at' => $now,
                'updated_at' => $now,
            ])
            ->all();

        foreach (array_chunk($rows, 500) as $chunk) {
            // Keep existing stock balances intact when the seeder is run again.
            DB::table('inventories')->insertOrIgnore($chunk);
        }

        $this->command?->info(sprintf('Inventory: seeded balances for %d variants.', count($rows)));
    }
}
