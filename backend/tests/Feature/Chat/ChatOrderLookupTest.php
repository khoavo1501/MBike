<?php

namespace Tests\Feature\Chat;

use App\Models\User;
use App\Modules\Chat\Services\OrderLookupService;
use App\Modules\Order\Models\Order;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Tests\TestCase;

class ChatOrderLookupTest extends TestCase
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
        ]);

        Http::fake();
    }

    public function test_signed_in_customer_lists_latest_orders_without_calling_the_llm(): void
    {
        $user = User::factory()->create();
        $this->createOrder($user, [
            'order_code' => 'MB-260102100000-AAAAAA',
            'status' => 'shipping',
            'payment_status' => 'paid',
            'grand_total' => 5900000,
        ]);
        $this->createOrder($user, [
            'order_code' => 'MB-260101090000-BBBBBB',
            'status' => 'pending',
            'payment_status' => 'unpaid',
            'grand_total' => 1200000,
        ]);

        $this->actingAs($user, 'sanctum');
        $sessionId = $this->postJson('/api/v1/chat/sessions')->assertCreated()->json('data.id');

        $response = $this->postJson("/api/v1/chat/sessions/{$sessionId}/messages", [
            'content' => 'Kiểm tra đơn hàng của tôi',
        ])->assertCreated();

        $reply = (string) $response->json('data.reply.content');

        $this->assertStringContainsString('MB-260102100000-AAAAAA', $reply);
        $this->assertStringContainsString('Đang giao hàng', $reply);
        $this->assertStringContainsString('Đã thanh toán', $reply);
        $this->assertStringContainsString('5.900.000₫', $reply);
        $this->assertStringContainsString('MB-260101090000-BBBBBB', $reply);
        $this->assertStringContainsString('Chưa thanh toán', $reply);
        $this->assertFalse((bool) $response->json('data.reply.is_unanswered'));
        $this->assertSame([], $response->json('data.reply.sources'));
        $this->assertSame('bot', $response->json('data.reply.sender_type'));

        Http::assertNothingSent();
    }

    public function test_signed_in_customer_can_lookup_order_detail_by_code_over_stream(): void
    {
        $user = User::factory()->create();
        $this->createOrder($user, [
            'order_code' => 'MB-260102100000-CCCCCC',
            'status' => 'shipping',
            'payment_status' => 'paid',
            'payment_method' => 'cod',
            'grand_total' => 6200000,
            'carrier' => 'GHN',
            'tracking_code' => 'GHN123456',
        ]);

        $this->actingAs($user, 'sanctum');
        $created = $this->postJson('/api/v1/chat/sessions')->assertCreated();
        $sessionId = $created->json('data.id');

        $response = $this->postJson("/api/v1/chat/sessions/{$sessionId}/messages/stream", [
            'content' => 'Đơn MB-260102100000-CCCCCC tới đâu rồi?',
        ]);

        $response->assertOk();
        $sse = $response->streamedContent();

        $this->assertStringContainsString("event: delta\n", $sse);
        $this->assertStringContainsString('Đơn hàng MB-260102100000-CCCCCC', $sse);
        $this->assertStringContainsString('Đang giao hàng', $sse);
        $this->assertStringContainsString('Thanh toán khi nhận hàng (COD)', $sse);
        $this->assertStringContainsString('6.200.000₫', $sse);
        $this->assertStringContainsString('GHN - GHN123456', $sse);
        $this->assertStringContainsString('"is_unanswered":false', $sse);

        Http::assertNothingSent();
    }

    public function test_customer_cannot_see_another_users_order(): void
    {
        $other = User::factory()->create();
        $this->createOrder($other, [
            'order_code' => 'MB-260102100000-DDDDDD',
            'status' => 'completed',
            'grand_total' => 9990000,
            'receiver_name' => 'Người Khác',
            'receiver_phone' => '0999888777',
        ]);

        $customer = User::factory()->create();
        $this->actingAs($customer, 'sanctum');
        $created = $this->postJson('/api/v1/chat/sessions')->assertCreated();
        $sessionId = $created->json('data.id');

        $response = $this->postJson("/api/v1/chat/sessions/{$sessionId}/messages", [
            'content' => 'Kiểm tra đơn MB-260102100000-DDDDDD giúp mình',
        ])->assertCreated();

        $reply = (string) $response->json('data.reply.content');

        $this->assertStringContainsString('không tìm thấy đơn hàng', $reply);
        $this->assertStringNotContainsString('Hoàn thành', $reply);
        $this->assertStringNotContainsString('9.990.000', $reply);
        $this->assertStringNotContainsString('Người Khác', $reply);
        $this->assertStringNotContainsString('0999888777', $reply);
    }

    public function test_guest_asking_about_orders_is_asked_to_sign_in(): void
    {
        $owner = User::factory()->create();
        $this->createOrder($owner, [
            'order_code' => 'MB-260102100000-EEEEEE',
            'status' => 'shipping',
            'grand_total' => 4500000,
        ]);

        $created = $this->postJson('/api/v1/chat/sessions')->assertCreated();
        $sessionId = $created->json('data.id');
        $headers = ['X-Chat-Token' => $created->json('data.token')];

        $response = $this->postJson("/api/v1/chat/sessions/{$sessionId}/messages", [
            'content' => 'Kiểm tra đơn MB-260102100000-EEEEEE của tôi',
        ], $headers)->assertCreated();

        $reply = (string) $response->json('data.reply.content');

        $this->assertStringContainsString('đăng nhập', $reply);
        $this->assertStringNotContainsString('Đang giao hàng', $reply);
        $this->assertStringNotContainsString('4.500.000', $reply);
        Http::assertNothingSent();
    }

    public function test_order_intent_detection_avoids_policy_and_product_questions(): void
    {
        $lookup = app(OrderLookupService::class);

        $this->assertTrue($lookup->detectIntent('Kiểm tra đơn hàng của tôi'));
        $this->assertTrue($lookup->detectIntent('Đơn hàng của mình đang ở đâu?'));
        $this->assertTrue($lookup->detectIntent('MB-260102100000-AAAAAA'));
        $this->assertTrue($lookup->detectIntent('What is my order status?'));

        $this->assertFalse($lookup->detectIntent('Tư vấn xe đạp địa hình dưới 6 triệu'));
        $this->assertFalse($lookup->detectIntent('Chính sách bảo hành đơn hàng thế nào?'));
        $this->assertFalse($lookup->detectIntent('Mình muốn mua xe đạp thành phố cho người mới'));
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    private function createOrder(User $user, array $attributes = []): Order
    {
        return Order::query()->create(array_merge([
            'order_code' => 'MB-260102100000-'.strtoupper(Str::random(6)),
            'channel' => 'online',
            'user_id' => $user->id,
            'status' => 'pending',
            'payment_status' => 'unpaid',
            'receiver_name' => 'Nguyễn Văn A',
            'receiver_phone' => '0900000001',
            'shipping_address' => 'Hà Nội',
            'subtotal' => 1000000,
            'shipping_fee' => 0,
            'discount_total' => 0,
            'grand_total' => 1000000,
        ], $attributes));
    }
}
