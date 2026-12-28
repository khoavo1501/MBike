<?php

namespace App\Modules\Catalog\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProductResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return ['id' => $this->id, 'category_id' => $this->category_id, 'brand_id' => $this->brand_id, 'name' => $this->name, 'slug' => $this->slug, 'description' => $this->description, 'specs' => $this->specs, 'bike_type' => $this->bike_type, 'base_price' => $this->base_price, 'status' => $this->status, 'is_featured' => $this->is_featured, 'avg_rating' => $this->avg_rating, 'review_count' => $this->review_count, 'source_url' => $this->when($request->is('api/v1/internal/*'), $this->source_url), 'category' => new CategoryResource($this->whenLoaded('category')), 'brand' => new BrandResource($this->whenLoaded('brand')), 'variants' => ProductVariantResource::collection($this->whenLoaded('variants')), 'images' => ProductImageResource::collection($this->whenLoaded('images')), 'created_at' => $this->created_at];
    }
}
