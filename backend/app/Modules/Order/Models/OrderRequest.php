<?php

namespace App\Modules\Order\Models;

use App\Models\User;
use App\Modules\Payment\Models\Refund;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

class OrderRequest extends Model
{
    protected $fillable = [
        'order_id',
        'requested_by',
        'type',
        'reason',
        'status',
        'decided_by',
        'decision_note',
        'decided_at',
    ];

    protected function casts(): array
    {
        return [
            'decided_at' => 'datetime',
        ];
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }

    public function requester(): BelongsTo
    {
        return $this->belongsTo(User::class, 'requested_by');
    }

    public function refund(): HasOne
    {
        return $this->hasOne(Refund::class, 'order_request_id');
    }
}
