<?php

namespace App\Modules\Inventory\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Inventory\Http\Resources\InventoryResource;
use App\Modules\Inventory\Models\Inventory;
use Illuminate\Http\Request;

class InventoryController extends Controller
{
    public function index(Request $request)
    {
        $filters = $request->validate([
            'q' => ['sometimes', 'string', 'max:150'],
            'brand_id' => ['sometimes', 'integer', 'min:1'],
            'category_id' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);

        $query = Inventory::query()->with([
            'variant.product.brand',
            'variant.product.category',
        ]);
        $this->applyFilters($query, $filters);

        return InventoryResource::collection(
            $query->orderBy('id')->paginate($filters['per_page'] ?? 20)->withQueryString()
        );
    }

    public function lowStock(Request $request)
    {
        $filters = $request->validate([
            'q' => ['sometimes', 'string', 'max:150'],
            'brand_id' => ['sometimes', 'integer', 'min:1'],
            'category_id' => ['sometimes', 'integer', 'min:1'],
            'threshold' => ['sometimes', 'integer', 'min:0'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);

        $threshold = $filters['threshold'] ?? 5;
        $query = Inventory::query()
            ->with(['variant.product.brand', 'variant.product.category'])
            ->whereRaw('(on_hand - reserved) <= ?', [$threshold]);
        $this->applyFilters($query, $filters);

        return InventoryResource::collection(
            $query->orderByRaw('(on_hand - reserved) asc')->orderBy('id')
                ->paginate($filters['per_page'] ?? 20)->withQueryString()
        );
    }

    private function applyFilters($query, array $filters): void
    {
        $query
            ->when($filters['brand_id'] ?? null, fn ($inventory, $id) => $inventory->whereHas(
                'variant.product', fn ($product) => $product->where('brand_id', $id)
            ))
            ->when($filters['category_id'] ?? null, fn ($inventory, $id) => $inventory->whereHas(
                'variant.product', fn ($product) => $product->where('category_id', $id)
            ))
            ->when($filters['q'] ?? null, function ($inventory, $term): void {
                $term = trim($term);
                $inventory->whereHas('variant', function ($variant) use ($term): void {
                    $variant->whereLike('sku', "%{$term}%")
                        ->orWhereHas('product', fn ($product) => $product->whereLike('name', "%{$term}%"));
                });
            });
    }
}
