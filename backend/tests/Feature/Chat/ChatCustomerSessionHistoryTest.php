<?php

namespace Tests\Feature\Chat;

use App\Models\User;
use App\Modules\Chat\Models\ChatMessage;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ChatCustomerSessionHistoryTest extends TestCase
{
    use RefreshDatabase;

    public function test_guest_cannot_list_chat_sessions(): void
    {
        $this->getJson('/api/v1/chat/sessions')->assertUnauthorized();
    }

    public function test_customer_sees_only_own_non_empty_sessions_with_latest_message(): void
    {
        $owner = User::factory()->create();
        $other = User::factory()->create();

        Sanctum::actingAs($owner);
        $firstId = $this->postJson('/api/v1/chat/sessions')->assertCreated()->json('data.id');
        $emptyId = $this->postJson('/api/v1/chat/sessions')->assertCreated()->json('data.id');
        $secondId = $this->postJson('/api/v1/chat/sessions')->assertCreated()->json('data.id');

        ChatMessage::query()->create([
            'session_id' => $firstId,
            'sender_type' => 'user',
            'content' => 'Câu hỏi đầu tiên',
            'is_unanswered' => false,
            'created_at' => now()->subMinutes(5),
        ]);
        ChatMessage::query()->create([
            'session_id' => $secondId,
            'sender_type' => 'user',
            'content' => 'Câu hỏi thứ hai',
            'is_unanswered' => false,
            'created_at' => now()->subMinutes(2),
        ]);
        ChatMessage::query()->create([
            'session_id' => $secondId,
            'sender_type' => 'bot',
            'content' => 'Câu trả lời thứ hai',
            'sources' => [],
            'is_unanswered' => false,
            'created_at' => now()->subMinute(),
        ]);

        Sanctum::actingAs($other);
        $otherId = $this->postJson('/api/v1/chat/sessions')->assertCreated()->json('data.id');
        ChatMessage::query()->create([
            'session_id' => $otherId,
            'sender_type' => 'user',
            'content' => 'Không được lộ',
            'is_unanswered' => false,
            'created_at' => now(),
        ]);

        // Phiên khách vãng lai cũng không được lộ.
        $guest = $this->postJson('/api/v1/chat/sessions')->assertCreated();
        ChatMessage::query()->create([
            'session_id' => $guest->json('data.id'),
            'sender_type' => 'user',
            'content' => 'Khách vãng lai',
            'is_unanswered' => false,
            'created_at' => now(),
        ]);

        Sanctum::actingAs($owner);
        $response = $this->getJson('/api/v1/chat/sessions')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $secondId)
            ->assertJsonPath('data.0.status', 'bot')
            ->assertJsonPath('data.0.last_message.content', 'Câu trả lời thứ hai')
            ->assertJsonPath('data.0.last_message.sender_type', 'bot')
            ->assertJsonPath('data.1.id', $firstId)
            ->assertJsonPath('data.1.last_message.content', 'Câu hỏi đầu tiên')
            ->assertJsonMissingPath('data.0.token');

        $this->assertNotContains($secondId, [$emptyId, $otherId, $guest->json('data.id')]);
        $this->assertSame(2, $response->json('meta.total'));
    }

    public function test_customer_session_history_supports_pagination_and_validation(): void
    {
        $owner = User::factory()->create();
        Sanctum::actingAs($owner);

        foreach (range(1, 3) as $index) {
            $sessionId = $this->postJson('/api/v1/chat/sessions')->assertCreated()->json('data.id');
            ChatMessage::query()->create([
                'session_id' => $sessionId,
                'sender_type' => 'user',
                'content' => "Tin nhắn {$index}",
                'is_unanswered' => false,
                'created_at' => now()->subMinutes(4 - $index),
            ]);
        }

        $this->getJson('/api/v1/chat/sessions?per_page=2')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.total', 3)
            ->assertJsonPath('meta.per_page', 2);

        $this->getJson('/api/v1/chat/sessions?per_page=100')->assertUnprocessable();
    }
}
