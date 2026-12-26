<?php

namespace App\Modules\Chat\Services;

use Illuminate\Support\Facades\DB;

/**
 * Truy xuất top-k chunk theo cosine similarity (pgvector khi có, fallback tính cosine trong PHP cho SQLite).
 */
class KnowledgeRetriever
{
    public function __construct(
        private readonly EmbeddingService $embedding,
        private readonly ChunkIndexer $chunkIndexer,
    ) {}

    /**
     * @return list<array{
     *     chunk_id:int, document_id:int, title:string, source_type:string, product_id:?int,
     *     content:string, score:float, metadata:array<string, mixed>
     * }>
     */
    public function search(string $query, ?int $topK = null, ?string $sourceType = null): array
    {
        $query = trim($query);

        if ($query === '') {
            return [];
        }

        $topK = max(1, min(20, $topK ?? (int) config('ai.chat.top_k', 5)));
        $minScore = (float) config('ai.chat.min_score', 0.15);
        $vector = $this->embedding->embedQuery($query);

        $rows = DB::connection()->getDriverName() === 'pgsql'
            ? $this->searchPgsql($vector, $topK, $sourceType, $minScore)
            : $this->searchFallback($vector, $topK, $sourceType, $minScore);

        return $rows;
    }

    /**
     * @param  list<float>  $vector
     * @return list<array{chunk_id:int, document_id:int, title:string, source_type:string, product_id:?int, content:string, score:float, metadata:array<string, mixed>}>
     */
    private function searchPgsql(array $vector, int $topK, ?string $sourceType, float $minScore): array
    {
        $literal = $this->chunkIndexer->vectorLiteral($vector);

        $query = DB::table('knowledge_chunks')
            ->join('knowledge_documents', 'knowledge_documents.id', '=', 'knowledge_chunks.document_id')
            ->where('knowledge_documents.status', 'active')
            ->whereNotNull('knowledge_chunks.embedding')
            ->when($sourceType !== null, fn ($builder) => $builder->where('knowledge_documents.source_type', $sourceType))
            ->select([
                'knowledge_chunks.id as chunk_id',
                'knowledge_chunks.document_id',
                'knowledge_chunks.content',
                'knowledge_chunks.metadata',
                'knowledge_documents.title',
                'knowledge_documents.source_type',
                'knowledge_documents.product_id',
            ])
            ->selectRaw('1 - (knowledge_chunks.embedding <=> ?::vector) AS score', [$literal])
            ->whereRaw('1 - (knowledge_chunks.embedding <=> ?::vector) >= ?', [$literal, $minScore])
            ->orderByRaw('knowledge_chunks.embedding <=> ?::vector', [$literal])
            ->limit($topK);

        return $query->get()
            ->map(fn (object $row): array => $this->formatRow($row, (float) $row->score))
            ->all();
    }

    /**
     * @param  list<float>  $vector
     * @return list<array{chunk_id:int, document_id:int, title:string, source_type:string, product_id:?int, content:string, score:float, metadata:array<string, mixed>}>
     */
    private function searchFallback(array $vector, int $topK, ?string $sourceType, float $minScore): array
    {
        $rows = DB::table('knowledge_chunks')
            ->join('knowledge_documents', 'knowledge_documents.id', '=', 'knowledge_chunks.document_id')
            ->where('knowledge_documents.status', 'active')
            ->whereNotNull('knowledge_chunks.embedding')
            ->when($sourceType !== null, fn ($builder) => $builder->where('knowledge_documents.source_type', $sourceType))
            ->select([
                'knowledge_chunks.id as chunk_id',
                'knowledge_chunks.document_id',
                'knowledge_chunks.content',
                'knowledge_chunks.embedding',
                'knowledge_chunks.metadata',
                'knowledge_documents.title',
                'knowledge_documents.source_type',
                'knowledge_documents.product_id',
            ])
            ->get();

        $scored = [];

        foreach ($rows as $row) {
            $embedding = is_string($row->embedding)
                ? json_decode($row->embedding, true)
                : (is_array($row->embedding) ? $row->embedding : []);

            if (! is_array($embedding) || $embedding === []) {
                continue;
            }

            $score = $this->cosine($vector, array_map('floatval', $embedding));

            if ($score < $minScore) {
                continue;
            }

            $row->score = $score;
            $scored[] = $row;
        }

        usort($scored, fn (object $a, object $b): int => $b->score <=> $a->score);

        return array_map(
            fn (object $row): array => $this->formatRow($row, (float) $row->score),
            array_slice($scored, 0, $topK),
        );
    }

    /**
     * @param  list<float>  $a
     * @param  list<float>  $b
     */
    private function cosine(array $a, array $b): float
    {
        $length = min(count($a), count($b));

        if ($length === 0) {
            return 0.0;
        }

        $dot = 0.0;
        $normA = 0.0;
        $normB = 0.0;

        for ($i = 0; $i < $length; $i++) {
            $dot += $a[$i] * $b[$i];
            $normA += $a[$i] ** 2;
            $normB += $b[$i] ** 2;
        }

        $denominator = sqrt($normA) * sqrt($normB);

        return $denominator > 0.0 ? $dot / $denominator : 0.0;
    }

    /**
     * @return array{chunk_id:int, document_id:int, title:string, source_type:string, product_id:?int, content:string, score:float, metadata:array<string, mixed>}
     */
    private function formatRow(object $row, float $score): array
    {
        $metadata = is_string($row->metadata)
            ? json_decode($row->metadata, true)
            : (is_array($row->metadata) ? $row->metadata : []);

        return [
            'chunk_id' => (int) $row->chunk_id,
            'document_id' => (int) $row->document_id,
            'title' => (string) $row->title,
            'source_type' => (string) $row->source_type,
            'product_id' => $row->product_id !== null ? (int) $row->product_id : null,
            'content' => (string) $row->content,
            'score' => round($score, 4),
            'metadata' => is_array($metadata) ? $metadata : [],
        ];
    }
}
