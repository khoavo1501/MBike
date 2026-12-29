<?php

namespace App\Modules\Order\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Order extends Model
{
    protected $fillable = [
        'order_code',
        'channel',
        'user_id',
        'created_by',
        'status',
        'payment_status',
        'payment_method',
        'receiver_name',
        'receiver_phone',
        'shipping_address',
        'subtotal',
        'shipping_fee',
        'discount_total',
        'grand_total',
        'coupon_id',
        'coupon_code',
        'carrier',
        'tracking_code',
        'note',
        'confirmed_by',
        'confirmed_at',
        'cancel_reason',
        'escalated_to',
    ];

    protected function casts(): array
    {
        return [
            'subtotal' => 'integer',
            'shipping_fee' => 'integer',
            'discount_total' => 'integer',
            'grand_total' => 'integer',
            'confirmed_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(OrderItem::class);
    }

    public function actions(): HasMany
    {
        return $this->hasMany(OrderAction::class);
    }

    public function requests(): HasMany
    {
        return $this->hasMany(OrderRequest::class);
    }

    public function statusHistories(): HasMany
    {
        return $this->hasMany(OrderStatusHistory::class);
    }

    public function scopeSearch(Builder $query, string $term): Builder
    {
        $term = trim($term);

        return $query->where(function (Builder $query) use ($term): void {
            $query->whereLike('order_code', "%{$term}%")
                ->orWhereLike('receiver_name', "%{$term}%")
                ->orWhereLike('receiver_phone', "%{$term}%")
                ->orWhereHas('user', fn (Builder $user) => $user
                    ->whereLike('full_name', "%{$term}%")
                    ->orWhereLike('email', "%{$term}%"));
        });
    }
}
