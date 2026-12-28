<?php

namespace App\Modules\Chat\Services;

use App\Modules\Catalog\Models\Product;
use App\Modules\Chat\Models\KnowledgeDocument;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Đồng bộ sản phẩm đang bán (Catalog) sang knowledge_documents rồi index chunk + embedding.
 */
class ProductKnowledgeSynchronizer
{
    public function __construct(
        private readonly ProductKnowledgeNormalizer $normalizer,
        private readonly ChunkIndexer $indexer,
    ) {}

    /**
     * @return array{
     *     products:int, documents_created:int, documents_updated:int, documents_unchanged:int,
     *     documents_archived:int, documents_indexed:int, documents_skipped:int,
     *     chunks_created:int, chunks_embedded:int
     * }
     */
    public function sync(bool $force = false): array
    {
        $stats = [
            'products' => 0,
            'documents_created' => 0,
            'documents_updated' => 0,
            'documents_unchanged' => 0,
            'documents_archived' => 0,
            'documents_indexed' => 0,
            'documents_skipped' => 0,
            'chunks_created' => 0,
            'chunks_embedded' => 0,
        ];

        /** @var Collection<int, Product> $products */
        $products = Product::query()
            ->visible()
            ->with([
                'category',
                'brand',
                'variants' => fn ($query) => $query->where('is_active', true),
            ])
            ->orderBy('id')
            ->get();

        $stats['products'] = $products->count();

        $existing = KnowledgeDocument::query()
            ->where('source_type', 'product')
            ->whereNotNull('product_id')
            ->get()
            ->keyBy('product_id');

        $activeDocumentIds = [];

        DB::transaction(function () use ($products, $existing, &$activeDocumentIds, &$stats): void {
            foreach ($products as $product) {
                $payload = $this->normalizer->normalize($product);
                /** @var KnowledgeDocument|null $document */
                $document = $existing->get($product->id);

                if ($document === null) {
                    $document = KnowledgeDocument::query()->create([
                        'title' => $payload['title'],
                        'source_type' => 'product',
                        'product_id' => $product->id,
                        'content' => $payload['content'],
                        'status' => 'active',
                    ]);
                    $stats['documents_created']++;
                } elseif ($document->title !== $payload['title'] || $document->content !== $payload['content'] || $document->status !== 'active') {
                    $contentChanged = $document->title !== $payload['title'] || $document->content !== $payload['content'];
                    $document->update([
                        'title' => $payload['title'],
                        'content' => $payload['content'],
                        'status' => 'active',
                    ]);
                    $contentChanged ? $stats['documents_updated']++ : $stats['documents_unchanged']++;
                } else {
                    $stats['documents_unchanged']++;
                }

                $activeDocumentIds[] = $document->id;
            }
        });

        $archivedIds = $existing
            ->filter(fn (KnowledgeDocument $document): bool => ! in_array($document->id, $activeDocumentIds, true) && $document->status === 'active')
            ->pluck('id')
            ->all();

        if ($archivedIds !== []) {
            $stats['documents_archived'] = KnowledgeDocument::query()
                ->whereIn('id', $archivedIds)
                ->update(['status' => 'archived', 'updated_at' => now()]);
        }

        if ($activeDocumentIds !== []) {
            $documents = KnowledgeDocument::query()
                ->whereIn('id', $activeDocumentIds)
                ->orderBy('id')
                ->get();

            $indexStats = $this->indexer->indexMany($documents, $force);

            $stats['documents_indexed'] = $indexStats['documents_indexed'];
            $stats['documents_skipped'] += $indexStats['documents_skipped'];
            $stats['chunks_created'] = $indexStats['chunks_created'];
            $stats['chunks_embedded'] = $indexStats['chunks_embedded'];
        }

        return $stats;
    }
}
