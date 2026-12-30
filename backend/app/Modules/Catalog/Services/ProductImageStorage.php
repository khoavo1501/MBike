<?php

namespace App\Modules\Catalog\Services;

use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductImage;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

class ProductImageStorage
{
    public function save(Product $product, array $data, ?ProductImage $image = null): ProductImage
    {
        $oldUrl = $image?->url;
        $file = $data['image'] ?? null;
        unset($data['image']);
        $newUrl = $file ? $this->store($file) : null;
        if ($newUrl !== null) {
            $data['url'] = $newUrl;
        }

        try {
            $saved = DB::transaction(function () use ($product, $data, $image) {
                // Serialize primary-image changes for this product.
                Product::whereKey($product->id)->lockForUpdate()->firstOrFail();
                if ($data['is_primary'] ?? false) {
                    $others = $product->images();
                    if ($image) {
                        $others->whereKeyNot($image->id);
                    }
                    $others->update(['is_primary' => false]);
                }
                if ($image) {
                    $image->update($data);

                    return $image->fresh();
                }

                return $product->images()->create($data);
            });
        } catch (Throwable $error) {
            if ($newUrl !== null) {
                $this->deleteIfUnused($newUrl);
            }
            throw $error;
        }

        if ($oldUrl !== null && $oldUrl !== $saved->url) {
            $this->deleteIfUnused($oldUrl);
        }

        return $saved;
    }

    public function delete(ProductImage $image): void
    {
        $url = $image->url;
        $image->delete();
        $this->deleteIfUnused($url);
    }

    public function store(UploadedFile $file): string
    {
        $path = $file->storeAs('products', Str::uuid().'.'.$file->extension(), 'public');
        if ($path === false) {
            throw new RuntimeException('Unable to store product image.');
        }

        return Storage::disk('public')->url($path);
    }

    public function deleteIfUnused(string $url): void
    {
        $disk = Storage::disk('public');
        $prefix = rtrim($disk->url('products'), '/').'/';
        if (! str_starts_with($url, $prefix)) {
            return;
        }

        $filename = substr($url, strlen($prefix));
        if (! preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp)$/i', $filename)) {
            return;
        }
        if (! ProductImage::where('url', $url)->exists()) {
            $disk->delete('products/'.$filename);
        }
    }
}
