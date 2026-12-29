<?php

namespace App\Modules\Cart\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Cart\Models\Cart;
use App\Modules\Promo\Contracts\CouponServiceInterface;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CheckoutQuoteController extends Controller
{
    public function __invoke(Request $request, CouponServiceInterface $coupons): JsonResponse
    {
        $data = $request->validate([
            'coupon_code' => ['nullable', 'string', 'max:100'],
        ]);
        $cart = Cart::query()
            ->firstOrCreate(['user_id' => $request->user()->id])
            ->load(['items.variant.product', 'coupon']);

        $items = $cart->items->map(function ($item): array {
            $variant = $item->variant;
            $unitPrice = (int) ($variant->sale_price ?? $variant->price);

            return [
                'variant_id' => $variant->id,
                'product_name' => $variant->product->name,
                'sku' => $variant->sku,
                'quantity' => $item->quantity,
                'unit_price' => $unitPrice,
                'line_total' => $unitPrice * $item->quantity,
            ];
        });

        $subtotal = (int) $items->sum('line_total');
        $discount = 0;
        $coupon = null;

        $couponCode = $data['coupon_code'] ?? $cart->coupon?->code;
        if (! empty($couponCode)) {
            $coupon = $coupons->validateAndCalculate(
                $couponCode,
                (int) $request->user()->id,
                $subtotal,
            );

            if ($coupon['valid']) {
                $discount = (int) $coupon['discount_amount'];
            }
        }
        $shipping = 0;

        return response()->json([
            'data' => [
                'items' => $items,
                'subtotal' => $subtotal,
                'shipping_fee' => $shipping,
                'discount_total' => $discount,
                'grand_total' => max(0, $subtotal + $shipping - $discount),
                'coupon' => $coupon ? [
                    'valid' => $coupon['valid'],
                    'code' => $coupon['code'],
                    'discount_total' => $coupon['valid'] ? (int) $coupon['discount_amount'] : 0,
                    'message' => $coupon['message'],
                ] : null,
            ],
        ]);
    }
}
