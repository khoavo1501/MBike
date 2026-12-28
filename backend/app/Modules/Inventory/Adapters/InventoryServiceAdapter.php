<?php

namespace App\Modules\Inventory\Adapters;

use App\Modules\Inventory\Contracts\InventoryServiceInterface;
use App\Modules\Inventory\Services\InventoryService;
use App\Modules\Order\Models\Order;

class InventoryServiceAdapter implements InventoryServiceInterface
{
    public function __construct(
        private readonly InventoryService $inventoryService,
    ) {}

    public function reserveForOrder(int $orderId, array $items): void
    {
        usort($items, fn (array $left, array $right): int => $left['variant_id'] <=> $right['variant_id']);

        foreach ($items as $item) {
            $this->inventoryService->reserve(
                $item['variant_id'],
                $item['quantity'],
                $orderId,
                reason: 'Order placed',
            );
        }
    }

    public function releaseForOrder(int $orderId): void
    {
        $order = Order::query()->with([
            'items' => fn ($items) => $items->orderBy('variant_id')->orderBy('id'),
        ])->findOrFail($orderId);

        foreach ($order->items as $item) {
            $this->inventoryService->release(
                $item->variant_id,
                $item->quantity,
                $orderId,
                reason: 'Order reservation released',
            );
        }
    }
}
