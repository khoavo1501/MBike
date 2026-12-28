<?php

namespace App\Modules\Catalog\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

class Product extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'category_id', 'brand_id', 'name', 'slug', 'description', 'specs', 'bike_type', 'base_price',
        'status', 'is_featured', 'source_url', 'created_by',
    ];

    protected $attributes = [
        'status' => 'hidden',
        'is_featured' => false,
        'avg_rating' => 0,
        'review_count' => 0,
    ];

    protected function casts(): array
    {
        return ['specs' => 'array', 'base_price' => 'integer', 'is_featured' => 'boolean', 'avg_rating' => 'decimal:2', 'review_count' => 'integer'];
    }

    protected static function booted(): void
    {
        static::saving(function (Product $product): void {
            if (blank($product->slug)) {
                $product->slug = Str::slug($product->name);
            }
        });
    }

    public function category()
    {
        return $this->belongsTo(Category::class);
    }

    public function brand()
    {
        return $this->belongsTo(Brand::class);
    }

    public function variants()
    {
        return $this->hasMany(ProductVariant::class);
    }

    public function images()
    {
        return $this->hasMany(ProductImage::class)->orderBy('sort_order');
    }

    public function scopeVisible(Builder $query): Builder
    {
        return $query->where('status', 'active');
    }

    public function refreshBasePrice(): void
    {
        $minimum = $this->variants()->where('is_active', true)->selectRaw('MIN(COALESCE(sale_price, price)) AS minimum')->first()?->minimum;
        if ($minimum !== null) {
            $this->updateQuietly(['base_price' => $minimum]);
        }
    }
}
