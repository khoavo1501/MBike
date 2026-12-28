<?php

namespace App\Modules\Cart\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Cart\Models\Wishlist;
use App\Modules\Catalog\Models\Product;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class WishlistController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $items = Wishlist::query()
            ->where('user_id', $request->user()->id)
            ->with('product.images', 'product.variants')
            ->orderByDesc('created_at')
            ->get();

        return response()->json(['data' => $items]);
    }

    public function store(Request $request, int $productId): JsonResponse
    {
        Product::query()
            ->where('status', 'active')
            ->findOrFail($productId);
        Wishlist::query()->firstOrCreate(
            [
                'user_id' => $request->user()->id,
                'product_id' => $productId,
            ],
            ['created_at' => now()],
        );

        return response()->json(['message' => 'Đã thêm sản phẩm vào danh sách yêu thích.'], 201);
    }

    public function destroy(Request $request, int $productId): JsonResponse
    {
        Wishlist::query()
            ->where('user_id', $request->user()->id)
            ->where('product_id', $productId)
            ->delete();

        return response()->json(['message' => 'Đã bỏ sản phẩm khỏi danh sách yêu thích.']);
    }
}
