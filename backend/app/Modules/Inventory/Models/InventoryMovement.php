<?php

namespace App\Modules\Inventory\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class InventoryMovement extends Model
{
    protected $fillable = [
        'inventory_id',
        'inventory_document_id',
        'order_id',
        'actor_id',
        'type',
        'quantity',
        'on_hand_before',
        'on_hand_after',
        'reserved_before',
        'reserved_after',
        'reason',
    ];

    protected function casts(): array
    {
        return [
            'quantity' => 'integer',
            'on_hand_before' => 'integer',
            'on_hand_after' => 'integer',
            'reserved_before' => 'integer',
            'reserved_after' => 'integer',
        ];
    }

    public function inventory(): BelongsTo
    {
        return $this->belongsTo(Inventory::class);
    }

    public function document(): BelongsTo
    {
        return $this->belongsTo(InventoryDocument::class, 'inventory_document_id');
    }

    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_id');
    }
}
