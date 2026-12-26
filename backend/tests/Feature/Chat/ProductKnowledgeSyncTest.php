<?php

namespace Tests\Feature\Chat;

use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Models\Category;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Chat\Models\KnowledgeChunk;
use App\Modules\Chat\Models\KnowledgeDocument;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class ProductKnowledgeSyncTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'ai.api_key' => 'test-key',
            'ai.embedding_dimensions' => 1536,
            'ai.retry_delay_ms' => 0,
            'ai.embedding_batch_delay_ms' => 0,
        ]);

        $this->fakeEmbeddings();
    }

    public function test_sync_products_creates_documents_and_embedded_chunks(): void
    {
        $product = $this->makeProduct();

        $this->makeProduct([
            'name' => 'Xe ẩn',
            'slug' => 'xe-an',
            'status' => 'hidden',
        ]);

        $deleted = $this->makeProduct(['name' => 'Xe đã xóa', 'slug' => 'xe-da-xoa']);
        $deleted->delete();

        $this->artisan('knowledge:sync-products')
            ->expectsOutputToContain('Đồng bộ 1 sản phẩm đang bán')
            ->assertSuccessful();

        $this->assertSame(1, KnowledgeDocument::query()->where('source_type', 'product')->count());

        $document = KnowledgeDocument::query()->where('source_type', 'product')->firstOrFail();
        $this->assertSame($product->id, $document->product_id);
        $this->assertSame('Giant Talon 4', $document->title);
        $this->assertSame('active', $document->status);
        $this->assertStringContainsString('Tên sản phẩm: Giant Talon 4', $document->content);
        $this->assertStringContainsString('Loại xe: Xe đạp địa hình (MTB)', $document->content);
        $this->assertStringContainsString('Giá bán: 5.900.000₫', $document->content);
        $this->assertStringContainsString('- Khung: ALUXX', $document->content);
        $this->assertStringContainsString('Khung M, Màu Đen: 5.900.000₫ (giá gốc 6.200.000₫)', $document->content);

        $chunks = KnowledgeChunk::query()->where('document_id', $document->id)->get();
        $this->assertCount(1, $chunks);
        $this->assertNotNull($chunks->first()->embedding);
        $metadata = $chunks->first()->metadata;
        $this->assertSame($product->id, $metadata['product_id']);
        $this->assertSame('giant-talon-4', $metadata['slug']);
        $this->assertSame(5900000, $metadata['base_price']);
        $this->assertSame('Giant Talon 4', $metadata['title']);

        Http::assertSentCount(1);
    }

    public function test_sync_products_is_idempotent_and_reindexes_when_content_changes(): void
    {
        $product = $this->makeProduct();

        $this->artisan('knowledge:sync-products')->assertSuccessful();
        $chunkId = KnowledgeChunk::query()->value('id');
        $this->assertNotNull($chunkId);

        // Chạy lại khi không đổi dữ liệu: không gọi embedding lần nữa.
        $this->artisan('knowledge:sync-products')
            ->expectsOutputToContain('bỏ qua 1 tài liệu không đổi')
            ->assertSuccessful();
        $this->assertSame(1, KnowledgeChunk::query()->count());
        $this->assertSame($chunkId, KnowledgeChunk::query()->value('id'));
        Http::assertSentCount(1);

        // Đổi giá + mô tả: tài liệu cập nhật và chunk được tạo lại.
        $product->update(['base_price' => 6100000, 'description' => 'Xe đạp địa hình khung nhôm, phanh đĩa dầu.']);

        $this->artisan('knowledge:sync-products')
            ->expectsOutputToContain('cập nhật 1')
            ->assertSuccessful();

        $document = KnowledgeDocument::query()->where('product_id', $product->id)->firstOrFail();
        $this->assertStringContainsString('Giá bán: 6.100.000₫', $document->content);

        $chunk = KnowledgeChunk::query()->where('document_id', $document->id)->firstOrFail();
        $this->assertNotSame($chunkId, $chunk->id);
        $this->assertStringContainsString('6.100.000₫', $chunk->content);
        Http::assertSentCount(2);

        // --force: tạo lại embedding dù nội dung không đổi.
        $this->artisan('knowledge:sync-products', ['--force' => true])
            ->expectsOutputToContain('index 1 tài liệu')
            ->assertSuccessful();
        Http::assertSentCount(3);
    }

    public function test_sync_products_archives_documents_for_hidden_or_deleted_products(): void
    {
        $product = $this->makeProduct();

        $this->artisan('knowledge:sync-products')->assertSuccessful();
        $document = KnowledgeDocument::query()->where('product_id', $product->id)->firstOrFail();
        $this->assertSame('active', $document->status);

        $product->update(['status' => 'hidden']);

        $this->artisan('knowledge:sync-products')
            ->expectsOutputToContain('lưu trữ 1')
            ->assertSuccessful();
        $this->assertSame('archived', $document->fresh()->status);

        // Sản phẩm bán lại: tài liệu active trở lại và vẫn có chunk.
        $product->update(['status' => 'active']);
        $this->artisan('knowledge:sync-products')->assertSuccessful();
        $this->assertSame('active', $document->fresh()->status);
        $this->assertSame(1, KnowledgeChunk::query()->where('document_id', $document->id)->count());

        // Xóa mềm sản phẩm: lưu trữ tài liệu.
        $product->delete();
        $this->artisan('knowledge:sync-products')->assertSuccessful();
        $this->assertSame('archived', $document->fresh()->status);
    }

    public function test_sync_products_fails_cleanly_when_api_key_is_missing(): void
    {
        config(['ai.api_key' => null]);
        $this->makeProduct();

        $this->artisan('knowledge:sync-products')
            ->expectsOutputToContain('Không thể đồng bộ tri thức sản phẩm')
            ->assertFailed();

        $this->assertSame(1, KnowledgeDocument::query()->where('source_type', 'product')->count());
        $this->assertSame(0, KnowledgeChunk::query()->count());
    }

    public function test_reindex_command_indexes_active_documents_and_validates_source(): void
    {
        $faq = KnowledgeDocument::query()->create([
            'title' => 'Câu hỏi thường gặp (FAQ)',
            'source_type' => 'faq',
            'content' => 'Chọn size khung xe theo chiều cao cơ thể.',
            'status' => 'active',
        ]);

        KnowledgeDocument::query()->create([
            'title' => 'Chính sách cũ',
            'source_type' => 'policy',
            'content' => 'Nội dung đã lưu trữ.',
            'status' => 'archived',
        ]);

        $this->artisan('knowledge:reindex', ['--source' => 'faq'])
            ->expectsOutputToContain('Reindex 1 tài liệu')
            ->assertSuccessful();

        $this->assertSame(1, DB::table('knowledge_chunks')->count());
        $chunk = KnowledgeChunk::query()->firstOrFail();
        $this->assertSame($faq->id, $chunk->document_id);
        $this->assertSame('faq', $chunk->metadata['source_type']);
        Http::assertSentCount(1);

        $this->artisan('knowledge:reindex', ['--source' => 'faq'])
            ->expectsOutputToContain('bỏ qua 1 tài liệu không đổi')
            ->assertSuccessful();
        Http::assertSentCount(1);

        $this->artisan('knowledge:reindex', ['--source' => 'faq', '--force' => true])
            ->expectsOutputToContain('Reindex 1 tài liệu')
            ->assertSuccessful();
        Http::assertSentCount(2);

        $this->artisan('knowledge:reindex', ['--source' => 'khong-hop-le'])
            ->expectsOutputToContain('Nguồn không hợp lệ')
            ->assertFailed();

        $this->artisan('knowledge:reindex', ['--source' => 'manual'])
            ->expectsOutputToContain('Không có tài liệu tri thức nào đang active')
            ->assertSuccessful();
    }

    private function fakeEmbeddings(): void
    {
        Http::fake([
            '*batchEmbedContents*' => function (Request $request) {
                $requests = $request->data()['requests'] ?? [];

                return Http::response([
                    'embeddings' => array_map(
                        fn (): array => ['values' => $this->vector(1.0)],
                        is_array($requests) ? $requests : []
                    ),
                ]);
            },
        ]);
    }

    /**
     * @return list<float>
     */
    private function vector(float $value = 0.0, int $index = 0): array
    {
        $vector = array_fill(0, 1536, 0.0);
        $vector[$index] = $value;

        return $vector;
    }

    /**
     * @param  array<string, mixed>  $overrides
     */
    private function makeProduct(array $overrides = []): Product
    {
        $category = Category::query()->firstOrCreate(['slug' => 'xe-dia-hinh'], ['name' => 'Xe địa hình']);
        $brand = Brand::query()->firstOrCreate(['slug' => 'giant'], ['name' => 'Giant']);

        $product = Product::query()->create(array_merge([
            'category_id' => $category->id,
            'brand_id' => $brand->id,
            'name' => 'Giant Talon 4',
            'slug' => 'giant-talon-4',
            'description' => 'Xe đạp địa hình khung nhôm, phanh đĩa.',
            'specs' => ['Khung' => 'ALUXX', 'Phanh' => 'Đĩa dầu'],
            'bike_type' => 'mtb',
            'base_price' => 5900000,
            'status' => 'active',
        ], $overrides));

        ProductVariant::query()->create([
            'product_id' => $product->id,
            'sku' => 'SKU-'.$product->id,
            'frame_size' => 'M',
            'color' => 'Đen',
            'price' => 6200000,
            'sale_price' => 5900000,
        ]);

        return $product;
    }
}
