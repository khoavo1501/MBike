<?php

namespace App\Modules\Inventory\Services;

use App\Modules\Inventory\Exceptions\InventoryConflictException;
use App\Modules\Inventory\Models\Inventory;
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

    /** @param list<array{variant_id: int, delta: int}> $items */
    public function createAdjustment(array $items, string $reason, ?int $actorId): InventoryDocument
    {
        $items = array_values($items);
        $variantIds = array_column($items, 'variant_id');

        if ($items === [] || count(array_unique($variantIds)) !== count($variantIds)) {
            throw new InvalidArgumentException('An adjustment requires unique variant rows.');
        }

        foreach ($items as $item) {
            if ((int) ($item['delta'] ?? 0) === 0) {
                throw new InvalidArgumentException('Adjustment deltas must be non-zero.');
            }
        }

        usort($items, fn (array $left, array $right): int => $left['variant_id'] <=> $right['variant_id']);

        return DB::transaction(function () use ($items, $reason, $actorId): InventoryDocument {
            $document = InventoryDocument::query()->create([
                'code' => 'ADJ-'.Str::ulid(),
                'type' => InventoryDocument::TYPE_ADJUSTMENT,
                'status' => InventoryDocument::STATUS_PENDING_APPROVAL,
                'reason' => $reason,
                'created_by' => $actorId,
            ]);

            foreach ($items as $item) {
                $inventory = Inventory::query()
                    ->where('variant_id', (int) $item['variant_id'])
                    ->firstOrFail();

                $document->items()->create([
                    'inventory_id' => $inventory->id,
                    'delta' => (int) $item['delta'],
                ]);
            }

            return $document->load(['items.inventory.variant']);
        });
    }

    public function reviewAdjustment(
        int $documentId,
        string $decision,
        ?int $reviewerId,
        ?string $reviewNote = null,
    ): InventoryDocument {
        if (! in_array($decision, ['approve', 'reject'], true)) {
            throw new InvalidArgumentException('Adjustment decision must be approve or reject.');
        }

        return DB::transaction(function () use ($documentId, $decision, $reviewerId, $reviewNote): InventoryDocument {
            $document = InventoryDocument::query()->lockForUpdate()->findOrFail($documentId);

            if ($document->type !== InventoryDocument::TYPE_ADJUSTMENT
                || $document->status !== InventoryDocument::STATUS_PENDING_APPROVAL) {
                throw new InventoryConflictException('This adjustment is not waiting for approval.');
            }

            if ($decision === 'approve') {
                $items = $document->items()->with('inventory')->orderBy('inventory_id')->get();

                foreach ($items as $item) {
                    $this->inventoryService->adjust(
                        $item->inventory->variant_id,
                        $item->delta,
                        $reviewerId,
                        $document->reason,
                        $document->id,
                    );
                }
            }

            $document->forceFill([
                'status' => $decision === 'approve'
                    ? InventoryDocument::STATUS_APPROVED
                    : InventoryDocument::STATUS_REJECTED,
                'reviewed_by' => $reviewerId,
                'reviewed_at' => now(),
                'review_note' => $reviewNote,
            ])->save();

            return $document->load(['items.inventory.variant']);
        });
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
