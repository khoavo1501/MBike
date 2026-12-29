<?php

namespace App\Modules\Inventory\Services;

use App\Modules\Inventory\Exceptions\InventoryConflictException;
use App\Modules\Inventory\Models\Inventory;
use App\Modules\Inventory\Models\InventoryMovement;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class InventoryService
{
    /**
     * Reserve available stock for an order without changing physical on-hand stock.
     */
    public function reserve(
        int $variantId,
        int $quantity,
        int $orderId,
        ?int $actorId = null,
        ?string $reason = null,
    ): Inventory {
        $this->assertPositiveQuantity($quantity);

        return DB::transaction(function () use ($variantId, $quantity, $orderId, $actorId, $reason): Inventory {
            $inventory = $this->lockInventory($variantId);
            $available = $inventory->on_hand - $inventory->reserved;

            if ($available < $quantity) {
                throw new InventoryConflictException('Insufficient available stock for this reservation.');
            }

            $before = $this->snapshot($inventory);
            $inventory->reserved += $quantity;
            $inventory->save();

            $this->recordMovement($inventory, 'reserve', $quantity, $before, $orderId, $actorId, $reason);

            return $inventory->refresh();
        });
    }

    /**
     * Deduct stock. When an order is supplied, consume its reservation first,
     * then consume any remaining quantity from unreserved stock (for POS orders).
     */
    public function deduct(
        int $variantId,
        int $quantity,
        ?int $orderId = null,
        ?int $actorId = null,
        ?string $reason = null,
    ): Inventory {
        $this->assertPositiveQuantity($quantity);

        return DB::transaction(function () use ($variantId, $quantity, $orderId, $actorId, $reason): Inventory {
            $inventory = $this->lockInventory($variantId);
            $reservedForOrder = $orderId === null
                ? 0
                : $this->outstandingForOrder($inventory, $orderId, ['reserve'], ['release', 'deduct']);
            $consumeReserved = min($quantity, $reservedForOrder);
            $consumeAvailable = $quantity - $consumeReserved;
            $available = $inventory->on_hand - $inventory->reserved;

            if ($available < $consumeAvailable) {
                throw new InventoryConflictException('Insufficient available stock to complete this deduction.');
            }

            $before = $this->snapshot($inventory);
            $inventory->on_hand -= $quantity;
            $inventory->reserved -= $consumeReserved;
            $inventory->save();

            $this->recordMovement($inventory, 'deduct', $quantity, $before, $orderId, $actorId, $reason);

            return $inventory->refresh();
        });
    }

    /** Release stock reserved for a specific order. */
    public function release(
        int $variantId,
        int $quantity,
        int $orderId,
        ?int $actorId = null,
        ?string $reason = null,
    ): Inventory {
        $this->assertPositiveQuantity($quantity);

        return DB::transaction(function () use ($variantId, $quantity, $orderId, $actorId, $reason): Inventory {
            $inventory = $this->lockInventory($variantId);
            $outstanding = $this->outstandingForOrder($inventory, $orderId, ['reserve'], ['release', 'deduct']);

            if ($outstanding < $quantity) {
                throw new InventoryConflictException('The order does not have enough reserved stock to release.');
            }

            $before = $this->snapshot($inventory);
            $inventory->reserved -= $quantity;
            $inventory->save();

            $this->recordMovement($inventory, 'release', $quantity, $before, $orderId, $actorId, $reason);

            return $inventory->refresh();
        });
    }

    /** Restore physical stock after a return or refund for a specific order. */
    public function restore(
        int $variantId,
        int $quantity,
        int $orderId,
        ?int $actorId = null,
        ?string $reason = null,
    ): Inventory {
        $this->assertPositiveQuantity($quantity);

        return DB::transaction(function () use ($variantId, $quantity, $orderId, $actorId, $reason): Inventory {
            $inventory = $this->lockInventory($variantId);
            $deductedForOrder = $this->outstandingForOrder($inventory, $orderId, ['deduct'], ['restore']);

            if ($deductedForOrder < $quantity) {
                throw new InventoryConflictException('The order does not have enough deducted stock to restore.');
            }

            $before = $this->snapshot($inventory);
            $inventory->on_hand += $quantity;
            $inventory->save();

            $this->recordMovement($inventory, 'restore', $quantity, $before, $orderId, $actorId, $reason);

            return $inventory->refresh();
        });
    }

    /** Adjust physical stock while preserving quantities reserved by orders. */
    public function adjust(
        int $variantId,
        int $delta,
        ?int $actorId = null,
        ?string $reason = null,
        ?int $documentId = null,
    ): Inventory {
        if ($delta === 0) {
            throw new InvalidArgumentException('Inventory adjustment must be non-zero.');
        }

        return DB::transaction(function () use ($variantId, $delta, $actorId, $reason, $documentId): Inventory {
            $inventory = $this->lockInventory($variantId);
            $nextOnHand = $inventory->on_hand + $delta;

            if ($nextOnHand < $inventory->reserved) {
                throw new InventoryConflictException('Adjustment cannot reduce stock below the reserved quantity.');
            }

            $before = $this->snapshot($inventory);
            $inventory->on_hand = $nextOnHand;
            $inventory->save();

            $this->recordMovement($inventory, 'adjustment', abs($delta), $before, null, $actorId, $reason, $documentId);

            return $inventory->refresh();
        });
    }

    /** Receive physical stock and attach the ledger movement to its warehouse document. */
    public function receiveStock(
        int $variantId,
        int $quantity,
        int $documentId,
        ?int $actorId = null,
        ?string $reason = null,
    ): Inventory {
        $this->assertPositiveQuantity($quantity);

        return DB::transaction(function () use ($variantId, $quantity, $documentId, $actorId, $reason): Inventory {
            $inventory = $this->lockInventory($variantId);
            $before = $this->snapshot($inventory);
            $inventory->on_hand += $quantity;
            $inventory->save();

            $this->recordMovement($inventory, 'receipt', $quantity, $before, null, $actorId, $reason, $documentId);

            return $inventory->refresh();
        });
    }

    /** Issue only unreserved stock and attach the ledger movement to its warehouse document. */
    public function issueStock(
        int $variantId,
        int $quantity,
        int $documentId,
        ?int $actorId = null,
        ?string $reason = null,
    ): Inventory {
        $this->assertPositiveQuantity($quantity);

        return DB::transaction(function () use ($variantId, $quantity, $documentId, $actorId, $reason): Inventory {
            $inventory = $this->lockInventory($variantId);
            $available = $inventory->on_hand - $inventory->reserved;

            if ($available < $quantity) {
                throw new InventoryConflictException('Insufficient available stock for this issue.');
            }

            $before = $this->snapshot($inventory);
            $inventory->on_hand -= $quantity;
            $inventory->save();

            $this->recordMovement($inventory, 'issue', $quantity, $before, null, $actorId, $reason, $documentId);

            return $inventory->refresh();
        });
    }

    private function lockInventory(int $variantId): Inventory
    {
        return Inventory::query()
            ->where('variant_id', $variantId)
            ->lockForUpdate()
            ->firstOrFail();
    }

    /** @param list<string> $positiveTypes @param list<string> $negativeTypes */
    private function outstandingForOrder(
        Inventory $inventory,
        int $orderId,
        array $positiveTypes,
        array $negativeTypes,
    ): int {
        $movements = InventoryMovement::query()
            ->where('inventory_id', $inventory->id)
            ->where('order_id', $orderId)
            ->whereIn('type', [...$positiveTypes, ...$negativeTypes])
            ->get(['type', 'quantity', 'on_hand_before', 'on_hand_after', 'reserved_before', 'reserved_after']);

        return $movements->sum(function (InventoryMovement $movement) use ($positiveTypes): int {
            if ($movement->type === 'deduct') {
                $amount = in_array('deduct', $positiveTypes, true)
                    ? $movement->on_hand_before - $movement->on_hand_after
                    : $movement->reserved_before - $movement->reserved_after;
            } else {
                $amount = $movement->quantity;
            }

            return in_array($movement->type, $positiveTypes, true) ? $amount : -$amount;
        });
    }

    /** @return array{on_hand: int, reserved: int} */
    private function snapshot(Inventory $inventory): array
    {
        return [
            'on_hand' => $inventory->on_hand,
            'reserved' => $inventory->reserved,
        ];
    }

    /** @param array{on_hand: int, reserved: int} $before */
    private function recordMovement(
        Inventory $inventory,
        string $type,
        int $quantity,
        array $before,
        ?int $orderId,
        ?int $actorId,
        ?string $reason,
        ?int $documentId = null,
    ): void {
        $inventory->movements()->create([
            'inventory_document_id' => $documentId,
            'order_id' => $orderId,
            'actor_id' => $actorId,
            'type' => $type,
            'quantity' => $quantity,
            'on_hand_before' => $before['on_hand'],
            'on_hand_after' => $inventory->on_hand,
            'reserved_before' => $before['reserved'],
            'reserved_after' => $inventory->reserved,
            'reason' => $reason,
        ]);
    }

    private function assertPositiveQuantity(int $quantity): void
    {
        if ($quantity < 1) {
            throw new InvalidArgumentException('Inventory quantity must be greater than zero.');
        }
    }
}
