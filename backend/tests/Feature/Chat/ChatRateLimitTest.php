<?php

namespace Tests\Feature\Chat;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Chat\Models\ChatMessage;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ChatRateLimitTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        cache()->flush();

        config([
            // Bỏ cấu hình key để RAG trả lời dự phòng ngay, không gọi mạng thật.
            'ai.api_key' => '',
            'ai.retry_delay_ms' => 0,
            'ai.embedding_batch_delay_ms' => 0,
            'ai.rate_limits.session_create' => 2,
            'ai.rate_limits.handoff' => 2,
            'ai.rate_limits.history' => 2,
            'ai.rate_limits.messages' => 2,
            'ai.rate_limits.stream' => 2,
            'ai.rate_limits.feedback' => 2,
            'ai.rate_limits.reindex' => 2,
            'ai.rate_limits.internal' => 2,
        ]);
    }

    public function test_chat_endpoints_are_throttled_by_dedicated_named_limiters(): void
    {
        // 1. Tạo phiên chat: tối đa 2 lần/phút theo IP khách.
        $first = $this->postJson('/api/v1/chat/sessions')->assertCreated();
        $sessionId = $first->json('data.id');
        $headers = ['X-Chat-Token' => $first->json('data.token')];

        $this->postJson('/api/v1/chat/sessions')->assertCreated();
        $limited = $this->postJson('/api/v1/chat/sessions')->assertStatus(429);
        $limited->assertHeader('Retry-After');
        $limited->assertHeader('X-RateLimit-Limit', '2');

        // 2. Gửi tin nhắn thường.
        for ($i = 0; $i < 2; $i++) {
            $this->postJson("/api/v1/chat/sessions/{$sessionId}/messages", ['content' => "Xin chào {$i}"], $headers)
                ->assertCreated();
        }
        $this->postJson("/api/v1/chat/sessions/{$sessionId}/messages", ['content' => 'Quá giới hạn'], $headers)
            ->assertStatus(429);

        // 3. Stream SSE dùng limiter riêng.
        for ($i = 0; $i < 2; $i++) {
            $this->postJson("/api/v1/chat/sessions/{$sessionId}/messages/stream", ['content' => "Stream {$i}"], $headers)
                ->assertOk();
        }
        $this->postJson("/api/v1/chat/sessions/{$sessionId}/messages/stream", ['content' => 'Quá giới hạn'], $headers)
            ->assertStatus(429);

        // 4. Đọc lịch sử tin nhắn.
        $this->getJson("/api/v1/chat/sessions/{$sessionId}/messages", $headers)->assertOk();
        $this->getJson("/api/v1/chat/sessions/{$sessionId}/messages", $headers)->assertOk();
        $this->getJson("/api/v1/chat/sessions/{$sessionId}/messages", $headers)->assertStatus(429);

        // 5. Feedback.
        $bot = ChatMessage::query()->create([
            'session_id' => $sessionId,
            'sender_type' => 'bot',
            'content' => 'Câu trả lời mẫu',
            'is_unanswered' => false,
            'created_at' => now(),
        ]);

        $this->postJson("/api/v1/chat/messages/{$bot->id}/feedback", ['feedback' => 'helpful'], $headers)->assertOk();
        $this->postJson("/api/v1/chat/messages/{$bot->id}/feedback", ['feedback' => 'unhelpful'], $headers)->assertOk();
        $this->postJson("/api/v1/chat/messages/{$bot->id}/feedback", ['feedback' => 'helpful'], $headers)->assertStatus(429);

        // 6. Handoff.
        $this->postJson("/api/v1/chat/sessions/{$sessionId}/handoff", [], $headers)->assertOk();
        $this->postJson("/api/v1/chat/sessions/{$sessionId}/handoff", [], $headers)->assertUnprocessable();
        $this->postJson("/api/v1/chat/sessions/{$sessionId}/handoff", [], $headers)->assertStatus(429);
    }

    public function test_guest_tokens_are_throttled_independently_and_internal_endpoints_are_limited_per_staff_user(): void
    {
        config(['ai.rate_limits.session_create' => 5, 'ai.rate_limits.messages' => 1]);
        cache()->flush();

        $first = $this->postJson('/api/v1/chat/sessions')->assertCreated();
        $firstId = $first->json('data.id');
        $firstHeaders = ['X-Chat-Token' => $first->json('data.token')];

        $second = $this->postJson('/api/v1/chat/sessions')->assertCreated();
        $secondId = $second->json('data.id');
        $secondHeaders = ['X-Chat-Token' => $second->json('data.token')];

        // Khách A hết lượt nhưng khách B (token khác) vẫn gửi được.
        $this->postJson("/api/v1/chat/sessions/{$firstId}/messages", ['content' => 'Tin 1'], $firstHeaders)->assertCreated();
        $this->postJson("/api/v1/chat/sessions/{$firstId}/messages", ['content' => 'Tin 2'], $firstHeaders)->assertStatus(429);
        $this->postJson("/api/v1/chat/sessions/{$secondId}/messages", ['content' => 'Tin 1'], $secondHeaders)->assertCreated();

        // Internal API giới hạn theo tài khoản nhân viên.
        $this->seed(RoleSeeder::class);
        $manager = $this->createUserWithRole(RoleName::Manager, 'mg500');

        $this->actingAs($manager, 'sanctum');
        $this->getJson('/api/v1/internal/knowledge/unanswered')->assertOk();
        $this->getJson('/api/v1/internal/knowledge/unanswered')->assertOk();
        $this->getJson('/api/v1/internal/knowledge/unanswered')->assertStatus(429);

        $other = $this->createUserWithRole(RoleName::Manager, 'mg501');
        $this->actingAs($other, 'sanctum');
        $this->getJson('/api/v1/internal/knowledge/unanswered')->assertOk();
    }

    private function createUserWithRole(RoleName $role, ?string $prefix = null): User
    {
        $user = User::factory()->create(array_filter([
            'email' => $prefix !== null ? $prefix.'@example.com' : null,
        ]));
        $user->assignRole($role->value);

        return $user;
    }
}
