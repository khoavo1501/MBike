<?php

namespace App\Modules\Inventory\Services;

use App\Modules\Inventory\Models\InventoryDocument;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use InvalidArgumentException;

class InventoryDocumentService
{
    public function __construct(private readonly InventoryService $inventoryService) {}

    /** @param list<array{variant_id: int, quantity: int}> $items */
    public function createReceipt(array $items, string $reason, ?int $actorId): InventoryDocument
    {
        return $this->createStockDocument(InventoryDocument::TYPE_RECEIPT, 'IN', $items, $reason, $actorId);
    }

    /** @param list<array{variant_id: int, quantity: int}> $items */
    public function createIssue(array $items, string $reason, ?int $actorId): InventoryDocument
    {
        return $this->createStockDocument(InventoryDocument::TYPE_ISSUE, 'OUT', $items, $reason, $actorId);
    }

    /** @param list<array{variant_id: int, quantity: int}> $items */
    private function createStockDocument(
        string $type,
        string $codePrefix,
        array $items,
        string $reason,
        ?int $actorId,
    ): InventoryDocument {
        $items = array_values($items);
        $variantIds = array_column($items, 'variant_id');

        if ($items === [] || count(array_unique($variantIds)) !== count($variantIds)) {
            throw new InvalidArgumentException('A warehouse document requires unique variant rows.');
        }

        usort($items, fn (array $left, array $right): int => $left['variant_id'] <=> $right['variant_id']);

        return DB::transaction(function () use ($type, $codePrefix, $items, $reason, $actorId): InventoryDocument {
            $document = InventoryDocument::query()->create([
                'code' => $codePrefix.'-'.Str::ulid(),
                'type' => $type,
                'status' => InventoryDocument::STATUS_COMPLETED,
                'reason' => $reason,
                'created_by' => $actorId,
            ]);

            foreach ($items as $item) {
                $variantId = (int) $item['variant_id'];
                $quantity = (int) $item['quantity'];
                $inventory = $type === InventoryDocument::TYPE_RECEIPT
                    ? $this->inventoryService->receiveStock($variantId, $quantity, $document->id, $actorId, $reason)
                    : $this->inventoryService->issueStock($variantId, $quantity, $document->id, $actorId, $reason);

                $document->items()->create([
                    'inventory_id' => $inventory->id,
                    'quantity' => $quantity,
                ]);
            }

            return $document->load(['items.inventory.variant']);
        });
    }
}
