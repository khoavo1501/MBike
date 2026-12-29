<?php

namespace Tests\Feature\Chat;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Models\Category;
use App\Modules\Catalog\Models\Product;
use App\Modules\Chat\Models\ChatMessage;
use App\Modules\Chat\Models\ChatSession;
use App\Modules\Chat\Models\KnowledgeChunk;
use App\Modules\Chat\Models\KnowledgeDocument;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class KnowledgeAdminTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);

        config([
            'ai.api_key' => 'test-key',
            'ai.chat_model' => 'gemini-test',
            'ai.embedding_model' => 'embedding-test',
            'ai.embedding_dimensions' => 1536,
            'ai.retry_delay_ms' => 0,
            'ai.embedding_batch_delay_ms' => 0,
        ]);
    }

    public function test_manager_can_crud_knowledge_documents_with_validation_and_rbac(): void
    {
        $staff = $this->createUserWithRole(RoleName::Staff, 'st300');
        $manager = $this->createUserWithRole(RoleName::Manager, 'mg300');
        $customer = $this->createUserWithRole(RoleName::Customer);
        $product = $this->createProduct();

        $this->getJson('/api/v1/internal/knowledge/documents')->assertUnauthorized();

        $this->actingAs($customer, 'sanctum')
            ->getJson('/api/v1/internal/knowledge/documents')
            ->assertForbidden();

        $this->actingAs($staff, 'sanctum')
            ->getJson('/api/v1/internal/knowledge/documents')
            ->assertForbidden();

        $this->actingAs($manager, 'sanctum');

        $this->postJson('/api/v1/internal/knowledge/documents', [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['title', 'source_type', 'content']);

        $this->postJson('/api/v1/internal/knowledge/documents', [
            'title' => 'Mô tả sản phẩm',
            'source_type' => 'product',
            'content' => 'Nội dung',
        ])->assertUnprocessable()->assertJsonValidationErrors('product_id');

        $this->postJson('/api/v1/internal/knowledge/documents', [
            'title' => 'Mô tả sản phẩm',
            'source_type' => 'product',
            'product_id' => 999999,
            'content' => 'Nội dung',
        ])->assertUnprocessable()->assertJsonValidationErrors('product_id');

        $faq = $this->postJson('/api/v1/internal/knowledge/documents', [
            'title' => 'Chính sách bảo hành',
            'source_type' => 'faq',
            'content' => 'Bảo hành khung xe 3 năm.',
        ])
            ->assertCreated()
            ->assertJsonPath('data.title', 'Chính sách bảo hành')
            ->assertJsonPath('data.source_type', 'faq')
            ->assertJsonPath('data.product_id', null)
            ->assertJsonPath('data.status', 'active')
            ->assertJsonPath('data.created_by', $manager->id)
            ->assertJsonPath('data.updated_by', $manager->id)
            ->assertJsonPath('data.chunks_count', 0);

        $faqId = $faq->json('data.id');
        $this->assertDatabaseHas('knowledge_documents', [
            'id' => $faqId,
            'status' => 'active',
            'created_by' => $manager->id,
        ]);

        $productDoc = $this->postJson('/api/v1/internal/knowledge/documents', [
            'title' => 'Giant Talon 4',
            'source_type' => 'product',
            'product_id' => $product->id,
            'content' => 'Xe đạp địa hình Giant Talon 4.',
            'status' => 'archived',
        ])
            ->assertCreated()
            ->assertJsonPath('data.product_id', $product->id)
            ->assertJsonPath('data.status', 'archived');

        $productDocId = $productDoc->json('data.id');

        // Danh sách + lọc theo source_type/status/q.
        $this->getJson('/api/v1/internal/knowledge/documents')
            ->assertOk()
            ->assertJsonCount(2, 'data');

        $this->getJson('/api/v1/internal/knowledge/documents?source_type=faq')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $faqId);

        $this->getJson('/api/v1/internal/knowledge/documents?status=archived')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $productDocId);

        $this->getJson('/api/v1/internal/knowledge/documents?q=GIANT')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $productDocId);

        // Cập nhật: đổi sang faq thì bỏ liên kết sản phẩm cũ.
        $this->putJson("/api/v1/internal/knowledge/documents/{$productDocId}", [
            'title' => 'Giant Talon 4 (FAQ)',
            'source_type' => 'faq',
            'content' => 'Nội dung mới.',
            'status' => 'active',
        ])
            ->assertOk()
            ->assertJsonPath('data.title', 'Giant Talon 4 (FAQ)')
            ->assertJsonPath('data.source_type', 'faq')
            ->assertJsonPath('data.product_id', null)
            ->assertJsonPath('data.status', 'active')
            ->assertJsonPath('data.updated_by', $manager->id);

        $this->putJson("/api/v1/internal/knowledge/documents/{$productDocId}", [
            'title' => '',
            'source_type' => 'manual',
            'content' => 'x',
        ])->assertUnprocessable()->assertJsonValidationErrors('title');

        $this->putJson('/api/v1/internal/knowledge/documents/999999', [
            'title' => 'Không tồn tại',
            'source_type' => 'faq',
            'content' => 'x',
        ])->assertNotFound();

        // Xóa tài liệu.
        $this->deleteJson("/api/v1/internal/knowledge/documents/{$faqId}")
            ->assertOk()
            ->assertJsonPath('message', 'Đã xóa tài liệu tri thức.');
        $this->assertDatabaseMissing('knowledge_documents', ['id' => $faqId]);

        $this->deleteJson('/api/v1/internal/knowledge/documents/999999')->assertNotFound();
        $this->deleteJson("/api/v1/internal/knowledge/documents/{$productDocId}")->assertOk();
    }

    public function test_manager_can_reindex_documents_force_skip_and_handle_ai_failure(): void
    {
        $manager = $this->createUserWithRole(RoleName::Manager, 'mg400');
        $staff = $this->createUserWithRole(RoleName::Staff, 'st400');

        $this->fakeEmbedding();

        $this->actingAs($manager, 'sanctum');

        $faq = KnowledgeDocument::query()->create([
            'title' => 'Chính sách đổi trả',
            'source_type' => 'faq',
            'content' => 'Đổi trả trong 7 ngày nếu xe còn nguyên tem mác.',
            'status' => 'active',
            'created_by' => $manager->id,
            'updated_by' => $manager->id,
        ]);
        $manual = KnowledgeDocument::query()->create([
            'title' => 'Hướng dẫn bảo dưỡng',
            'source_type' => 'manual',
            'content' => 'Tra dầu xích mỗi 200km.',
            'status' => 'active',
            'created_by' => $manager->id,
            'updated_by' => $manager->id,
        ]);
        $archived = KnowledgeDocument::query()->create([
            'title' => 'Tài liệu cũ',
            'source_type' => 'policy',
            'content' => 'Không còn áp dụng.',
            'status' => 'archived',
            'created_by' => $manager->id,
            'updated_by' => $manager->id,
        ]);

        // Staff không có quyền reindex.
        $this->actingAs($staff, 'sanctum')
            ->postJson('/api/v1/internal/knowledge/reindex')
            ->assertForbidden();

        $this->actingAs($manager, 'sanctum');

        $this->postJson('/api/v1/internal/knowledge/reindex', [])
            ->assertOk()
            ->assertJsonPath('data.documents_matched', 2)
            ->assertJsonPath('data.documents_indexed', 2)
            ->assertJsonPath('data.documents_skipped', 0);

        $chunkCount = KnowledgeChunk::query()->count();
        $this->assertGreaterThanOrEqual(2, $chunkCount);
        $this->assertDatabaseHas('knowledge_chunks', ['document_id' => $faq->id]);
        $this->assertDatabaseHas('knowledge_chunks', ['document_id' => $manual->id]);
        $this->assertSame(0, KnowledgeChunk::query()->where('document_id', $archived->id)->count());

        // force=false và nội dung không đổi → bỏ qua toàn bộ, không gọi embedding.
        Http::fake();
        $this->postJson('/api/v1/internal/knowledge/reindex', ['force' => false])
            ->assertOk()
            ->assertJsonPath('data.documents_matched', 2)
            ->assertJsonPath('data.documents_indexed', 0)
            ->assertJsonPath('data.documents_skipped', 2)
            ->assertJsonPath('data.chunks_created', 0);
        Http::assertNothingSent();

        // Reindex một tài liệu + theo source_type.
        $this->fakeEmbedding();
        $this->postJson('/api/v1/internal/knowledge/reindex', ['document_id' => $faq->id])
            ->assertOk()
            ->assertJsonPath('data.documents_matched', 1)
            ->assertJsonPath('data.documents_indexed', 1);

        $this->postJson('/api/v1/internal/knowledge/reindex', ['source_type' => 'manual'])
            ->assertOk()
            ->assertJsonPath('data.documents_matched', 1)
            ->assertJsonPath('data.documents_indexed', 1);

        // Tài liệu archived không được reindex; document_id không tồn tại → 422.
        $this->postJson('/api/v1/internal/knowledge/reindex', ['document_id' => $archived->id])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('document_id');
        $this->postJson('/api/v1/internal/knowledge/reindex', ['document_id' => 999999])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('document_id');
        $this->postJson('/api/v1/internal/knowledge/reindex', ['source_type' => 'invalid'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('source_type');

        // Thiếu AI_API_KEY → AiServiceException → 502 kèm message, không lộ stack.
        config(['ai.api_key' => '']);
        $this->postJson('/api/v1/internal/knowledge/reindex', ['document_id' => $faq->id])
            ->assertStatus(502)
            ->assertJsonPath('message', fn (string $message): bool => str_contains($message, 'Không thể reindex kho tri thức'));

        // Xóa tài liệu thì chunk bị xóa theo (FK cascade).
        $this->deleteJson("/api/v1/internal/knowledge/documents/{$faq->id}")->assertOk();
        $this->assertSame(0, KnowledgeChunk::query()->where('document_id', $faq->id)->count());
    }

    public function test_unanswered_endpoint_lists_unanswered_and_unhelpful_messages_with_question(): void
    {
        $manager = $this->createUserWithRole(RoleName::Manager, 'mg500');
        $staff = $this->createUserWithRole(RoleName::Staff, 'st500');

        $token = 'guest-token-unanswered';
        $session = ChatSession::query()->create([
            'guest_token' => hash('sha256', $token),
            'status' => 'bot',
            'created_at' => now(),
        ]);

        $createPair = function (string $question, array $botAttributes) use ($session): ChatMessage {
            ChatMessage::query()->create([
                'session_id' => $session->id,
                'sender_type' => 'user',
                'content' => $question,
                'is_unanswered' => false,
                'created_at' => now(),
            ]);

            return ChatMessage::query()->create([
                'session_id' => $session->id,
                'sender_type' => 'bot',
                'content' => $botAttributes['content'] ?? 'Trả lời mặc định',
                'sources' => [],
                'is_unanswered' => $botAttributes['is_unanswered'] ?? false,
                'feedback' => $botAttributes['feedback'] ?? null,
                'created_at' => now(),
            ]);
        };

        $unanswered = $createPair('Câu hỏi chưa có dữ liệu', ['content' => 'Chưa tìm thấy thông tin.', 'is_unanswered' => true]);
        $unhelpful = $createPair('Câu hỏi bị đánh giá sai', ['content' => 'Câu trả lời chưa đúng.']);
        $createPair('Câu trả lời hữu ích', ['content' => 'Đúng rồi.', 'feedback' => 'helpful']);
        $createPair('Câu trả lời bình thường', ['content' => 'Bình thường.']);

        // Đánh giá unhelpful qua API của chủ phiên → xuất hiện ở danh sách chưa trả lời.
        $this->postJson(
            "/api/v1/chat/messages/{$unhelpful->id}/feedback",
            ['feedback' => 'unhelpful'],
            ['X-Chat-Token' => $token],
        )->assertOk();

        $this->getJson('/api/v1/internal/knowledge/unanswered')->assertUnauthorized();

        $this->actingAs($staff, 'sanctum')
            ->getJson('/api/v1/internal/knowledge/unanswered')
            ->assertForbidden();

        $this->actingAs($manager, 'sanctum')
            ->getJson('/api/v1/internal/knowledge/unanswered')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $unhelpful->id)
            ->assertJsonPath('data.0.question', 'Câu hỏi bị đánh giá sai')
            ->assertJsonPath('data.0.feedback', 'unhelpful')
            ->assertJsonPath('data.1.id', $unanswered->id)
            ->assertJsonPath('data.1.question', 'Câu hỏi chưa có dữ liệu')
            ->assertJsonPath('data.1.is_unanswered', true);

        $this->getJson('/api/v1/internal/knowledge/unanswered?feedback=unhelpful')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $unhelpful->id);
    }

    private function fakeEmbedding(): void
    {
        Http::fake([
            '*batchEmbedContents*' => function (Request $request) {
                $requests = $request->data()['requests'] ?? [];

                return Http::response([
                    'embeddings' => array_map(
                        fn (): array => ['values' => $this->vector()],
                        is_array($requests) ? $requests : [],
                    ),
                ]);
            },
        ]);
    }

    /**
     * @return list<float>
     */
    private function vector(): array
    {
        $vector = array_fill(0, 1536, 0.0);
        $vector[0] = 1.0;

        return $vector;
    }

    private function createProduct(): Product
    {
        $category = Category::query()->create(['name' => 'Xe địa hình', 'slug' => 'xe-dia-hinh-knl']);
        $brand = Brand::query()->create(['name' => 'Giant', 'slug' => 'giant-knl']);

        return Product::query()->create([
            'category_id' => $category->id,
            'brand_id' => $brand->id,
            'name' => 'Giant Talon 4',
            'slug' => 'giant-talon-4-knl',
            'description' => 'Xe đạp địa hình khung nhôm.',
            'specs' => [],
            'bike_type' => 'mtb',
            'base_price' => 5900000,
            'status' => 'active',
        ]);
    }

    private function createUserWithRole(RoleName $role, ?string $username = null): User
    {
        $user = User::factory()->create(['username' => $username]);
        $user->assignRole($role->value);

        return $user;
    }
}
