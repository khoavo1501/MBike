<?php

namespace App\Modules\Payment\Models;

use App\Models\User;
use App\Modules\Order\Models\Order;
use App\Modules\Order\Models\OrderRequest;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Refund extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'payment_id',
        'order_id',
        'order_request_id',
        'amount',
        'reason',
        'status',
        'error_message',
        'provider_ref',
        'requested_by',
        'approved_by',
        'created_at',
        'processed_at',
        'first_attempt_at',
        'stripe_metadata_enabled',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'integer',
            'created_at' => 'datetime',
            'processed_at' => 'datetime',
            'first_attempt_at' => 'datetime',
            'stripe_metadata_enabled' => 'boolean',
        ];
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }

    public function request(): BelongsTo
    {
        return $this->belongsTo(OrderRequest::class, 'order_request_id');
    }

    public function requester(): BelongsTo
    {
        return $this->belongsTo(User::class, 'requested_by');
    }
}
