<?php

namespace App\Modules\Chat\Services;

use App\Modules\Catalog\Models\Product;
use App\Modules\Chat\Models\KnowledgeDocument;
use Illuminate\Support\Facades\DB;

/**
 * Chia tài liệu tri thức thành chunk, embed và lưu vào knowledge_chunks (pgvector hoặc fallback JSON).
 */
class ChunkIndexer
{
    public function __construct(
        private readonly TextChunker $chunker,
        private readonly EmbeddingService $embedding,
    ) {}

    /**
     * @return array{indexed:bool, chunks:int}
     */
    public function indexDocument(KnowledgeDocument $document, bool $force = false): array
    {
        $stats = $this->indexMany([$document], $force);

        return [
            'indexed' => $stats['documents_indexed'] > 0,
            'chunks' => $stats['chunks_created'],
        ];
    }

    /**
     * @param  iterable<KnowledgeDocument>  $documents
     * @return array{documents_indexed:int, documents_skipped:int, chunks_created:int, chunks_embedded:int}
     */
    public function indexMany(iterable $documents, bool $force = false): array
    {
        $stats = [
            'documents_indexed' => 0,
            'documents_skipped' => 0,
            'chunks_created' => 0,
            'chunks_embedded' => 0,
        ];

        $pending = [];

        foreach ($documents as $document) {
            $chunks = $this->chunker->chunk((string) $document->content);

            if ($chunks === []) {
                $stats['documents_skipped']++;

                continue;
            }

            $existing = DB::table('knowledge_chunks')
                ->where('document_id', $document->id)
                ->orderBy('chunk_index')
                ->get(['chunk_index', 'content', 'embedding'])
                ->all();

            if (! $force && $this->sameChunks($existing, $chunks)) {
                $stats['documents_skipped']++;

                continue;
            }

            $pending[] = ['document' => $document, 'chunks' => $chunks];
        }

        if ($pending === []) {
            return $stats;
        }

        $texts = [];

        foreach ($pending as $item) {
            foreach ($item['chunks'] as $chunk) {
                $texts[] = $chunk['content'];
            }
        }

        $vectors = $this->embedding->embedDocuments($texts);

        if (count($vectors) !== count($texts)) {
            throw new AiServiceException('Số embedding trả về không khớp số chunk.');
        }

        $productMetadata = $this->productMetadata($pending);
        $cursor = 0;
        $isPgsql = DB::connection()->getDriverName() === 'pgsql';

        DB::transaction(function () use ($pending, $vectors, &$cursor, $productMetadata, $isPgsql, &$stats): void {
            foreach ($pending as $item) {
                /** @var KnowledgeDocument $document */
                $document = $item['document'];

                DB::table('knowledge_chunks')->where('document_id', $document->id)->delete();

                foreach ($item['chunks'] as $index => $chunk) {
                    $metadata = [
                        'document_id' => $document->id,
                        'title' => $document->title,
                        'source_type' => $document->source_type,
                        'product_id' => $document->product_id,
                        'chunk_index' => $index,
                    ];

                    if ($document->product_id !== null && isset($productMetadata[$document->product_id])) {
                        $metadata += $productMetadata[$document->product_id];
                    }

                    $this->insertChunk(
                        $document->id,
                        $index,
                        $chunk['content'],
                        $chunk['token_count'],
                        $vectors[$cursor],
                        $metadata,
                        $isPgsql,
                    );

                    $cursor++;
                    $stats['chunks_created']++;
                    $stats['chunks_embedded']++;
                }

                $stats['documents_indexed']++;
            }
        });

        return $stats;
    }

    /**
     * @param  list<object{chunk_index:int|string, content:string, embedding:mixed}>  $existing
     * @param  list<array{content:string, token_count:int}>  $chunks
     */
    private function sameChunks(array $existing, array $chunks): bool
    {
        if (count($existing) !== count($chunks)) {
            return false;
        }

        foreach ($chunks as $index => $chunk) {
            $row = $existing[$index] ?? null;

            if ($row === null || (int) $row->chunk_index !== $index || trim((string) $row->content) !== trim($chunk['content']) || $row->embedding === null) {
                return false;
            }
        }

        return true;
    }

    /**
     * @param  list<array{document:KnowledgeDocument, chunks:list<array{content:string, token_count:int}>}>  $pending
     * @return array<int, array{slug:string, base_price:int, bike_type:?string}>
     */
    private function productMetadata(array $pending): array
    {
        $productIds = [];

        foreach ($pending as $item) {
            $productId = $item['document']->product_id;
            if ($item['document']->source_type === 'product' && $productId !== null) {
                $productIds[$productId] = true;
            }
        }

        if ($productIds === []) {
            return [];
        }

        return Product::query()
            ->withTrashed()
            ->whereIn('id', array_keys($productIds))
            ->get(['id', 'slug', 'base_price', 'bike_type'])
            ->mapWithKeys(fn (Product $product): array => [
                $product->id => [
                    'slug' => (string) $product->slug,
                    'base_price' => (int) $product->base_price,
                    'bike_type' => $product->bike_type,
                ],
            ])
            ->all();
    }

    /**
     * @param  list<float>  $vector
     * @param  array<string, mixed>  $metadata
     */
    private function insertChunk(
        int $documentId,
        int $index,
        string $content,
        int $tokenCount,
        array $vector,
        array $metadata,
        bool $isPgsql,
    ): void {
        if ($isPgsql) {
            DB::statement(
                'INSERT INTO knowledge_chunks (document_id, chunk_index, content, token_count, embedding, metadata, created_at)
                 VALUES (?, ?, ?, ?, ?::vector, ?::jsonb, now())',
                [$documentId, $index, $content, $tokenCount, $this->vectorLiteral($vector), json_encode($metadata, JSON_UNESCAPED_UNICODE)],
            );

            return;
        }

        DB::table('knowledge_chunks')->insert([
            'document_id' => $documentId,
            'chunk_index' => $index,
            'content' => $content,
            'token_count' => $tokenCount,
            'embedding' => json_encode($vector),
            'metadata' => json_encode($metadata, JSON_UNESCAPED_UNICODE),
            'created_at' => now(),
        ]);
    }

    /**
     * @param  list<float>  $vector
     */
    public function vectorLiteral(array $vector): string
    {
        return '['.implode(',', array_map(fn (float $value): string => sprintf('%.7F', $value), $vector)).']';
    }
}
