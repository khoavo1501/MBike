<?php

namespace App\Modules\Order\Services;

use App\Modules\Inventory\Contracts\InventoryServiceInterface;
use App\Modules\Inventory\Exceptions\InventoryConflictException;
use App\Modules\Inventory\Services\InventoryService;
use App\Modules\Order\Models\OrderItem;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Validation\ValidationException;

class InventoryServiceAdapter implements InventoryServiceInterface
{
    public function __construct(private readonly InventoryService $inventory) {}

    /**
     * @param  array<int, array{variant_id: int, quantity: int}>  $items
     */
    public function reserveForOrder(int $orderId, array $items): void
    {
        usort($items, static fn (array $a, array $b): int => $a['variant_id'] <=> $b['variant_id']);

        try {
            foreach ($items as $item) {
                $this->inventory->reserve($item['variant_id'], $item['quantity'], $orderId);
            }
        } catch (InventoryConflictException|ModelNotFoundException) {
            throw ValidationException::withMessages([
                'cart' => ['Sản phẩm trong giỏ không đủ tồn kho.'],
            ]);
        }
    }

    public function releaseForOrder(int $orderId): void
    {
        $items = OrderItem::query()
            ->where('order_id', $orderId)
            ->orderBy('variant_id')
            ->get();

        try {
            foreach ($items as $item) {
                $this->inventory->release((int) $item->variant_id, (int) $item->quantity, $orderId);
            }
        } catch (InventoryConflictException|ModelNotFoundException) {
            abort(409, 'Không thể hoàn lại tồn kho đã giữ cho đơn này.');
        }
    }
}
