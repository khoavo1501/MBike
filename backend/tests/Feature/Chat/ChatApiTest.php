<?php

namespace Tests\Feature\Chat;

use App\Models\User;
use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Models\Category;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Chat\Models\ChatMessage;
use App\Modules\Chat\Models\ChatSession;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ChatApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'ai.api_key' => 'test-key',
            'ai.chat_model' => 'gemini-test',
            'ai.embedding_model' => 'embedding-test',
            'ai.embedding_dimensions' => 1536,
            'ai.retry_delay_ms' => 0,
            'ai.embedding_batch_delay_ms' => 0,
            'ai.chat.top_k' => 5,
            'ai.chat.min_score' => 0.15,
            'ai.chat.history_limit' => 8,
        ]);
    }

    public function test_guest_can_create_session_chat_and_read_history(): void
    {
        $this->fakeAi();
        $this->seedProductKnowledge();

        $sessionResponse = $this->postJson('/api/v1/chat/sessions')->assertCreated();
        $sessionId = $sessionResponse->json('data.id');
        $token = $sessionResponse->json('data.token');

        $sessionResponse->assertJsonPath('data.status', 'bot');
        $this->assertIsString($token);
        $this->assertSame(64, strlen($token));
        $this->assertDatabaseHas('chat_sessions', [
            'id' => $sessionId,
            'user_id' => null,
            'guest_token' => hash('sha256', $token),
            'status' => 'bot',
        ]);
        $this->assertDatabaseMissing('chat_sessions', ['guest_token' => $token]);

        $this->postJson(
            "/api/v1/chat/sessions/{$sessionId}/messages",
            ['content' => 'Tư vấn xe đạp địa hình dưới 6 triệu'],
            ['X-Chat-Token' => $token],
        )
            ->assertCreated()
            ->assertJsonPath('data.user_message.sender_type', 'user')
            ->assertJsonPath('data.user_message.content', 'Tư vấn xe đạp địa hình dưới 6 triệu')
            ->assertJsonPath('data.reply.sender_type', 'bot')
            ->assertJsonPath('data.reply.content', 'Mình gợi ý Giant Talon 4 giá 5.900.000₫.')
            ->assertJsonPath('data.reply.is_unanswered', false)
            ->assertJsonPath('data.reply.sources.0.title', 'Giant Talon 4')
            ->assertJsonPath('data.reply.sources.0.source_type', 'product')
            ->assertJsonPath('data.reply.sources.0.slug', 'giant-talon-4')
            ->assertJsonPath('data.reply.sources.0.product_id', Product::query()->where('slug', 'giant-talon-4')->value('id'));

        $this->getJson("/api/v1/chat/sessions/{$sessionId}/messages", ['X-Chat-Token' => $token])
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.sender_type', 'user')
            ->assertJsonPath('data.1.sender_type', 'bot')
            ->assertJsonMissingPath('data.1.token');
    }

    public function test_authenticated_user_owns_session_and_other_users_cannot_access_it(): void
    {
        $this->fakeAi();
        $this->seedProductKnowledge();

        $owner = User::factory()->create();
        $other = User::factory()->create();

        Sanctum::actingAs($owner);

        $created = $this->postJson('/api/v1/chat/sessions')->assertCreated();
        $created->assertJsonMissingPath('data.token');
        $sessionId = $created->json('data.id');

        $this->assertDatabaseHas('chat_sessions', [
            'id' => $sessionId,
            'user_id' => $owner->id,
            'guest_token' => null,
        ]);

        $this->postJson("/api/v1/chat/sessions/{$sessionId}/messages", ['content' => 'Tư vấn xe đạp địa hình'])
            ->assertCreated()
            ->assertJsonPath('data.reply.sender_type', 'bot');

        $this->getJson("/api/v1/chat/sessions/{$sessionId}/messages")
            ->assertOk()
            ->assertJsonCount(2, 'data');

        Sanctum::actingAs($other);

        $this->getJson("/api/v1/chat/sessions/{$sessionId}/messages")->assertForbidden();
        $this->postJson("/api/v1/chat/sessions/{$sessionId}/messages", ['content' => 'Tư vấn xe đạp địa hình'])
            ->assertForbidden();
    }

    public function test_session_guards_token_not_found_and_closed_session(): void
    {
        $created = $this->postJson('/api/v1/chat/sessions')->assertCreated();
        $sessionId = $created->json('data.id');
        $token = $created->json('data.token');

        $this->getJson("/api/v1/chat/sessions/{$sessionId}/messages")->assertForbidden();
        $this->getJson("/api/v1/chat/sessions/{$sessionId}/messages", ['X-Chat-Token' => 'sai-token'])->assertForbidden();
        $this->getJson("/api/v1/chat/sessions/{$sessionId}/messages", ['X-Chat-Token' => $token])->assertOk()->assertJsonCount(0, 'data');
        $this->getJson('/api/v1/chat/sessions/999999/messages', ['X-Chat-Token' => $token])->assertNotFound();

        ChatSession::query()->whereKey($sessionId)->update(['status' => 'closed']);

        $this->postJson(
            "/api/v1/chat/sessions/{$sessionId}/messages",
            ['content' => 'Tư vấn xe đạp địa hình'],
            ['X-Chat-Token' => $token],
        )
            ->assertUnprocessable()
            ->assertJsonValidationErrors('session');
    }

    public function test_message_content_is_validated(): void
    {
        $created = $this->postJson('/api/v1/chat/sessions')->assertCreated();
        $sessionId = $created->json('data.id');
        $headers = ['X-Chat-Token' => $created->json('data.token')];

        $this->postJson("/api/v1/chat/sessions/{$sessionId}/messages", [], $headers)
            ->assertUnprocessable()
            ->assertJsonValidationErrors('content');

        $this->postJson("/api/v1/chat/sessions/{$sessionId}/messages", ['content' => '   '], $headers)
            ->assertUnprocessable()
            ->assertJsonValidationErrors('content');

        $this->postJson("/api/v1/chat/sessions/{$sessionId}/messages", ['content' => str_repeat('a', 2001)], $headers)
            ->assertUnprocessable()
            ->assertJsonValidationErrors('content');

        $this->assertSame(0, ChatMessage::query()->count());
    }

    public function test_falls_back_to_retrieved_snippets_when_llm_fails(): void
    {
        $this->fakeAi(chatFails: true);
        $this->seedProductKnowledge();

        $created = $this->postJson('/api/v1/chat/sessions')->assertCreated();
        $sessionId = $created->json('data.id');
        $headers = ['X-Chat-Token' => $created->json('data.token')];

        $response = $this->postJson(
            "/api/v1/chat/sessions/{$sessionId}/messages",
            ['content' => 'Tư vấn xe đạp địa hình dưới 6 triệu'],
            $headers,
        )
            ->assertCreated()
            ->assertJsonPath('data.reply.is_unanswered', true)
            ->assertJsonPath('data.reply.sources.0.title', 'Giant Talon 4');

        $this->assertStringContainsString('Giant Talon 4', $response->json('data.reply.content'));
        $this->assertStringContainsString('5.900.000₫', $response->json('data.reply.content'));
    }

    public function test_answers_honestly_when_no_knowledge_chunk_is_relevant(): void
    {
        $this->fakeAi();
        $this->seedProductKnowledge();

        $created = $this->postJson('/api/v1/chat/sessions')->assertCreated();
        $sessionId = $created->json('data.id');
        $headers = ['X-Chat-Token' => $created->json('data.token')];

        $response = $this->postJson(
            "/api/v1/chat/sessions/{$sessionId}/messages",
            ['content' => 'Thời tiết hôm nay thế nào?'],
            $headers,
        )
            ->assertCreated()
            ->assertJsonPath('data.reply.is_unanswered', true)
            ->assertJsonPath('data.reply.sources', []);

        $this->assertStringContainsString('chưa tìm thấy thông tin', $response->json('data.reply.content'));
        Http::assertNotSent(fn (Request $request): bool => str_contains($request->url(), 'generateContent'));
    }

    public function test_conversation_history_is_passed_to_the_llm(): void
    {
        $this->fakeAi();
        $this->seedProductKnowledge();

        $created = $this->postJson('/api/v1/chat/sessions')->assertCreated();
        $sessionId = $created->json('data.id');
        $headers = ['X-Chat-Token' => $created->json('data.token')];

        $this->postJson("/api/v1/chat/sessions/{$sessionId}/messages", ['content' => 'Tư vấn xe đạp địa hình'], $headers)
            ->assertCreated();
        $this->postJson("/api/v1/chat/sessions/{$sessionId}/messages", ['content' => 'Xe đó giá bao nhiêu?'], $headers)
            ->assertCreated();

        $this->assertSame(4, ChatMessage::query()->where('session_id', $sessionId)->count());

        Http::assertSent(function (Request $request): bool {
            if (! str_contains($request->url(), 'generateContent')) {
                return false;
            }

            $data = $request->data();
            $contents = $data['contents'] ?? [];

            return count($contents) === 3
                && ($data['system_instruction']['parts'][0]['text'] ?? '') !== ''
                && ($contents[0]['role'] ?? null) === 'user'
                && ($contents[1]['role'] ?? null) === 'model'
                && ($contents[2]['role'] ?? null) === 'user'
                && str_contains($contents[2]['parts'][0]['text'] ?? '', 'NGỮ CẢNH')
                && str_contains($contents[2]['parts'][0]['text'] ?? '', 'Xe đó giá bao nhiêu?');
        });
    }

    private function fakeAi(bool $chatFails = false, string $answer = 'Mình gợi ý Giant Talon 4 giá 5.900.000₫.'): void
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
            '*embedContent*' => function (Request $request) {
                $text = mb_strtolower((string) ($request->data()['content']['parts'][0]['text'] ?? ''));
                $index = str_contains($text, 'thời tiết') ? 1 : 0;

                return Http::response(['embedding' => ['values' => $this->vector(1.0, $index)]]);
            },
            '*generateContent*' => $chatFails
                ? Http::response(['error' => ['message' => 'upstream error']], 500)
                : Http::response([
                    'candidates' => [[
                        'content' => ['parts' => [['text' => $answer]]],
                    ]],
                ]),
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

    private function seedProductKnowledge(): void
    {
        $category = Category::query()->firstOrCreate(['slug' => 'xe-dia-hinh'], ['name' => 'Xe địa hình']);
        $brand = Brand::query()->firstOrCreate(['slug' => 'giant'], ['name' => 'Giant']);

        $product = Product::query()->create([
            'category_id' => $category->id,
            'brand_id' => $brand->id,
            'name' => 'Giant Talon 4',
            'slug' => 'giant-talon-4',
            'description' => 'Xe đạp địa hình khung nhôm, phanh đĩa.',
            'specs' => ['Khung' => 'ALUXX'],
            'bike_type' => 'mtb',
            'base_price' => 5900000,
            'status' => 'active',
        ]);

        ProductVariant::query()->create([
            'product_id' => $product->id,
            'sku' => 'TALON4-M-BLK',
            'frame_size' => 'M',
            'color' => 'Đen',
            'price' => 6200000,
            'sale_price' => 5900000,
        ]);

        $this->artisan('knowledge:sync-products')->assertSuccessful();
    }
}
