<?php

namespace App\Modules\Inventory\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class InventoryDocumentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code,
            'type' => $this->type,
            'status' => $this->status,
            'reason' => $this->reason,
            'created_by' => $this->created_by,
            'reviewed_by' => $this->reviewed_by,
            'reviewed_at' => $this->reviewed_at,
            'review_note' => $this->review_note,
            'items' => $this->whenLoaded('items', fn () => $this->items->map(fn ($item): array => [
                'id' => $item->id,
                'inventory_id' => $item->inventory_id,
                'variant_id' => $item->inventory?->variant_id,
                'sku' => $item->inventory?->variant?->sku,
                'quantity' => $item->quantity,
                'delta' => $item->delta,
            ])),
            'created_at' => $this->created_at,
        ];
    }
}
