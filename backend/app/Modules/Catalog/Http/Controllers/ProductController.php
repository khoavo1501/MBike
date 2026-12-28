<?php

namespace App\Modules\Catalog\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Http\Requests\ProductIndexRequest;
use App\Modules\Catalog\Http\Requests\StoreProductRequest;
use App\Modules\Catalog\Http\Requests\UpdateProductRequest;
use App\Modules\Catalog\Http\Resources\ProductImageResource;
use App\Modules\Catalog\Http\Resources\ProductResource;
use App\Modules\Catalog\Http\Resources\ProductVariantResource;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductImage;
use App\Modules\Catalog\Models\ProductVariant;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class ProductController extends Controller
{
    public function index(ProductIndexRequest $request)
    {
        $filters = $request->validated();
        $query = Product::query()->visible()->with(['category', 'brand', 'images', 'variants' => fn ($q) => $q->where('is_active', true)]);
        $this->applyFilters($query, $filters);

        return ProductResource::collection($query->paginate($filters['per_page'] ?? 20)->withQueryString());
    }

    public function internalIndex(ProductIndexRequest $request)
    {
        $filters = $request->validated();
        $query = Product::query()->with(['category', 'brand', 'images', 'variants']);
        $this->applyFilters($query, $filters);
        if ($filters['status'] ?? null) {
            $query->where('status', $filters['status']);
        }

        return ProductResource::collection($query->paginate($filters['per_page'] ?? 20)->withQueryString());
    }

    public function show(string $slug)
    {
        $product = Product::visible()->with(['category', 'brand', 'images', 'variants' => fn ($q) => $q->where('is_active', true)->with('images')])->where('slug', $slug)->firstOrFail();

        return new ProductResource($product);
    }

    public function related(int $id)
    {
        $product = Product::visible()->findOrFail($id);
        $query = Product::visible()->whereKeyNot($product->id)
            ->where(function ($query) use ($product) {
                $query->where('category_id', $product->category_id)->orWhere('brand_id', $product->brand_id);
                if ($product->bike_type) {
                    $query->orWhere('bike_type', $product->bike_type);
                }
            })
            ->with(['category', 'brand', 'images', 'variants' => fn ($q) => $q->where('is_active', true)])
            ->orderByRaw('CASE WHEN category_id = ? THEN 0 WHEN brand_id = ? THEN 1 ELSE 2 END', [
                $product->category_id, $product->brand_id,
            ])
            ->orderByRaw('CASE WHEN brand_id = ? THEN 0 ELSE 1 END', [$product->brand_id])
            ->orderByDesc('id')->limit(4);

        return ProductResource::collection($query->get());
    }

    public function suggest(Request $request)
    {
        $input = $request->validate(['q' => ['nullable', 'string', 'max:150']]);
        $term = trim($input['q'] ?? '');
        if (mb_strlen($term) < 2) {
            return response()->json(['data' => []]);
        }

        $products = Product::visible()->with(['brand', 'images'])
            ->where(function ($query) use ($term) {
                $query->whereLike('name', "%{$term}%", caseSensitive: false)
                    ->orWhereHas('brand', fn ($brand) => $brand->whereLike('name', "%{$term}%", caseSensitive: false));
            })->orderBy('name')->orderBy('id')->limit(6)->get();

        return response()->json(['data' => $products->map(fn (Product $product) => [
            'id' => $product->id, 'name' => $product->name, 'slug' => $product->slug,
            'brand' => $product->brand?->name, 'base_price' => $product->base_price,
            'image' => $product->images->firstWhere('is_primary', true)?->url ?? $product->images->first()?->url,
        ])]);
    }

    public function internalShow(Product $product)
    {
        return new ProductResource($product->load(['category', 'brand', 'images', 'variants' => fn ($q) => $q->with('images')]));
    }

    public function store(StoreProductRequest $request)
    {
        $data = $request->validated();
        $variants = $data['variants'] ?? [];
        unset($data['variants']);
        $data['status'] ??= 'hidden';

        $product = DB::transaction(function () use ($data, $variants) {
            $product = Product::create($data);
            foreach ($variants as $variant) {
                $product->variants()->create($variant);
            }
            if ($variants !== []) {
                $product->refreshBasePrice();
            }

            return $product;
        });

        return (new ProductResource($product->load(['category', 'brand', 'variants', 'images'])))->response()->setStatusCode(201);
    }

    public function update(UpdateProductRequest $request, Product $product)
    {
        $product->update($request->validated());

        return new ProductResource($product->fresh(['category', 'brand', 'variants', 'images']));
    }

    public function destroy(Product $product)
    {
        $product->delete();

        return response()->json(['message' => 'Product deleted.']);
    }

    public function setStatus(Request $request, Product $product)
    {
        $data = $request->validate(['status' => ['required', Rule::in(['active', 'hidden'])], 'is_featured' => ['sometimes', 'boolean']]);
        $product->update($data);

        return new ProductResource($product->fresh(['category', 'brand', 'variants', 'images']));
    }

    public function storeVariant(Request $request, Product $product)
    {
        $data = $request->validate(['sku' => ['required', 'string', 'max:100', 'unique:product_variants,sku'], 'frame_size' => ['nullable', 'string', 'max:30'], 'color' => ['nullable', 'string', 'max:80'], 'price' => ['required', 'integer', 'min:0'], 'sale_price' => ['nullable', 'integer', 'min:0', 'lte:price'], 'is_active' => ['sometimes', 'boolean']]);
        $variant = $product->variants()->create($data);
        $product->refreshBasePrice();

        return (new ProductVariantResource($variant))->response()->setStatusCode(201);
    }

    public function updateVariant(Request $request, Product $product, ProductVariant $variant)
    {
        abort_unless($variant->product_id === $product->id, 404);
        $data = $request->validate(['sku' => ['sometimes', 'string', 'max:100', Rule::unique('product_variants', 'sku')->ignore($variant->id)], 'frame_size' => ['nullable', 'string', 'max:30'], 'color' => ['nullable', 'string', 'max:80'], 'price' => ['sometimes', 'integer', 'min:0'], 'sale_price' => ['nullable', 'integer', 'min:0'], 'is_active' => ['sometimes', 'boolean']]);
        $effectivePrice = $data['price'] ?? $variant->price;
        $effectiveSale = array_key_exists('sale_price', $data) ? $data['sale_price'] : $variant->sale_price;
        if ($effectiveSale !== null && $effectiveSale > $effectivePrice) {
            return response()->json(['message' => 'The sale price may not exceed the regular price.', 'errors' => ['sale_price' => ['The sale price may not exceed the regular price.']]], 422);
        }
        $variant->update($data);
        $product->refreshBasePrice();

        return new ProductVariantResource($variant->fresh('images'));
    }

    public function destroyVariant(Product $product, ProductVariant $variant)
    {
        abort_unless($variant->product_id === $product->id, 404);
        $variant->delete();
        $product->refreshBasePrice();

        return response()->json(['message' => 'Product variant deleted.']);
    }

    public function storeImage(Request $request, Product $product)
    {
        $data = $request->validate(['variant_id' => ['nullable', 'integer', Rule::exists('product_variants', 'id')->where('product_id', $product->id)->whereNull('deleted_at')], 'url' => ['required', 'url', 'max:2048'], 'is_primary' => ['sometimes', 'boolean'], 'sort_order' => ['sometimes', 'integer', 'min:0']]);
        $image = DB::transaction(function () use ($product, $data) {
            if ($data['is_primary'] ?? false) {
                $product->images()->update(['is_primary' => false]);
            }

            return $product->images()->create($data);
        });

        return (new ProductImageResource($image))->response()->setStatusCode(201);
    }

    public function updateImage(Request $request, Product $product, ProductImage $image)
    {
        abort_unless($image->product_id === $product->id, 404);
        $data = $request->validate([
            'variant_id' => ['sometimes', 'nullable', 'integer', Rule::exists('product_variants', 'id')->where('product_id', $product->id)->whereNull('deleted_at')],
            'url' => ['sometimes', 'required', 'url', 'max:2048'],
            'is_primary' => ['sometimes', 'boolean'],
            'sort_order' => ['sometimes', 'integer', 'min:0'],
        ]);
        DB::transaction(function () use ($product, $image, $data) {
            if ($data['is_primary'] ?? false) {
                $product->images()->whereKeyNot($image->id)->update(['is_primary' => false]);
            }
            $image->update($data);
        });

        return new ProductImageResource($image);
    }

    public function destroyImage(Product $product, ProductImage $image)
    {
        abort_unless($image->product_id === $product->id, 404);
        $image->delete();

        return response()->json(['message' => 'Product image deleted.']);
    }

    private function applyFilters($query, array $filters): void
    {
        $query->when($filters['q'] ?? null, fn ($q, $value) => $q->where(fn ($sub) => $sub->whereLike('name', "%{$value}%", caseSensitive: false)->orWhereLike('description', "%{$value}%", caseSensitive: false)->orWhereHas('brand', fn ($brand) => $brand->whereLike('name', "%{$value}%", caseSensitive: false))))
            ->when($filters['category'] ?? null, fn ($q, $value) => $q->where('category_id', $value))
            ->when($filters['brand'] ?? null, fn ($q, $value) => $q->where('brand_id', $value))
            ->when($filters['type'] ?? null, fn ($q, $value) => $q->where('bike_type', $value));

        if (isset($filters['is_featured'])) {
            $query->where('is_featured', (bool) $filters['is_featured']);
        }

        if (array_intersect_key($filters, array_flip(['price_min', 'price_max', 'frame_size', 'color']))) {
            $query->whereHas('variants', function ($variant) use ($filters) {
                $variant->where('is_active', true);
                if (isset($filters['price_min'])) {
                    $variant->whereRaw('COALESCE(sale_price, price) >= ?', [(int) $filters['price_min']]);
                }
                if (isset($filters['price_max'])) {
                    $variant->whereRaw('COALESCE(sale_price, price) <= ?', [(int) $filters['price_max']]);
                }
                if (isset($filters['frame_size'])) {
                    $variant->where('frame_size', $filters['frame_size']);
                }
                if (isset($filters['color'])) {
                    $variant->whereLike('color', '%'.$filters['color'].'%', caseSensitive: false);
                }
            });
        }

        match ($filters['sort'] ?? 'newest') {
            'price_asc' => $query->orderBy('base_price'),
            'price_desc' => $query->orderByDesc('base_price'),
            'name_asc' => $query->orderBy('name'),
            default => $query->latest(),
        };
    }
}
