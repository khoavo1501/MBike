<?php

namespace App\Modules\Inventory\Contracts;

interface InventoryServiceInterface
{
    /**
     * Reserve stock for the supplied order items inside the caller's transaction.
     *
     * @param  array<int, array{variant_id: int, quantity: int}>  $items
     */
    public function reserveForOrder(int $orderId, array $items): void;

    /**
     * Release a previous reservation for an order inside the caller's transaction.
     */
    public function releaseForOrder(int $orderId): void;
}
