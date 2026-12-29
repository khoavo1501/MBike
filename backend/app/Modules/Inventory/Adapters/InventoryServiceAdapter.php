<?php

namespace App\Modules\Inventory\Adapters;

use App\Modules\Inventory\Contracts\InventoryServiceInterface;
use App\Modules\Inventory\Exceptions\InventoryConflictException;
use App\Modules\Inventory\Services\InventoryService;
use App\Modules\Order\Models\OrderItem;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Validation\ValidationException;

class InventoryServiceAdapter implements InventoryServiceInterface
{
    public function __construct(
        private readonly InventoryService $inventoryService,
    ) {}

    public function reserveForOrder(int $orderId, array $items): void
    {
        usort($items, static fn (array $left, array $right): int => $left['variant_id'] <=> $right['variant_id']);

        try {
            foreach ($items as $item) {
                $this->inventoryService->reserve(
                    $item['variant_id'],
                    $item['quantity'],
                    $orderId,
                    reason: 'Order placed',
                );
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
            ->orderBy('id')
            ->get();

        try {
            foreach ($items as $item) {
                $this->inventoryService->release(
                    (int) $item->variant_id,
                    (int) $item->quantity,
                    $orderId,
                    reason: 'Order reservation released',
                );
            }
        } catch (InventoryConflictException|ModelNotFoundException) {
            abort(409, 'Không thể hoàn lại tồn kho đã giữ cho đơn này.');
        }
    }

    public function restoreForOrder(int $orderId, ?int $actorId = null, ?string $reason = null): void
    {
        $items = OrderItem::query()
            ->where('order_id', $orderId)
            ->orderBy('variant_id')
            ->orderBy('id')
            ->get();

        try {
            foreach ($items as $item) {
                $this->inventoryService->restore(
                    (int) $item->variant_id,
                    (int) $item->quantity,
                    $orderId,
                    $actorId,
                    $reason ?? 'Order cancellation or return approved',
                );
            }
        } catch (InventoryConflictException|ModelNotFoundException) {
            abort(409, 'KhÃ´ng thá»ƒ hoÃ n láº¡i tá»“n kho cho Ä‘Æ¡n hÃ ng nÃ y.');
        }
    }
}
