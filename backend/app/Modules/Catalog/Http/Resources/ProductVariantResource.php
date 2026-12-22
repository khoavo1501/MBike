<?php

namespace App\Modules\Catalog\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProductVariantResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return ['id' => $this->id, 'product_id' => $this->product_id, 'sku' => $this->sku, 'frame_size' => $this->frame_size, 'color' => $this->color, 'price' => $this->price, 'sale_price' => $this->sale_price, 'is_active' => $this->is_active, 'images' => ProductImageResource::collection($this->whenLoaded('images'))];
    }
}
