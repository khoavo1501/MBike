<?php

namespace App\Modules\Review\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Review extends Model
{
    protected $fillable = [
        'product_id',
        'user_id',
        'order_item_id',
        'rating',
        'comment',
        'is_visible',
        'hidden_by',
    ];

    protected function casts(): array
    {
        return [
            'product_id' => 'integer',
            'user_id' => 'integer',
            'order_item_id' => 'integer',
            'rating' => 'integer',
            'is_visible' => 'boolean',
        ];
    }

    public function replies(): HasMany
    {
        return $this->hasMany(ReviewReply::class);
    }
}

