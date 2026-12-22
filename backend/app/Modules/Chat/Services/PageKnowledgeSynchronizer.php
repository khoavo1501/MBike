<?php

namespace App\Modules\Chat\Services;

use App\Modules\Promo\Models\Page;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Đồng bộ trang nội dung đã publish (bảng `pages` — Promo/Hà) sang `knowledge_documents`.
 * Nếu bảng `pages` trống (chưa có PromoSeeder), dùng bản chuẩn hóa dự phòng
 * trong database/seeders/data/knowledge-pages.json với cùng nội dung.
 */
class PageKnowledgeSynchronizer
{
    public function __construct(private readonly PageKnowledgeNormalizer $normalizer) {}

    /**
     * @return array{source:string, pages:int, created:int, updated:int, skipped:int, documents:list<array{title:string, source_type:string}>}
     */
    public function sync(bool $allowFallback = true): array
    {
        $pages = $this->publishedPages();
        $source = 'pages (Promo)';

        if ($pages === [] && $allowFallback) {
            $pages = $this->fallbackPages();
            $source = $pages === [] ? 'không có nguồn' : 'knowledge-pages.json (dự phòng)';
        }

        $documents = $this->normalizer->normalizePages($pages);
        $created = 0;
        $updated = 0;

        DB::transaction(function () use ($documents, &$created, &$updated): void {
            foreach ($documents as $document) {
                $existing = DB::table('knowledge_documents')
                    ->where('source_type', $document['source_type'])
                    ->where('title', $document['title'])
                    ->first();

                if ($existing === null) {
                    DB::table('knowledge_documents')->insert([
                        'title' => $document['title'],
                        'source_type' => $document['source_type'],
                        'content' => $document['content'],
                        'status' => 'active',
                        'created_at' => now(),
                        'updated_at' => now(),
                    ]);
                    $created++;

                    continue;
                }

                DB::table('knowledge_documents')
                    ->where('id', $existing->id)
                    ->update([
                        'content' => $document['content'],
                        'status' => 'active',
                        'updated_at' => now(),
                    ]);
                $updated++;
            }
        });

        return [
            'source' => $source,
            'pages' => count($pages),
            'created' => $created,
            'updated' => $updated,
            'skipped' => count($pages) - count($documents),
            'documents' => array_map(
                fn (array $document): array => ['title' => $document['title'], 'source_type' => $document['source_type']],
                $documents
            ),
        ];
    }

    /**
     * @return list<array{slug:string, title:string, content:string}>
     */
    private function publishedPages(): array
    {
        if (! Schema::hasTable('pages')) {
            return [];
        }

        return Page::query()
            ->where('is_published', true)
            ->orderBy('id')
            ->get(['slug', 'title', 'content'])
            ->map(fn (Page $page): array => [
                'slug' => (string) $page->slug,
                'title' => (string) $page->title,
                'content' => (string) $page->content,
            ])
            ->all();
    }

    /**
     * @return list<array{slug:string, title:string, content:string}>
     */
    private function fallbackPages(): array
    {
        $path = database_path('seeders/data/knowledge-pages.json');

        if (! is_file($path)) {
            return [];
        }

        $payload = json_decode((string) file_get_contents($path), true);

        return is_array($payload['pages'] ?? null) ? array_values($payload['pages']) : [];
    }
}
