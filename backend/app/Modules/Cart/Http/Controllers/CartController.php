<?php

namespace App\Modules\Cart\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Cart\Models\Cart;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Promo\Contracts\CouponServiceInterface;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CartController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        $cart = $this->cart($request)->load([
            'items.variant.product.brand',
            'items.variant.product.images',
        ]);

        return response()->json(['data' => $cart]);
    }

    public function add(Request $request): JsonResponse
    {
        $data = $request->validate([
            'variant_id' => ['required', 'integer'],
            'quantity' => ['required', 'integer', 'min:1'],
        ]);
        $variant = ProductVariant::query()
            ->where('is_active', true)
            ->whereHas('product', fn ($query) => $query->where('status', 'active'))
            ->findOrFail($data['variant_id']);
        $cart = $this->cart($request);
        $item = $cart->items()->firstOrNew(['variant_id' => $variant->id]);
        $item->quantity = (int) $item->quantity + $data['quantity'];
        $item->save();

        return response()->json(
            ['data' => $item->load('variant.product')],
            $item->wasRecentlyCreated ? 201 : 200,
        );
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $data = $request->validate([
            'quantity' => ['required', 'integer', 'min:1'],
        ]);
        $item = $this->cart($request)->items()->findOrFail($id);
        $item->update(['quantity' => $data['quantity']]);

        return response()->json([
            'data' => $item->fresh('variant.product'),
        ]);
    }

    public function delete(Request $request, int $id): JsonResponse
    {
        $this->cart($request)->items()->whereKey($id)->firstOrFail()->delete();

        return response()->json(['message' => 'Đã xóa sản phẩm khỏi giỏ hàng.']);
    }

    public function clear(Request $request): JsonResponse
    {
        $this->cart($request)->items()->delete();

        return response()->json(['message' => 'Đã xóa giỏ hàng.']);
    }

    public function merge(Request $request): JsonResponse
    {
        $data = $request->validate([
            'items' => ['required', 'array'],
            'items.*.variant_id' => ['required', 'integer'],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
        ]);

        DB::transaction(function () use ($request, $data): void {
            $cart = $this->cart($request, true);
            foreach ($data['items'] as $row) {
                $variant = ProductVariant::query()
                    ->where('is_active', true)
                    ->whereHas('product', fn ($query) => $query->where('status', 'active'))
                    ->find($row['variant_id']);
                if (! $variant) {
                    continue;
                }
                $item = $cart->items()->firstOrNew(['variant_id' => $variant->id]);
                $item->quantity = (int) $item->quantity + $row['quantity'];
                $item->save();
            }
        });

        return $this->show($request);
    }

    public function applyCoupon(Request $request, CouponServiceInterface $coupons): JsonResponse
    {
        $data = $request->validate([
            'code' => ['required', 'string', 'max:100'],
        ]);
        $cart = $this->cart($request)->load('items.variant');
        $subtotal = $this->subtotal($cart);
        $result = $coupons->validateAndCalculate(
            $data['code'],
            (int) $request->user()->id,
            $subtotal,
        );
        if (! $result['valid']) {
            throw ValidationException::withMessages([
                'code' => [$result['message']],
            ]);
        }
        $cart->update(['coupon_id' => $result['coupon_id']]);

        return response()->json([
            'data' => [
                'code' => $result['code'],
                'discount_total' => $result['discount_amount'],
            ],
        ]);
    }

    public function removeCoupon(Request $request): JsonResponse
    {
        $this->cart($request)->update(['coupon_id' => null]);

        return response()->json(['message' => 'Đã gỡ mã giảm giá.']);
    }

    private function cart(Request $request, bool $lock = false): Cart
    {
        $cart = Cart::query()->firstOrCreate([
            'user_id' => $request->user()->id,
        ]);

        if (! $lock) {
            return $cart;
        }

        return Cart::query()
            ->whereKey($cart->id)
            ->lockForUpdate()
            ->firstOrFail();
    }

    private function subtotal(Cart $cart): int
    {
        return (int) $cart->items->sum(function ($item): int {
            $unitPrice = $item->variant->sale_price ?? $item->variant->price;

            return (int) $unitPrice * $item->quantity;
        });
    }
}
