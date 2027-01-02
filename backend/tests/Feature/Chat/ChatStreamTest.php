<?php

namespace Tests\Feature\Chat;

use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Models\Category;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Chat\Models\ChatMessage;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class ChatStreamTest extends TestCase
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

    public function test_stream_endpoint_emits_sse_deltas_and_persists_bot_reply(): void
    {
        $this->fakeAi(streamFails: false);
        $this->seedProductKnowledge();

        $created = $this->postJson('/api/v1/chat/sessions')->assertCreated();
        $sessionId = $created->json('data.id');
        $headers = ['X-Chat-Token' => $created->json('data.token')];

        $response = $this->postJson(
            "/api/v1/chat/sessions/{$sessionId}/messages/stream",
            ['content' => 'Tư vấn xe đạp địa hình dưới 6 triệu'],
            $headers,
        );

        $response->assertOk();
        $this->assertStringContainsString('text/event-stream', (string) $response->headers->get('Content-Type'));

        $content = $response->streamedContent();
        $this->assertStringContainsString("event: user_message\n", $content);
        $this->assertStringContainsString("event: delta\n", $content);
        $this->assertStringContainsString('"delta":"Xin chào"', $content);
        $this->assertStringContainsString('"delta":"! Mình gợi ý Giant Talon 4."', $content);
        $this->assertStringContainsString("event: done\n", $content);
        $this->assertStringContainsString('"sender_type":"bot"', $content);
        $this->assertStringContainsString('"title":"Giant Talon 4"', $content);

        $bot = ChatMessage::query()->where('session_id', $sessionId)->where('sender_type', 'bot')->firstOrFail();
        $this->assertSame('Xin chào! Mình gợi ý Giant Talon 4.', $bot->content);
        $this->assertFalse((bool) $bot->is_unanswered);
        $this->assertCount(1, $bot->sources);

        Http::assertSent(fn (Request $request): bool => str_contains($request->url(), 'streamGenerateContent')
            && str_contains($request->url(), 'alt=sse'));
    }

    public function test_stream_endpoint_falls_back_when_ai_stream_fails(): void
    {
        $this->fakeAi(streamFails: true);
        $this->seedProductKnowledge();

        $created = $this->postJson('/api/v1/chat/sessions')->assertCreated();
        $sessionId = $created->json('data.id');
        $headers = ['X-Chat-Token' => $created->json('data.token')];

        $response = $this->postJson(
            "/api/v1/chat/sessions/{$sessionId}/messages/stream",
            ['content' => 'Tư vấn xe đạp địa hình dưới 6 triệu'],
            $headers,
        );

        $response->assertOk();
        $content = $response->streamedContent();

        $this->assertStringContainsString("event: delta\n", $content);
        $this->assertStringContainsString('Giant Talon 4', $content);
        $this->assertStringContainsString('"is_unanswered":true', $content);

        $bot = ChatMessage::query()->where('session_id', $sessionId)->where('sender_type', 'bot')->firstOrFail();
        $this->assertTrue((bool) $bot->is_unanswered);
        $this->assertStringContainsString('Giant Talon 4', $bot->content);
    }

    private function fakeAi(bool $streamFails = false): void
    {
        $sse = "data: {\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"Xin chào\"}]}}]}\n\n"
            ."data: {\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"! Mình gợi ý Giant Talon 4.\"}]}}]}\n\n";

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
            '*embedContent*' => fn () => Http::response(['embedding' => ['values' => $this->vector(1.0)]]),
            '*streamGenerateContent*' => $streamFails
                ? Http::response(['error' => ['message' => 'upstream error']], 500)
                : Http::response($sse, 200, ['Content-Type' => 'text/event-stream']),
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
