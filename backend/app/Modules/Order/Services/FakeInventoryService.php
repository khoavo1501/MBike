<?php

namespace App\Modules\Order\Services;

use App\Modules\Inventory\Contracts\InventoryServiceInterface;

/**
 * Local/test integration seam until the Inventory module is available on this branch.
 * It deliberately does not claim to check or reserve physical stock.
 */
class FakeInventoryService implements InventoryServiceInterface
{
    public function reserveForOrder(int $orderId, array $items): void
    {
        // The real InventoryService will own stock validation and reservation.
    }

    public function releaseForOrder(int $orderId): void
    {
        // The real InventoryService will own reservation release.
    }
}
