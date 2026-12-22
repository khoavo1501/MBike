<?php

namespace Database\Seeders;

use App\Modules\Chat\Services\PageKnowledgeSynchronizer;
use Illuminate\Database\Seeder;

class KnowledgeSeeder extends Seeder
{
    /**
     * Seed tài liệu kho tri thức từ các trang nội dung đã publish (FAQ, bảo hành, đổi trả, ...).
     * Nội dung được chuẩn hóa (bỏ HTML, gom khoảng trắng) để P2 chia chunk + embedding.
     */
    public function run(): void
    {
        $result = app(PageKnowledgeSynchronizer::class)->sync();

        $this->command?->info(sprintf(
            'Knowledge: %d tài liệu mới, %d cập nhật, %d bỏ qua (nguồn: %s).',
            $result['created'],
            $result['updated'],
            $result['skipped'],
            $result['source'],
        ));
    }
}
