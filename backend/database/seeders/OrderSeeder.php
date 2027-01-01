<?php

namespace Database\Seeders;

use App\Models\User;
use App\Modules\Inventory\Models\Inventory;
use App\Modules\Inventory\Services\InventoryService;
use App\Modules\Order\Models\Order;
use App\Modules\Order\Models\OrderStatusHistory;
use App\Support\Enums\OrderChannel;
use App\Support\Enums\OrderStatus;
use App\Support\Enums\PaymentStatus;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class OrderSeeder extends Seeder
{
    private const ORDER_CODE = 'MB-SEEDED-ORDER-001';

    public function run(): void
    {
        if (Order::query()->where('order_code', self::ORDER_CODE)->exists()) {
            return;
        }

        $customer = User::query()->where('email', 'customer@mbike.local')->first();
        if ($customer === null) {
            $this->command?->warn('Order seed skipped: customer@mbike.local was not found.');

            return;
        }

        $inventory = Inventory::query()
            ->with('variant.product')
            ->whereRaw('on_hand > reserved')
            ->whereHas('variant', fn ($query) => $query->where('is_active', true))
            ->get()
            ->sortByDesc(fn (Inventory $row): int => (int) ($row->variant->sale_price ?? $row->variant->price))
            ->first();

        if ($inventory === null || $inventory->variant === null) {
            $this->command?->warn('Order seed skipped: no active variant has available inventory.');

            return;
        }

        $variant = $inventory->variant;
        $product = $variant->product;
        $quantity = 1;
        $unitPrice = (int) ($variant->sale_price ?? $variant->price);
        $now = now();

        DB::transaction(function () use ($customer, $variant, $product, $quantity, $unitPrice, $now): void {
            $order = Order::query()->create([
                'order_code' => self::ORDER_CODE,
                'channel' => OrderChannel::Online->value,
                'user_id' => $customer->id,
                'status' => OrderStatus::Pending->value,
                'payment_status' => PaymentStatus::Unpaid->value,
                'payment_method' => 'cod',
                'receiver_name' => $customer->full_name,
                'receiver_phone' => $customer->phone,
                'shipping_address' => 'Địa chỉ mẫu, TP. Hồ Chí Minh',
                'subtotal' => $unitPrice * $quantity,
                'shipping_fee' => 0,
                'discount_total' => 0,
                'grand_total' => $unitPrice * $quantity,
                'note' => 'Đơn được tạo từ dữ liệu seed để kiểm tra portal vận hành.',
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            $variantLabel = implode(' / ', array_filter([$variant->frame_size, $variant->color])) ?: 'Mặc định';
            $order->items()->create([
                'variant_id' => $variant->id,
                'product_name' => $product->name,
                'variant_label' => $variantLabel,
                'sku' => $variant->sku,
                'unit_price' => $unitPrice,
                'quantity' => $quantity,
                'line_total' => $unitPrice * $quantity,
            ]);

            OrderStatusHistory::query()->create([
                'order_id' => $order->id,
                'from_status' => null,
                'to_status' => OrderStatus::Pending->value,
                'actor_id' => $customer->id,
                'created_at' => $now,
            ]);

            app(InventoryService::class)->reserve(
                (int) $variant->id,
                $quantity,
                (int) $order->id,
                (int) $customer->id,
                'Seeded portal verification order',
            );
        });

        $this->command?->info('Orders: seeded one pending order for Manager and Staff portal verification.');
    }
}
