<?php

namespace App\Modules\Review\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Review\Models\Review;
use App\Modules\Review\Models\ReviewReply;
use App\Support\Enums\OrderStatus;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class ReviewController extends Controller
{
    public function indexByProduct(int $productId): JsonResponse
    {
        $reviews = Review::query()
            ->with('replies')
            ->where('product_id', $productId)
            ->where('is_visible', true)
            ->orderByDesc('id')
            ->paginate(10);

        $summary = Review::query()
            ->where('product_id', $productId)
            ->where('is_visible', true)
            ->selectRaw('COUNT(*) as review_count, COALESCE(AVG(rating), 0) as avg_rating')
            ->first();

        return response()->json([
            ...$reviews->toArray(),
            'summary' => [
                'review_count' => (int) ($summary->review_count ?? 0),
                'avg_rating' => round((float) ($summary->avg_rating ?? 0), 2),
            ],
        ]);
    }

    public function store(Request $request, int $productId): JsonResponse
    {
        $validated = $request->validate([
            'order_item_id' => ['required', 'integer', 'unique:reviews,order_item_id'],
            'rating' => ['required', 'integer', 'min:1', 'max:5'],
            'comment' => ['nullable', 'string', 'max:2000'],
        ]);

        $userId = (int) $request->user()->id;

        if ($productId <= 0 && Schema::hasTable('order_items') && Schema::hasTable('product_variants')) {
            $resolvedProductId = DB::table('order_items')
                ->join('product_variants', 'product_variants.id', '=', 'order_items.variant_id')
                ->where('order_items.id', $validated['order_item_id'])
                ->value('product_variants.product_id');

            if (! $resolvedProductId) {
                return response()->json([
                    'message' => 'Không tìm thấy sản phẩm tương ứng với dòng đơn hàng.',
                ], 422);
            }

            $productId = (int) $resolvedProductId;
        }

        if (Schema::hasTable('order_items') && Schema::hasTable('orders')) {
            $query = DB::table('order_items')
                ->join('orders', 'orders.id', '=', 'order_items.order_id')
                ->where('order_items.id', $validated['order_item_id'])
                ->where('orders.user_id', $userId)
                ->whereIn('orders.status', OrderStatus::revenueStatuses());

            if (Schema::hasTable('product_variants') && Schema::hasColumn('order_items', 'variant_id')) {
                $query->join('product_variants', 'product_variants.id', '=', 'order_items.variant_id')
                    ->where('product_variants.product_id', $productId);
            } elseif (Schema::hasColumn('order_items', 'product_id')) {
                $query->where('order_items.product_id', $productId);
            }

            if (! $query->exists()) {
                return response()->json([
                    'message' => 'Bạn chỉ có thể đánh giá sản phẩm sau khi đơn hàng đã được giao thành công.',
                ], 422);
            }
        }

        $review = Review::query()->create([
            'product_id' => $productId,
            'user_id' => $userId,
            'order_item_id' => $validated['order_item_id'],
            'rating' => $validated['rating'],
            'comment' => $validated['comment'] ?? null,
            'is_visible' => true,
        ]);

        $this->syncProductRating($productId);

        return response()->json(['data' => $review->load('replies')], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $review = Review::query()
            ->where('id', $id)
            ->where('user_id', (int) $request->user()->id)
            ->firstOrFail();

        $validated = $request->validate([
            'rating' => ['sometimes', 'integer', 'min:1', 'max:5'],
            'comment' => ['nullable', 'string', 'max:2000'],
        ]);

        $review->update($validated);
        $this->syncProductRating($review->product_id);

        return response()->json(['data' => $review->fresh()->load('replies')]);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $review = Review::query()
            ->where('id', $id)
            ->where('user_id', (int) $request->user()->id)
            ->firstOrFail();

        $productId = $review->product_id;
        $review->delete();
        $this->syncProductRating($productId);

        return response()->json(['message' => 'Đã xóa đánh giá.']);
    }

    public function internalIndex(Request $request): JsonResponse
    {
        $query = Review::query()->with('replies')->orderByDesc('id');

        if ($request->filled('is_visible')) {
            $query->where('is_visible', filter_var($request->input('is_visible'), FILTER_VALIDATE_BOOLEAN));
        }

        if ($request->filled('rating')) {
            $query->where('rating', (int) $request->input('rating'));
        }

        return response()->json($query->paginate(20));
    }

    public function reply(Request $request, int $id): JsonResponse
    {
        $review = Review::query()->findOrFail($id);

        $validated = $request->validate([
            'content' => ['required', 'string', 'max:2000'],
        ]);

        $reply = ReviewReply::query()->create([
            'review_id' => $review->id,
            'staff_id' => (int) $request->user()->id,
            'content' => $validated['content'],
            'created_at' => now(),
        ]);

        return response()->json(['data' => $reply], 201);
    }

    public function toggleVisibility(Request $request, int $id): JsonResponse
    {
        $review = Review::query()->findOrFail($id);

        $validated = $request->validate([
            'is_visible' => ['required', 'boolean'],
        ]);

        $review->update([
            'is_visible' => $validated['is_visible'],
            'hidden_by' => $validated['is_visible'] ? null : (int) $request->user()->id,
        ]);

        $this->syncProductRating($review->product_id);

        return response()->json(['data' => $review->fresh()->load('replies')]);
    }

    private function syncProductRating(int $productId): void
    {
        if (! Schema::hasTable('products')) {
            return;
        }

        $stats = Review::query()
            ->where('product_id', $productId)
            ->where('is_visible', true)
            ->selectRaw('COUNT(*) as review_count, COALESCE(AVG(rating), 0) as avg_rating')
            ->first();

        DB::table('products')
            ->where('id', $productId)
            ->update([
                'review_count' => (int) ($stats->review_count ?? 0),
                'avg_rating' => round((float) ($stats->avg_rating ?? 0), 2),
            ]);
    }
}
