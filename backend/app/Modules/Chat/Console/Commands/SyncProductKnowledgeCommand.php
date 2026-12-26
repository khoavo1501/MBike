<?php

namespace App\Modules\Chat\Console\Commands;

use App\Modules\Chat\Services\AiServiceException;
use App\Modules\Chat\Services\ProductKnowledgeSynchronizer;
use Illuminate\Console\Command;

class SyncProductKnowledgeCommand extends Command
{
    protected $signature = 'knowledge:sync-products
        {--force : Chia đoạn và tạo lại embedding cho toàn bộ sản phẩm dù nội dung không đổi}';

    protected $description = 'Đồng bộ sản phẩm đang bán sang kho tri thức rồi chia đoạn và tạo embedding';

    public function handle(ProductKnowledgeSynchronizer $synchronizer): int
    {
        try {
            $stats = $synchronizer->sync((bool) $this->option('force'));
        } catch (AiServiceException $exception) {
            $this->error('Không thể đồng bộ tri thức sản phẩm: '.$exception->getMessage());

            return self::FAILURE;
        }

        $this->info("Đồng bộ {$stats['products']} sản phẩm đang bán.");
        $this->line(
            "Tài liệu: tạo mới {$stats['documents_created']}, cập nhật {$stats['documents_updated']}, "
            ."không đổi {$stats['documents_unchanged']}, lưu trữ {$stats['documents_archived']}"
        );
        $this->line(
            "Chunk/embedding: index {$stats['documents_indexed']} tài liệu ({$stats['chunks_created']} chunk), "
            ."bỏ qua {$stats['documents_skipped']} tài liệu không đổi"
        );

        return self::SUCCESS;
    }
}
