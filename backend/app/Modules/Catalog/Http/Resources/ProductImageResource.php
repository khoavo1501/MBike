<?php

namespace App\Modules\Catalog\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProductImageResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return ['id' => $this->id, 'variant_id' => $this->variant_id, 'url' => $this->url, 'is_primary' => $this->is_primary, 'sort_order' => $this->sort_order];
    }
}
