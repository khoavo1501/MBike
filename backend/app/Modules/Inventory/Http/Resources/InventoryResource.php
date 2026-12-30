<?php

namespace App\Modules\Inventory\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class InventoryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $variant = $this->variant;
        $product = $variant?->product;

        return [
            'id' => $this->id,
            'variant_id' => $this->variant_id,
            'sku' => $variant?->sku,
            'on_hand' => $this->on_hand,
            'reserved' => $this->reserved,
            'available' => $this->available,
            'variant' => $variant ? [
                'id' => $variant->id,
                'frame_size' => $variant->frame_size,
                'color' => $variant->color,
                'price' => $variant->price,
                'sale_price' => $variant->sale_price,
            ] : null,
            'product' => $product ? [
                'id' => $product->id,
                'name' => $product->name,
                'slug' => $product->slug,
                'brand' => $product->brand?->name,
                'category' => $product->category?->name,
            ] : null,
            'updated_at' => $this->updated_at,
        ];
    }
}
