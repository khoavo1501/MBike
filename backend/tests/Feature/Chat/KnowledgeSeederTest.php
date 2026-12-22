<?php

namespace Tests\Feature\Chat;

use App\Modules\Chat\Services\PageKnowledgeNormalizer;
use App\Modules\Promo\Models\Page;
use Database\Seeders\KnowledgeSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class KnowledgeSeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_normalizer_cleans_html_and_maps_source_types(): void
    {
        $normalizer = new PageKnowledgeNormalizer;

        $content = "<p>Chào&nbsp;bạn &amp; cảm ơn.</p>\n\n\n<p>Hàng&nbsp;&nbsp;đầu<br>Dòng 2\t\ttab</p>   ";
        $this->assertSame("Chào bạn & cảm ơn.\n\nHàng đầu\nDòng 2 tab", $normalizer->normalizeContent($content));

        $this->assertSame('faq', $normalizer->resolveSourceType('faq'));
        $this->assertSame('faq', $normalizer->resolveSourceType('hoi-dap'));
        $this->assertSame('policy', $normalizer->resolveSourceType('warranty'));
        $this->assertSame('policy', $normalizer->resolveSourceType('return-policy'));
        $this->assertSame('policy', $normalizer->resolveSourceType('chinh-sach-van-chuyen'));
        $this->assertSame('manual', $normalizer->resolveSourceType('about'));

        $page = $normalizer->normalizePage('Chính sách bảo hành', 'warranty', '<b>Bảo hành</b> 12 tháng');
        $this->assertSame([
            'title' => 'Chính sách bảo hành',
            'source_type' => 'policy',
            'content' => 'Bảo hành 12 tháng',
        ], $page);
    }

    public function test_sync_prefers_published_pages_table_and_is_idempotent(): void
    {
        Page::create([
            'slug' => 'faq',
            'title' => 'Câu hỏi thường gặp (FAQ)',
            'content' => "<p>1. Chọn size khung thế nào?</p>\n\n<p>Dùng&nbsp;công cụ gợi ý size.</p>",
            'is_published' => true,
        ]);
        Page::create([
            'slug' => 'return-policy',
            'title' => 'Chính sách đổi trả',
            'content' => '<p>Đổi trả trong 07 ngày.</p>',
            'is_published' => true,
        ]);
        Page::create([
            'slug' => 'draft-policy',
            'title' => 'Trang nháp',
            'content' => '<p>Chưa đăng.</p>',
            'is_published' => false,
        ]);

        $this->seed(KnowledgeSeeder::class);
        $this->seed(KnowledgeSeeder::class);

        $this->assertSame(2, DB::table('knowledge_documents')->count());

        $faq = DB::table('knowledge_documents')->where('title', 'Câu hỏi thường gặp (FAQ)')->first();
        $this->assertNotNull($faq);
        $this->assertSame('faq', $faq->source_type);
        $this->assertSame('active', $faq->status);
        $this->assertSame("1. Chọn size khung thế nào?\n\nDùng công cụ gợi ý size.", $faq->content);

        $returnPolicy = DB::table('knowledge_documents')->where('title', 'Chính sách đổi trả')->first();
        $this->assertSame('policy', $returnPolicy->source_type);
        $this->assertSame('Đổi trả trong 07 ngày.', $returnPolicy->content);

        // Cập nhật nội dung trang rồi sync lại: tài liệu cũ được cập nhật, không tạo trùng.
        Page::where('slug', 'return-policy')->update([
            'content' => '<p>Đổi trả trong 10 ngày.</p>',
        ]);
        $this->artisan('knowledge:sync-pages')->assertSuccessful();

        $this->assertSame(2, DB::table('knowledge_documents')->count());
        $this->assertSame(
            'Đổi trả trong 10 ngày.',
            DB::table('knowledge_documents')->where('title', 'Chính sách đổi trả')->value('content')
        );
    }

    public function test_sync_uses_fallback_file_when_pages_are_empty(): void
    {
        $this->assertSame(0, Page::count());

        $this->artisan('knowledge:sync-pages')
            ->expectsOutputToContain('knowledge-pages.json (dự phòng)')
            ->assertSuccessful();

        $this->assertSame(4, DB::table('knowledge_documents')->count());
        $this->assertSame(4, DB::table('knowledge_documents')->where('status', 'active')->count());

        $types = DB::table('knowledge_documents')->pluck('source_type', 'title')->all();
        $this->assertSame('faq', $types['Câu hỏi thường gặp (FAQ)']);
        $this->assertSame('policy', $types['Chính sách bảo hành']);
        $this->assertSame('policy', $types['Chính sách đổi trả']);
        $this->assertSame('manual', $types['Về MBike Cycle Studio']);

        $faq = DB::table('knowledge_documents')->where('title', 'Câu hỏi thường gặp (FAQ)')->value('content');
        $this->assertStringContainsString("1. Làm sao chọn đúng size khung xe đạp?\nBạn có thể dùng công cụ gợi ý size", $faq);
    }

    public function test_no_fallback_option_skips_when_pages_table_is_empty(): void
    {
        $this->artisan('knowledge:sync-pages', ['--no-fallback' => true])->assertSuccessful();

        $this->assertSame(0, DB::table('knowledge_documents')->count());
    }
}
