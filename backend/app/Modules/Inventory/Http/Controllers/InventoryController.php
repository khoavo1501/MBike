<?php

namespace App\Modules\Inventory\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Inventory\Exceptions\InventoryConflictException;
use App\Modules\Inventory\Http\Resources\InventoryDocumentResource;
use App\Modules\Inventory\Http\Resources\InventoryMovementResource;
use App\Modules\Inventory\Http\Resources\InventoryResource;
use App\Modules\Inventory\Models\Inventory;
use App\Modules\Inventory\Models\InventoryDocument;
use App\Modules\Inventory\Models\InventoryMovement;
use App\Modules\Inventory\Services\InventoryDocumentService;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use InvalidArgumentException;

class InventoryController extends Controller
{
    public function index(Request $request)
    {
        $filters = $request->validate([
            'q' => ['sometimes', 'string', 'max:150'],
            'brand_id' => ['sometimes', 'integer', 'min:1'],
            'category_id' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);

        $query = Inventory::query()->with([
            'variant.product.brand',
            'variant.product.category',
        ]);
        $this->applyFilters($query, $filters);

        return InventoryResource::collection(
            $query->orderBy('id')->paginate($filters['per_page'] ?? 20)->withQueryString()
        );
    }

    public function lowStock(Request $request)
    {
        $filters = $request->validate([
            'q' => ['sometimes', 'string', 'max:150'],
            'brand_id' => ['sometimes', 'integer', 'min:1'],
            'category_id' => ['sometimes', 'integer', 'min:1'],
            'threshold' => ['sometimes', 'integer', 'min:0'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);

        $threshold = $filters['threshold'] ?? 5;
        $query = Inventory::query()
            ->with(['variant.product.brand', 'variant.product.category'])
            ->whereRaw('(on_hand - reserved) <= ?', [$threshold]);
        $this->applyFilters($query, $filters);

        return InventoryResource::collection(
            $query->orderByRaw('(on_hand - reserved) asc')->orderBy('id')
                ->paginate($filters['per_page'] ?? 20)->withQueryString()
        );
    }

    public function receive(Request $request, InventoryDocumentService $documents)
    {
        $data = $request->validate([
            'reason' => ['required', 'string', 'min:1', 'max:1000'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.variant_id' => ['required', 'integer', 'min:1', 'distinct', 'exists:product_variants,id'],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
        ]);

        try {
            $document = $documents->createReceipt($data['items'], trim($data['reason']), $request->user()?->id);
        } catch (InventoryConflictException|ModelNotFoundException|InvalidArgumentException $exception) {
            return $this->documentError($exception);
        }

        return InventoryDocumentResource::make($document)->response()->setStatusCode(201);
    }

    public function issue(Request $request, InventoryDocumentService $documents)
    {
        $data = $request->validate([
            'reason' => ['required', 'string', 'min:1', 'max:1000'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.variant_id' => ['required', 'integer', 'min:1', 'distinct', 'exists:product_variants,id'],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
        ]);

        try {
            $document = $documents->createIssue($data['items'], trim($data['reason']), $request->user()?->id);
        } catch (InventoryConflictException|ModelNotFoundException|InvalidArgumentException $exception) {
            return $this->documentError($exception);
        }

        return InventoryDocumentResource::make($document)->response()->setStatusCode(201);
    }

    public function movements(Request $request, int $variantId)
    {
        ProductVariant::withTrashed()->findOrFail($variantId);

        $filters = $request->validate([
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);

        $movements = InventoryMovement::query()
            ->whereHas('inventory', fn ($inventory) => $inventory->where('variant_id', $variantId))
            ->with(['inventory.variant', 'document.items.inventory.variant'])
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($filters['per_page'] ?? 20)
            ->withQueryString();

        return InventoryMovementResource::collection($movements);
    }

    public function documents(Request $request)
    {
        $filters = $request->validate([
            'type' => ['sometimes', 'string', 'in:receipt,issue,adjustment'],
            'status' => ['sometimes', 'string', 'in:completed,pending_approval,approved,rejected'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);

        $documents = InventoryDocument::query()
            ->with(['items.inventory.variant'])
            ->when($filters['type'] ?? null, fn ($query, $type) => $query->where('type', $type))
            ->when($filters['status'] ?? null, fn ($query, $status) => $query->where('status', $status))
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($filters['per_page'] ?? 20)
            ->withQueryString();

        return InventoryDocumentResource::collection($documents);
    }

    public function showDocument(int $documentId)
    {
        $document = InventoryDocument::query()
            ->with(['items.inventory.variant'])
            ->findOrFail($documentId);

        return InventoryDocumentResource::make($document);
    }

    public function requestAdjustment(Request $request, InventoryDocumentService $documents)
    {
        $data = $request->validate([
            'reason' => ['required', 'string', 'min:1', 'max:1000'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.variant_id' => ['required', 'integer', 'min:1', 'distinct', 'exists:product_variants,id'],
            'items.*.delta' => ['required', 'integer', 'min:-2147483648', 'max:2147483647', 'not_in:0'],
        ]);

        try {
            $document = $documents->createAdjustment($data['items'], trim($data['reason']), $request->user()?->id);
        } catch (InventoryConflictException|ModelNotFoundException|InvalidArgumentException $exception) {
            return $this->documentError($exception);
        }

        return InventoryDocumentResource::make($document)->response()->setStatusCode(201);
    }

    public function reviewAdjustment(Request $request, int $documentId, InventoryDocumentService $documents)
    {
        $data = $request->validate([
            'decision' => ['required', 'string', 'in:approve,reject'],
            'review_note' => ['sometimes', 'nullable', 'string', 'max:1000'],
        ]);

        try {
            $document = $documents->reviewAdjustment(
                $documentId,
                $data['decision'],
                $request->user()?->id,
                $data['review_note'] ?? null,
            );
        } catch (InventoryConflictException|ModelNotFoundException|InvalidArgumentException $exception) {
            return $this->documentError($exception);
        }

        return InventoryDocumentResource::make($document);
    }

    private function applyFilters($query, array $filters): void
    {
        $query
            ->when($filters['brand_id'] ?? null, fn ($inventory, $id) => $inventory->whereHas(
                'variant.product', fn ($product) => $product->where('brand_id', $id)
            ))
            ->when($filters['category_id'] ?? null, fn ($inventory, $id) => $inventory->whereHas(
                'variant.product', fn ($product) => $product->where('category_id', $id)
            ))
            ->when($filters['q'] ?? null, function ($inventory, $term): void {
                $term = trim($term);
                $inventory->whereHas('variant', function ($variant) use ($term): void {
                    $variant->whereLike('sku', "%{$term}%")
                        ->orWhereHas('product', fn ($product) => $product->whereLike('name', "%{$term}%"));
                });
            });
    }

    private function documentError(
        InventoryConflictException|ModelNotFoundException|InvalidArgumentException $exception,
    ): JsonResponse {
        $status = match (true) {
            $exception instanceof InventoryConflictException => 409,
            $exception instanceof ModelNotFoundException => 404,
            default => 422,
        };
        $message = $exception instanceof ModelNotFoundException
            ? ($exception->getModel() === InventoryDocument::class
                ? 'Không tìm thấy phiếu kho.'
                : 'Không tìm thấy dòng tồn kho cho biến thể đã chọn.')
            : $exception->getMessage();

        return response()->json(['message' => $message], $status);
    }
}
