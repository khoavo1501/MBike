<?php

namespace App\Modules\Chat\Console\Commands;

use App\Modules\Chat\Services\PageKnowledgeSynchronizer;
use Illuminate\Console\Command;

class SyncPageKnowledgeCommand extends Command
{
    protected $signature = 'knowledge:sync-pages
        {--no-fallback : Chỉ đọc bảng pages, không dùng file knowledge-pages.json dự phòng}';

    protected $description = 'Chuẩn hóa trang nội dung/FAQ/chính sách (bảng pages) thành tài liệu kho tri thức';

    public function handle(PageKnowledgeSynchronizer $synchronizer): int
    {
        $result = $synchronizer->sync(allowFallback: ! $this->option('no-fallback'));

        $this->info("Đồng bộ kho tri thức từ: {$result['source']} ({$result['pages']} trang)");
        $this->line("Tạo mới: {$result['created']} · Cập nhật: {$result['updated']} · Bỏ qua: {$result['skipped']}");

        if ($result['documents'] !== []) {
            $this->table(['Tài liệu', 'source_type'], array_map(
                fn (array $document): array => [$document['title'], $document['source_type']],
                $result['documents']
            ));
        }

        return self::SUCCESS;
    }
}
