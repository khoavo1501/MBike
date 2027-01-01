<?php

namespace App\Modules\Order\Services;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Inventory\Services\InventoryService;
use App\Modules\Order\Models\Order;
use App\Modules\Order\Models\OrderStatusHistory;
use App\Support\Enums\OrderChannel;
use App\Support\Enums\OrderStatus;
use App\Support\Enums\PaymentStatus;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class PosOrderService
{
    public function __construct(private readonly InventoryService $inventory) {}

    /** @param array{customer_id?: ?int, receiver_name?: ?string, receiver_phone?: ?string, note?: ?string, items: list<array{variant_id: int, quantity: int}>} $data */
    public function sellCash(User $staff, array $data): Order
    {
        $customer = null;
        if (! empty($data['customer_id'])) {
            $customer = User::query()->find($data['customer_id']);
            if ($customer === null || ! $customer->hasRole(RoleName::Customer->value)) {
                throw ValidationException::withMessages([
                    'customer_id' => ['Tài khoản được chọn không phải khách hàng.'],
                ]);
            }
        }

        $items = array_values($data['items']);
        usort($items, static fn (array $left, array $right): int => $left['variant_id'] <=> $right['variant_id']);

        return DB::transaction(function () use ($staff, $customer, $data, $items): Order {
                $variants = ProductVariant::query()
                    ->with('product')
                    ->whereIn('id', array_column($items, 'variant_id'))
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->get()
                    ->keyBy('id');

                $pricedItems = [];
                $subtotal = 0;
                foreach ($items as $item) {
                    $variant = $variants->get($item['variant_id']);
                    if ($variant === null || ! $variant->is_active || $variant->product?->status !== 'active') {
                        throw ValidationException::withMessages([
                            'items' => ['Một biến thể trong giỏ không còn được bán. Vui lòng tải lại sản phẩm.'],
                        ]);
                    }

                    $unitPrice = (int) ($variant->sale_price ?? $variant->price);
                    $quantity = (int) $item['quantity'];
                    $lineTotal = $unitPrice * $quantity;
                    $pricedItems[] = [
                        'variant_id' => (int) $variant->id,
                        'product_name' => $variant->product->name,
                        'variant_label' => implode(' / ', array_filter([$variant->frame_size, $variant->color])) ?: 'Mặc định',
                        'sku' => $variant->sku,
                        'unit_price' => $unitPrice,
                        'quantity' => $quantity,
                        'line_total' => $lineTotal,
                    ];
                    $subtotal += $lineTotal;
                }

                $order = Order::query()->create([
                    'order_code' => 'POS-'.now()->format('ymdHis').'-'.Str::upper(Str::random(6)),
                    'channel' => OrderChannel::Pos->value,
                    'user_id' => $customer?->id,
                    'created_by' => $staff->id,
                    'status' => OrderStatus::Completed->value,
                    'payment_status' => PaymentStatus::Paid->value,
                    'payment_method' => 'cash',
                    'receiver_name' => $data['receiver_name'] ?? $customer?->full_name ?? 'Khách lẻ',
                    'receiver_phone' => $data['receiver_phone'] ?? $customer?->phone,
                    'subtotal' => $subtotal,
                    'shipping_fee' => 0,
                    'discount_total' => 0,
                    'grand_total' => $subtotal,
                    'note' => $data['note'] ?? null,
                ]);

                $order->items()->createMany($pricedItems);
                foreach ($pricedItems as $item) {
                    $this->inventory->deduct(
                        $item['variant_id'],
                        $item['quantity'],
                        (int) $order->id,
                        (int) $staff->id,
                        'POS cash sale',
                    );
                }

                DB::table('payments')->insert([
                    'order_id' => $order->id,
                    'method' => 'cash',
                    'amount' => $subtotal,
                    'currency' => 'VND',
                    'status' => 'succeeded',
                    'paid_at' => now(),
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);

                OrderStatusHistory::query()->create([
                    'order_id' => $order->id,
                    'from_status' => null,
                    'to_status' => OrderStatus::Completed->value,
                    'actor_id' => $staff->id,
                    'note' => 'POS cash sale completed.',
                    'created_at' => now(),
                ]);

                return $order->load(['user', 'items']);
        }, attempts: 3);
    }
}
