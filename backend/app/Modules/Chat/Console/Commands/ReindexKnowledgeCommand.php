<?php

namespace App\Modules\Chat\Console\Commands;

use App\Modules\Chat\Models\KnowledgeDocument;
use App\Modules\Chat\Services\AiServiceException;
use App\Modules\Chat\Services\ChunkIndexer;
use Illuminate\Console\Command;

class ReindexKnowledgeCommand extends Command
{
    protected $signature = 'knowledge:reindex
        {--source= : Chỉ reindex tài liệu thuộc source_type (product, faq, policy, manual)}
        {--force : Chia đoạn và tạo lại embedding dù nội dung không đổi}';

    protected $description = 'Chia đoạn lại và tạo embedding cho toàn bộ tài liệu tri thức đang active';

    public function handle(ChunkIndexer $indexer): int
    {
        $source = $this->option('source');

        if ($source !== null && ! in_array($source, ['product', 'faq', 'policy', 'manual'], true)) {
            $this->error('Nguồn không hợp lệ. Chỉ nhận: product, faq, policy, manual.');

            return self::FAILURE;
        }

        $documents = KnowledgeDocument::query()
            ->where('status', 'active')
            ->when($source !== null, fn ($query) => $query->where('source_type', $source))
            ->orderBy('id')
            ->get();

        if ($documents->isEmpty()) {
            $this->warn('Không có tài liệu tri thức nào đang active để reindex.');

            return self::SUCCESS;
        }

        try {
            $stats = $indexer->indexMany($documents, (bool) $this->option('force'));
        } catch (AiServiceException $exception) {
            $this->error('Không thể reindex kho tri thức: '.$exception->getMessage());

            return self::FAILURE;
        }

        $this->info(
            "Reindex {$stats['documents_indexed']} tài liệu ({$stats['chunks_created']} chunk), "
            ."bỏ qua {$stats['documents_skipped']} tài liệu không đổi."
        );

        return self::SUCCESS;
    }
}
