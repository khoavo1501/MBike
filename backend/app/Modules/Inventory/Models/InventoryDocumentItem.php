<?php

namespace App\Modules\Inventory\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class InventoryDocumentItem extends Model
{
    protected $fillable = [
        'inventory_document_id',
        'inventory_id',
        'quantity',
        'delta',
    ];

    protected function casts(): array
    {
        return [
            'quantity' => 'integer',
            'delta' => 'integer',
        ];
    }

    public function document(): BelongsTo
    {
        return $this->belongsTo(InventoryDocument::class, 'inventory_document_id');
    }

    public function inventory(): BelongsTo
    {
        return $this->belongsTo(Inventory::class);
    }
}
