<?php

namespace App\Modules\Order\Services;

use App\Models\User;
use App\Modules\Account\Models\Address;
use App\Modules\Cart\Models\Cart;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Inventory\Contracts\InventoryServiceInterface;
use App\Modules\Notify\Events\OrderPlaced;
use App\Modules\Notify\Events\OrderStatusChanged;
use App\Modules\Order\Models\Order;
use App\Modules\Order\Models\OrderRequest;
use App\Modules\Order\Models\OrderStatusHistory;
use App\Modules\Payment\Services\PaymentService;
use App\Modules\Payment\Services\RefundService;
use App\Modules\Promo\Contracts\CouponServiceInterface;
use App\Support\Enums\OrderChannel;
use App\Support\Enums\OrderStatus;
use App\Support\Enums\PaymentStatus;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

class OrderService
{
    public function __construct(
        private readonly InventoryServiceInterface $inventory,
        private readonly CouponServiceInterface $coupons,
        private readonly OrderStateMachine $stateMachine,
        private readonly PaymentService $payments,
        private readonly RefundService $refunds,
    ) {}

    /**
     * Create an online order from the customer's current cart.
     *
     * @param  array{address_id: int, payment_method: string, coupon_code?: ?string, note?: ?string}  $data
     */
    public function place(User $user, array $data): Order
    {
        $order = DB::transaction(function () use ($user, $data): Order {
            $address = $user->addresses()->whereKey($data['address_id'])->firstOrFail();
            $cart = Cart::query()
                ->where('user_id', $user->id)
                ->lockForUpdate()
                ->first();

            if (! $cart) {
                $this->rejectEmptyCart();
            }

            $cartItems = $cart->items()
                ->orderBy('id')
                ->lockForUpdate()
                ->get();

            if ($cartItems->isEmpty()) {
                $this->rejectEmptyCart();
            }

            $variants = ProductVariant::query()
                ->with('product')
                ->whereIn('id', $cartItems->pluck('variant_id'))
                ->orderBy('id')
                ->lockForUpdate()
                ->get()
                ->keyBy('id');

            $pricedItems = [];
            $subtotal = 0;
            foreach ($cartItems as $cartItem) {
                $variant = $variants->get($cartItem->variant_id);
                if (! $variant || ! $variant->is_active || ! $variant->product || $variant->product->status !== 'active') {
                    throw ValidationException::withMessages([
                        'cart' => ['Một sản phẩm trong giỏ không còn bán. Vui lòng cập nhật giỏ hàng.'],
                    ]);
                }

                $unitPrice = (int) ($variant->sale_price ?? $variant->price);
                $quantity = (int) $cartItem->quantity;
                $lineTotal = $unitPrice * $quantity;
                $variantLabel = implode(' / ', array_filter([
                    $variant->frame_size,
                    $variant->color,
                ])) ?: 'Mặc định';

                $pricedItems[] = [
                    'variant_id' => (int) $variant->id,
                    'product_name' => $variant->product->name,
                    'variant_label' => $variantLabel,
                    'sku' => $variant->sku,
                    'unit_price' => $unitPrice,
                    'quantity' => $quantity,
                    'line_total' => $lineTotal,
                ];
                $subtotal += $lineTotal;
            }

            $coupon = null;
            $discount = 0;
            $couponCode = trim((string) ($data['coupon_code'] ?? $cart->coupon?->code ?? ''));
            if ($couponCode !== '') {
                $coupon = $this->coupons->validateAndCalculate($couponCode, (int) $user->id, $subtotal);
                if (! $coupon['valid']) {
                    throw ValidationException::withMessages([
                        'coupon_code' => [$coupon['message']],
                    ]);
                }
                $discount = (int) $coupon['discount_amount'];
            }

            // Quote and Order use the same P2 shipping policy.
            $shippingFee = 0;
            $order = Order::query()->create([
                'order_code' => $this->newOrderCode(),
                'channel' => OrderChannel::Online->value,
                'user_id' => $user->id,
                'status' => OrderStatus::Pending->value,
                'payment_status' => PaymentStatus::Unpaid->value,
                'payment_method' => $data['payment_method'],
                'receiver_name' => $address->receiver_name,
                'receiver_phone' => $address->receiver_phone,
                'shipping_address' => $this->formatAddress($address),
                'subtotal' => $subtotal,
                'shipping_fee' => $shippingFee,
                'discount_total' => $discount,
                'grand_total' => max(0, $subtotal + $shippingFee - $discount),
                'coupon_id' => $coupon['coupon_id'] ?? null,
                'coupon_code' => $coupon['code'] ?? null,
                'note' => $data['note'] ?? null,
            ]);

            $order->items()->createMany($pricedItems);
            OrderStatusHistory::query()->create([
                'order_id' => $order->id,
                'from_status' => null,
                'to_status' => OrderStatus::Pending->value,
                'actor_id' => $user->id,
                'created_at' => now(),
            ]);

            $this->inventory->reserveForOrder(
                (int) $order->id,
                array_map(static fn (array $item): array => Arr::only($item, ['variant_id', 'quantity']), $pricedItems),
            );

            if ($coupon && $coupon['coupon_id'] !== null) {
                $this->coupons->recordUsage(
                    (int) $coupon['coupon_id'],
                    (int) $user->id,
                    (int) $order->id,
                    $discount,
                );
            }

            $cart->items()->delete();
            if ($cart->coupon_id !== null) {
                $cart->forceFill(['coupon_id' => null])->save();
            }

            return $order->load('items');
        }, attempts: 3);

        OrderPlaced::dispatch(
            (int) $user->id,
            (string) $user->email,
            $this->notificationOrderData($order),
        );

        return $order;
    }

    public function listForCustomer(User $user, ?string $status, int $perPage): LengthAwarePaginator
    {
        return Order::query()
            ->where('user_id', $user->id)
            ->when($status, fn ($query) => $query->where('status', $status))
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($perPage);
    }

    public function findForCustomer(User $user, int $orderId): Order
    {
        return Order::query()
            ->where('user_id', $user->id)
            ->with(['items', 'requests.refund'])
            ->findOrFail($orderId);
    }

    public function timelineForCustomer(User $user, int $orderId)
    {
        $order = Order::query()
            ->where('user_id', $user->id)
            ->findOrFail($orderId);

        return $order->statusHistories()
            ->orderBy('created_at')
            ->orderBy('id')
            ->get(['id', 'from_status', 'to_status', 'note', 'created_at']);
    }

    /**
     * @param  array{address_id?: int, receiver_phone?: string, payment_method?: string}  $data
     */
    public function updatePendingForCustomer(User $user, int $orderId, array $data): Order
    {
        return DB::transaction(function () use ($user, $orderId, $data): Order {
            $order = $this->lockOwnedOrder($user, $orderId);
            $this->stateMachine->assertCustomerCanEdit($order);

            $updates = [];
            if (isset($data['address_id'])) {
                $address = $user->addresses()->whereKey($data['address_id'])->firstOrFail();
                $updates['receiver_name'] = $address->receiver_name;
                $updates['receiver_phone'] = $address->receiver_phone;
                $updates['shipping_address'] = $this->formatAddress($address);
            }

            if (isset($data['receiver_phone'])) {
                $updates['receiver_phone'] = $data['receiver_phone'];
            }
            if (isset($data['payment_method'])) {
                $updates['payment_method'] = $data['payment_method'];
            }

            $order->fill($updates)->save();

            return $order->load('items');
        }, attempts: 3);
    }

    public function cancelForCustomer(User $user, int $orderId, ?string $reason = null): Order
    {
        $fromStatus = null;
        $refundId = null;
        $order = DB::transaction(function () use ($user, $orderId, $reason, &$fromStatus, &$refundId): Order {
            $order = $this->lockOwnedOrder($user, $orderId);
            $this->stateMachine->assertCanTransition($order, OrderStatus::Cancelled);

            if ($order->payment_method === 'stripe' && $order->payment_status !== PaymentStatus::Paid->value) {
                $this->payments->expireForOrder((int) $order->id);
            }

            $fromStatus = $order->status;
            $order->forceFill([
                'status' => OrderStatus::Cancelled->value,
                'cancel_reason' => $reason,
            ])->save();

            OrderStatusHistory::query()->create([
                'order_id' => $order->id,
                'from_status' => $fromStatus,
                'to_status' => OrderStatus::Cancelled->value,
                'actor_id' => $user->id,
                'note' => $reason,
                'created_at' => now(),
            ]);

            $this->inventory->releaseForOrder((int) $order->id);
            if ($order->coupon_code !== null) {
                $this->coupons->releaseUsage((int) $order->id);
            }

            if ($order->payment_method === 'stripe' && $order->payment_status === PaymentStatus::Paid->value) {
                $refundId = $this->refunds->createPendingForOrder(
                    (int) $order->id,
                    (int) $user->id,
                    (int) $user->id,
                    null,
                    $reason ?? 'Customer cancelled paid order',
                );
            }

            return $order->load('items');
        }, attempts: 3);

        if ($refundId !== null) {
            $this->refunds->process($refundId);
        }

        OrderStatusChanged::dispatch(
            (int) $user->id,
            (string) $user->email,
            $this->notificationOrderData($order),
            (string) $fromStatus,
            (string) $order->status,
        );

        return $order;
    }

    public function requestForCustomer(
        User $user,
        int $orderId,
        string $type,
        string $reason,
    ): OrderRequest {
        return DB::transaction(function () use ($user, $orderId, $type, $reason): OrderRequest {
            $order = $this->lockOwnedOrder($user, $orderId);
            $this->assertRequestAllowed($order, $type);

            if ($order->requests()->where('status', 'pending')->exists()) {
                throw new ConflictHttpException('Đơn hàng đã có một yêu cầu đang chờ xử lý.');
            }

            return $order->requests()->create([
                'requested_by' => $user->id,
                'type' => $type,
                'reason' => trim($reason),
                'status' => 'pending',
            ]);
        }, attempts: 3);
    }

    private function assertRequestAllowed(Order $order, string $type): void
    {
        $allowed = match ($type) {
            'cancel' => in_array($order->status, ['confirmed', 'packing', 'shipping'], true),
            'return' => in_array($order->status, ['delivered', 'completed'], true),
            'refund' => in_array($order->status, ['delivered', 'completed', 'cancelled'], true)
                && $order->payment_status === PaymentStatus::Paid->value,
            default => false,
        };

        if (! $allowed) {
            throw new ConflictHttpException('Trạng thái đơn hàng không phù hợp với loại yêu cầu.');
        }
    }

    /** @return array<string, mixed> */
    private function notificationOrderData(Order $order): array
    {
        return [
            'id' => (int) $order->id,
            'code' => $order->order_code,
            'customer_name' => $order->receiver_name,
            'payment_method' => $order->payment_method,
            'total' => (int) $order->grand_total,
            'items' => $order->items->map(static fn ($item): array => [
                'name' => $item->product_name,
                'quantity' => (int) $item->quantity,
                'subtotal' => (int) $item->line_total,
            ])->all(),
        ];
    }

    private function lockOwnedOrder(User $user, int $orderId): Order
    {
        return Order::query()
            ->where('user_id', $user->id)
            ->lockForUpdate()
            ->findOrFail($orderId);
    }

    private function rejectEmptyCart(): never
    {
        throw ValidationException::withMessages([
            'cart' => ['Giỏ hàng đang trống.'],
        ]);
    }

    private function formatAddress(Address $address): string
    {
        return collect([
            $address->street,
            $address->ward,
            $address->district,
            $address->province,
        ])->filter(fn (?string $part): bool => filled($part))
            ->implode(', ');
    }

    private function newOrderCode(): string
    {
        return 'MB-'.now()->format('ymdHis').'-'.Str::upper(Str::random(6));
    }
}
