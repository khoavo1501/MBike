<?php

namespace App\Modules\Order\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Inventory\Contracts\InventoryServiceInterface;
use App\Modules\Inventory\Exceptions\InventoryConflictException;
use App\Modules\Inventory\Models\Inventory;
use App\Modules\Inventory\Services\InventoryService;
use App\Modules\Order\Models\Order;
use App\Modules\Order\Models\OrderItem;
use App\Modules\Order\Models\OrderStatusHistory;
use App\Modules\Payment\Services\InvoiceService;
use App\Modules\Promo\Contracts\CouponServiceInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class PosOrderController extends Controller
{
    public function quote(Request $request, CouponServiceInterface $coupons): JsonResponse
    {
        $data = $request->validate([
            'items' => ['required', 'array', 'min:1', 'max:50'],
            'items.*.variant_id' => [
                'required', 'integer', 'min:1', 'distinct',
                Rule::exists('product_variants', 'id')->whereNull('deleted_at'),
            ],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:99'],
            'coupon_code' => ['nullable', 'string', 'max:50'],
        ]);

        $subtotal = $this->subtotal($data['items']);
        $coupon = $this->calculateCoupon($coupons, $data['coupon_code'] ?? null, (int) $request->user()->id, $subtotal);

        return response()->json([
            'data' => [
                'subtotal' => $subtotal,
                'discount_total' => $coupon['discount_amount'],
                'grand_total' => $subtotal - $coupon['discount_amount'],
                'coupon_code' => $coupon['code'] ?: null,
            ],
        ]);
    }

    public function products(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'q' => ['nullable', 'string', 'max:150'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);

        $term = trim($filters['q'] ?? '');
        $inventory = Inventory::query()
            ->with(['variant.product.brand', 'variant.product.images'])
            ->whereRaw('on_hand > reserved')
            ->whereHas('variant', function (Builder $variants) use ($term): void {
                $variants->where('is_active', true)
                    ->whereHas('product', fn (Builder $products) => $products->where('status', 'active'))
                    ->when($term !== '', fn (Builder $query) => $query->where(function (Builder $search) use ($term): void {
                        $search->whereLike('sku', "%{$term}%", caseSensitive: false)
                            ->orWhereHas('product', fn (Builder $product) => $product
                                ->whereLike('name', "%{$term}%", caseSensitive: false)
                                ->orWhereHas('brand', fn (Builder $brand) => $brand
                                    ->whereLike('name', "%{$term}%", caseSensitive: false)));
                    }));
            })
            ->orderBy('id')
            ->paginate($filters['per_page'] ?? 40);

        $data = $inventory->getCollection()->map(function (Inventory $stock): array {
            $variant = $stock->variant;
            $product = $variant->product;
            $image = $product->images->firstWhere('is_primary', true) ?? $product->images->first();
            $variantLabel = collect([$variant->frame_size, $variant->color])
                ->filter()
                ->implode(' / ');

            return [
                'variant_id' => $variant->id,
                'product_id' => $product->id,
                'name' => $product->name,
                'brand' => $product->brand?->name,
                'sku' => $variant->sku,
                'variant_label' => $variantLabel !== '' ? $variantLabel : 'Mặc định',
                'price' => (int) ($variant->sale_price ?? $variant->price),
                'available' => $stock->available,
                'image' => $image?->url,
            ];
        });

        return response()->json([
            'data' => $data,
            'meta' => [
                'current_page' => $inventory->currentPage(),
                'last_page' => $inventory->lastPage(),
                'per_page' => $inventory->perPage(),
                'total' => $inventory->total(),
            ],
        ]);
    }

    public function store(
        Request $request,
        InventoryServiceInterface $inventory,
        InventoryService $inventoryService,
        CouponServiceInterface $coupons,
        InvoiceService $invoices,
    ): JsonResponse {
        $data = $request->validate([
            'items' => ['required', 'array', 'min:1', 'max:50'],
            'items.*.variant_id' => [
                'required', 'integer', 'min:1', 'distinct',
                Rule::exists('product_variants', 'id')->whereNull('deleted_at'),
            ],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:99'],
            'payment_method' => ['sometimes', Rule::in(['stripe', 'cash'])],
            'coupon_code' => ['nullable', 'string', 'max:50'],
        ]);
        $paymentMethod = $data['payment_method'] ?? 'stripe';

        $requested = collect($data['items'])->keyBy('variant_id');
        $variants = ProductVariant::query()
            ->with('product')
            ->whereIn('id', $requested->keys())
            ->where('is_active', true)
            ->whereHas('product', fn (Builder $products) => $products->where('status', 'active'))
            ->orderBy('id')
            ->get();

        if ($variants->count() !== $requested->count()) {
            throw ValidationException::withMessages([
                'items' => ['Một hoặc nhiều biến thể không còn được bán.'],
            ]);
        }

        $items = $variants->map(function (ProductVariant $variant) use ($requested): array {
            $quantity = (int) $requested->get($variant->id)['quantity'];
            $price = (int) ($variant->sale_price ?? $variant->price);
            $label = collect([$variant->frame_size, $variant->color])->filter()->implode(' / ');

            return [
                'variant_id' => (int) $variant->id,
                'quantity' => $quantity,
                'product_name' => $variant->product->name,
                'variant_label' => $label !== '' ? $label : 'Mặc định',
                'sku' => $variant->sku,
                'unit_price' => $price,
                'line_total' => $price * $quantity,
            ];
        });
        $subtotal = (int) $items->sum('line_total');
        $coupon = $this->calculateCoupon(
            $coupons,
            $data['coupon_code'] ?? null,
            (int) $request->user()->id,
            $subtotal,
        );
        $discount = $coupon['discount_amount'];
        $grandTotal = $subtotal - $discount;

        if ($grandTotal < 1 && $paymentMethod === 'stripe') {
            throw ValidationException::withMessages([
                'items' => ['Tổng thanh toán Stripe phải lớn hơn 0 đồng.'],
            ]);
        }

        $order = DB::transaction(function () use (
            $items,
            $inventory,
            $inventoryService,
            $coupons,
            $coupon,
            $discount,
            $grandTotal,
            $paymentMethod,
            $request,
            $subtotal,
        ): Order {
            $isCash = $paymentMethod === 'cash';
            $nextStatus = $isCash ? 'completed' : 'pending';

            $order = Order::query()->create([
                'order_code' => 'POS-'.now()->format('ymdHis').'-'.Str::upper(Str::random(5)),
                'channel' => 'pos',
                'created_by' => $request->user()->id,
                'status' => $nextStatus,
                'payment_status' => $isCash ? 'paid' : 'unpaid',
                'payment_method' => $paymentMethod,
                'receiver_name' => 'Khách mua tại quầy',
                'shipping_address' => 'Mua tại cửa hàng',
                'subtotal' => $subtotal,
                'shipping_fee' => 0,
                'discount_total' => $discount,
                'grand_total' => $grandTotal,
                'coupon_id' => $coupon['coupon_id'],
                'coupon_code' => $coupon['code'] ?: null,
            ]);

            foreach ($items as $item) {
                OrderItem::query()->create([
                    'order_id' => $order->id,
                    ...$item,
                ]);
            }

            if ($isCash) {
                try {
                    foreach ($items as $item) {
                        $inventoryService->deduct(
                            $item['variant_id'],
                            $item['quantity'],
                            (int) $order->id,
                            (int) $request->user()->id,
                            'POS cash sale',
                        );
                    }
                } catch (InventoryConflictException|ModelNotFoundException) {
                    throw ValidationException::withMessages([
                        'items' => ['Tồn kho vừa thay đổi, vui lòng kiểm tra lại giỏ hàng.'],
                    ]);
                }

                DB::table('payments')->insert([
                    'order_id' => $order->id,
                    'method' => 'cash',
                    'provider' => null,
                    'amount' => $grandTotal,
                    'currency' => 'VND',
                    'status' => 'succeeded',
                    'paid_at' => now(),
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            } else {
                $inventory->reserveForOrder(
                    (int) $order->id,
                    $items->map(fn (array $item) => [
                        'variant_id' => $item['variant_id'],
                        'quantity' => $item['quantity'],
                    ])->all(),
                );
            }

            if ($coupon['coupon_id'] !== null) {
                $coupons->recordUsage(
                    $coupon['coupon_id'],
                    (int) $request->user()->id,
                    (int) $order->id,
                    $discount,
                );
            }

            OrderStatusHistory::query()->create([
                'order_id' => $order->id,
                'from_status' => null,
                'to_status' => $nextStatus,
                'actor_id' => $request->user()->id,
                'note' => $isCash ? 'Đơn POS thanh toán tiền mặt.' : 'Đơn POS tạo để chờ thanh toán Stripe.',
                'created_at' => now(),
            ]);

            return $order;
        });

        if ($paymentMethod === 'cash') {
            $invoices->issue($order);
        }

        return response()->json([
            'data' => [
                'id' => $order->id,
                'order_code' => $order->order_code,
                'channel' => $order->channel,
                'status' => $order->status,
                'payment_status' => $order->payment_status,
                'payment_method' => $order->payment_method,
                'subtotal' => $order->subtotal,
                'discount_total' => $order->discount_total,
                'grand_total' => $order->grand_total,
            ],
        ], 201);
    }

    /** @param array<int, array{variant_id: int, quantity: int}> $items */
    private function subtotal(array $items): int
    {
        $requested = collect($items)->keyBy('variant_id');
        $variants = ProductVariant::query()
            ->whereIn('id', $requested->keys())
            ->where('is_active', true)
            ->whereHas('product', fn (Builder $products) => $products->where('status', 'active'))
            ->get();

        if ($variants->count() !== $requested->count()) {
            throw ValidationException::withMessages([
                'items' => ['Một hoặc nhiều biến thể không còn được bán.'],
            ]);
        }

        return (int) $variants->sum(fn (ProductVariant $variant) => (int) ($variant->sale_price ?? $variant->price) * (int) $requested->get($variant->id)['quantity']
        );
    }

    /** @return array{coupon_id: int|null, code: string, discount_amount: int} */
    private function calculateCoupon(
        CouponServiceInterface $coupons,
        ?string $code,
        int $staffId,
        int $subtotal,
    ): array {
        if (blank($code)) {
            return ['coupon_id' => null, 'code' => '', 'discount_amount' => 0];
        }

        $result = $coupons->validateAndCalculate($code, $staffId, $subtotal);

        if (! $result['valid']) {
            throw ValidationException::withMessages([
                'coupon_code' => [$result['message']],
            ]);
        }

        return [
            'coupon_id' => $result['coupon_id'],
            'code' => $result['code'],
            'discount_amount' => $result['discount_amount'],
        ];
    }
}
