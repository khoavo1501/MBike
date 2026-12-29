<?php

namespace App\Modules\Inventory\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class InventoryMovementResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'inventory_id' => $this->inventory_id,
            'variant_id' => $this->inventory?->variant_id,
            'sku' => $this->inventory?->variant?->sku,
            'inventory_document_id' => $this->inventory_document_id,
            'order_id' => $this->order_id,
            'actor_id' => $this->actor_id,
            'type' => $this->type,
            'quantity' => $this->quantity,
            'on_hand_before' => $this->on_hand_before,
            'on_hand_after' => $this->on_hand_after,
            'reserved_before' => $this->reserved_before,
            'reserved_after' => $this->reserved_after,
            'reason' => $this->reason,
            'created_at' => $this->created_at,
            'document' => $this->whenLoaded(
                'document',
                fn () => $this->document ? InventoryDocumentResource::make($this->document) : null,
            ),
        ];
    }
}
