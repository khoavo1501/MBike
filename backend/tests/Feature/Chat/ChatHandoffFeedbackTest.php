<?php

namespace Tests\Feature\Chat;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Chat\Models\ChatMessage;
use App\Modules\Chat\Models\ChatSession;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ChatHandoffFeedbackTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
    }

    public function test_guest_can_request_handoff_and_guards_are_enforced(): void
    {
        $created = $this->postJson('/api/v1/chat/sessions')->assertCreated();
        $sessionId = $created->json('data.id');
        $headers = ['X-Chat-Token' => $created->json('data.token')];

        $this->postJson("/api/v1/chat/sessions/{$sessionId}/handoff", ['reason' => 'Cần tư vấn thêm'], $headers)
            ->assertOk()
            ->assertJsonPath('data.status', 'waiting_staff')
            ->assertJsonPath('data.handoff_reason', 'Cần tư vấn thêm')
            ->assertJsonPath('data.assigned_staff_id', null);

        $this->assertDatabaseHas('chat_sessions', [
            'id' => $sessionId,
            'status' => 'waiting_staff',
            'handoff_reason' => 'Cần tư vấn thêm',
        ]);
        $this->assertNotNull(ChatSession::query()->findOrFail($sessionId)->handoff_at);

        // Không có token / sai token → 403, không tồn tại → 404.
        $this->postJson("/api/v1/chat/sessions/{$sessionId}/handoff")->assertForbidden();
        $this->postJson("/api/v1/chat/sessions/{$sessionId}/handoff", [], ['X-Chat-Token' => 'sai-token'])->assertForbidden();
        $this->postJson('/api/v1/chat/sessions/999999/handoff', [], $headers)->assertNotFound();

        // Đã chuyển nhân viên rồi thì không handoff lại.
        $this->postJson("/api/v1/chat/sessions/{$sessionId}/handoff", [], $headers)
            ->assertUnprocessable()
            ->assertJsonValidationErrors('session');

        // Lý do quá 255 ký tự bị validate.
        $other = $this->postJson('/api/v1/chat/sessions')->assertCreated();
        $this->postJson(
            "/api/v1/chat/sessions/{$other->json('data.id')}/handoff",
            ['reason' => str_repeat('a', 256)],
            ['X-Chat-Token' => $other->json('data.token')],
        )->assertUnprocessable()->assertJsonValidationErrors('reason');

        // Phiên đã đóng không handoff được.
        ChatSession::query()->whereKey($sessionId)->update(['status' => 'closed']);
        $closed = $this->postJson('/api/v1/chat/sessions')->assertCreated();
        ChatSession::query()->whereKey($closed->json('data.id'))->update(['status' => 'closed']);

        $this->postJson(
            "/api/v1/chat/sessions/{$closed->json('data.id')}/handoff",
            [],
            ['X-Chat-Token' => $closed->json('data.token')],
        )->assertUnprocessable()->assertJsonValidationErrors('session');
    }

    public function test_authenticated_owner_can_handoff_own_session_only(): void
    {
        $owner = User::factory()->create();
        $other = User::factory()->create();

        Sanctum::actingAs($owner);
        $sessionId = $this->postJson('/api/v1/chat/sessions')->assertCreated()->json('data.id');

        $this->postJson("/api/v1/chat/sessions/{$sessionId}/handoff")->assertOk()
            ->assertJsonPath('data.status', 'waiting_staff');

        $secondSessionId = $this->postJson('/api/v1/chat/sessions')->assertCreated()->json('data.id');

        Sanctum::actingAs($other);
        $this->postJson("/api/v1/chat/sessions/{$secondSessionId}/handoff")->assertForbidden();
    }

    public function test_messages_after_handoff_are_saved_without_bot_reply(): void
    {
        Http::fake();
        $staff = $this->createUserWithRole(RoleName::Staff, 'st300');

        $created = $this->postJson('/api/v1/chat/sessions')->assertCreated();
        $sessionId = $created->json('data.id');
        $headers = ['X-Chat-Token' => $created->json('data.token')];

        // waiting_staff: khách gửi thêm tin vẫn được lưu nhưng bot không trả lời.
        $this->postJson("/api/v1/chat/sessions/{$sessionId}/handoff", [], $headers)
            ->assertOk()
            ->assertJsonPath('data.status', 'waiting_staff');

        $this->postJson(
            "/api/v1/chat/sessions/{$sessionId}/messages",
            ['content' => 'Mình cần nhân viên hỗ trợ.'],
            $headers,
        )
            ->assertCreated()
            ->assertJsonPath('data.user_message.sender_type', 'user')
            ->assertJsonPath('data.user_message.content', 'Mình cần nhân viên hỗ trợ.')
            ->assertJsonPath('data.reply', null);

        // with_staff: nhân viên đã nhận phiên, khách nhắn tiếp cũng không gọi bot.
        Sanctum::actingAs($staff);
        $this->postJson("/api/v1/internal/chat/sessions/{$sessionId}/accept")
            ->assertOk()
            ->assertJsonPath('data.status', 'with_staff');

        $this->postJson(
            "/api/v1/chat/sessions/{$sessionId}/messages",
            ['content' => 'Mình gửi thêm thông tin.'],
            $headers,
        )
            ->assertCreated()
            ->assertJsonPath('data.user_message.content', 'Mình gửi thêm thông tin.')
            ->assertJsonPath('data.reply', null);

        $this->assertSame(2, ChatMessage::query()
            ->where('session_id', $sessionId)
            ->where('sender_type', 'user')
            ->count());
        $this->assertSame(0, ChatMessage::query()
            ->where('session_id', $sessionId)
            ->where('sender_type', 'bot')
            ->count());

        // Không có request nào gọi tới Gemini/embedding.
        Http::assertNothingSent();
    }

    public function test_owner_can_send_feedback_on_bot_message_with_guards(): void
    {
        $token = 'guest-token-for-feedback';
        $session = ChatSession::query()->create([
            'guest_token' => hash('sha256', $token),
            'status' => 'bot',
            'created_at' => now(),
        ]);
        $userMessage = ChatMessage::query()->create([
            'session_id' => $session->id,
            'sender_type' => 'user',
            'content' => 'Xe địa hình dưới 6 triệu?',
            'is_unanswered' => false,
            'created_at' => now(),
        ]);
        $botMessage = ChatMessage::query()->create([
            'session_id' => $session->id,
            'sender_type' => 'bot',
            'content' => 'Mình gợi ý Giant Talon 4.',
            'sources' => [],
            'is_unanswered' => false,
            'created_at' => now(),
        ]);
        $headers = ['X-Chat-Token' => $token];

        $this->postJson("/api/v1/chat/messages/{$botMessage->id}/feedback", ['feedback' => 'helpful'], $headers)
            ->assertOk()
            ->assertJsonPath('data.id', $botMessage->id)
            ->assertJsonPath('data.feedback', 'helpful');
        $this->assertDatabaseHas('chat_messages', ['id' => $botMessage->id, 'feedback' => 'helpful']);

        $this->postJson("/api/v1/chat/messages/{$botMessage->id}/feedback", ['feedback' => 'unhelpful'], $headers)
            ->assertOk()
            ->assertJsonPath('data.feedback', 'unhelpful');
        $this->assertDatabaseHas('chat_messages', ['id' => $botMessage->id, 'feedback' => 'unhelpful']);

        // Chỉ đánh giá được tin nhắn của bot.
        $this->postJson("/api/v1/chat/messages/{$userMessage->id}/feedback", ['feedback' => 'helpful'], $headers)
            ->assertUnprocessable()
            ->assertJsonValidationErrors('message');

        // Giá trị feedback không hợp lệ / thiếu.
        $this->postJson("/api/v1/chat/messages/{$botMessage->id}/feedback", ['feedback' => 'bad'], $headers)
            ->assertUnprocessable()
            ->assertJsonValidationErrors('feedback');
        $this->postJson("/api/v1/chat/messages/{$botMessage->id}/feedback", [], $headers)
            ->assertUnprocessable()
            ->assertJsonValidationErrors('feedback');

        // Sai token, không có token, không tồn tại.
        $this->postJson("/api/v1/chat/messages/{$botMessage->id}/feedback", ['feedback' => 'helpful'], ['X-Chat-Token' => 'sai'])
            ->assertForbidden();
        $this->postJson("/api/v1/chat/messages/{$botMessage->id}/feedback", ['feedback' => 'helpful'])
            ->assertForbidden();
        $this->postJson('/api/v1/chat/messages/999999/feedback', ['feedback' => 'helpful'], $headers)
            ->assertNotFound();

        // Chủ phiên đã đăng nhập cũng đánh giá được; người khác thì không.
        $owner = User::factory()->create();
        $other = User::factory()->create();
        $userSession = ChatSession::query()->create([
            'user_id' => $owner->id,
            'status' => 'bot',
            'created_at' => now(),
        ]);
        $userBotMessage = ChatMessage::query()->create([
            'session_id' => $userSession->id,
            'sender_type' => 'bot',
            'content' => 'Câu trả lời.',
            'is_unanswered' => false,
            'created_at' => now(),
        ]);

        Sanctum::actingAs($other);
        $this->postJson("/api/v1/chat/messages/{$userBotMessage->id}/feedback", ['feedback' => 'helpful'])
            ->assertForbidden();

        Sanctum::actingAs($owner);
        $this->postJson("/api/v1/chat/messages/{$userBotMessage->id}/feedback", ['feedback' => 'helpful'])
            ->assertOk()
            ->assertJsonPath('data.feedback', 'helpful');
    }

    public function test_staff_queue_accept_message_and_close_flow(): void
    {
        $staff = $this->createUserWithRole(RoleName::Staff, 'st100');
        $otherStaff = $this->createUserWithRole(RoleName::Staff, 'st101');
        $manager = $this->createUserWithRole(RoleName::Manager, 'mg100');
        $customer = $this->createUserWithRole(RoleName::Customer);

        $earlier = ChatSession::query()->create([
            'status' => 'waiting_staff',
            'handoff_reason' => 'Cần người thật',
            'handoff_at' => now()->subMinutes(5),
            'created_at' => now()->subMinutes(10),
        ]);
        $later = ChatSession::query()->create([
            'status' => 'waiting_staff',
            'handoff_at' => now()->subMinute(),
            'created_at' => now()->subMinutes(5),
        ]);
        $botSession = ChatSession::query()->create([
            'status' => 'bot',
            'created_at' => now(),
        ]);

        ChatMessage::query()->create([
            'session_id' => $earlier->id,
            'sender_type' => 'user',
            'content' => 'Xin chào, cần hỗ trợ',
            'is_unanswered' => false,
            'created_at' => now(),
        ]);

        // Khách không được vào cổng nội bộ; chưa đăng nhập → 401.
        $this->getJson('/api/v1/internal/chat/queue')->assertUnauthorized();
        Sanctum::actingAs($customer);
        $this->getJson('/api/v1/internal/chat/queue')->assertForbidden();

        Sanctum::actingAs($staff);
        $this->getJson('/api/v1/internal/chat/queue')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $earlier->id)
            ->assertJsonPath('data.0.handoff_reason', 'Cần người thật')
            ->assertJsonPath('data.0.messages.0.content', 'Xin chào, cần hỗ trợ')
            ->assertJsonPath('data.0.assigned_staff_id', null)
            ->assertJsonPath('data.1.id', $later->id);

        // Nhận phiên đang chờ.
        $this->postJson("/api/v1/internal/chat/sessions/{$earlier->id}/accept")
            ->assertOk()
            ->assertJsonPath('data.status', 'with_staff')
            ->assertJsonPath('data.assigned_staff_id', $staff->id)
            ->assertJsonCount(1, 'data.messages');

        // Đã nhận rồi / phiên của bot thì 409.
        $this->postJson("/api/v1/internal/chat/sessions/{$earlier->id}/accept")->assertStatus(409);
        $this->postJson("/api/v1/internal/chat/sessions/{$botSession->id}/accept")->assertStatus(409);

        // Nhân viên khác không được gửi tin/đóng thay.
        Sanctum::actingAs($otherStaff);
        $this->postJson("/api/v1/internal/chat/sessions/{$earlier->id}/messages", ['content' => 'Chen ngang'])
            ->assertForbidden();
        $this->postJson("/api/v1/internal/chat/sessions/{$earlier->id}/close")->assertForbidden();

        Sanctum::actingAs($staff);
        $this->postJson("/api/v1/internal/chat/sessions/{$earlier->id}/messages", ['content' => '   '])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('content');
        $this->postJson("/api/v1/internal/chat/sessions/{$earlier->id}/messages", ['content' => 'Xin chào, mình hỗ trợ đây.'])
            ->assertCreated()
            ->assertJsonPath('data.sender_type', 'staff')
            ->assertJsonPath('data.sender_id', $staff->id)
            ->assertJsonPath('data.content', 'Xin chào, mình hỗ trợ đây.');
        $this->assertDatabaseHas('chat_messages', [
            'session_id' => $earlier->id,
            'sender_type' => 'staff',
            'sender_id' => $staff->id,
        ]);

        // Chưa nhận phiên thì không gửi tin được (409).
        $this->postJson("/api/v1/internal/chat/sessions/{$later->id}/messages", ['content' => 'Chưa nhận'])
            ->assertStatus(409);

        // Manager gửi được vào phiên đã có nhân viên phụ trách.
        Sanctum::actingAs($manager);
        $this->postJson("/api/v1/internal/chat/sessions/{$earlier->id}/messages", ['content' => 'Manager hỗ trợ thêm'])
            ->assertCreated()
            ->assertJsonPath('data.sender_type', 'staff');

        // Đóng phiên.
        Sanctum::actingAs($staff);
        $this->postJson("/api/v1/internal/chat/sessions/{$earlier->id}/close")
            ->assertOk()
            ->assertJsonPath('data.status', 'closed');
        $this->assertNotNull(ChatSession::query()->findOrFail($earlier->id)->closed_at);

        $this->postJson("/api/v1/internal/chat/sessions/{$earlier->id}/close")->assertStatus(409);
        $this->postJson("/api/v1/internal/chat/sessions/{$earlier->id}/messages", ['content' => 'Sau khi đóng'])
            ->assertStatus(409);
        $this->postJson("/api/v1/internal/chat/sessions/{$botSession->id}/close")->assertStatus(409);
        $this->postJson('/api/v1/internal/chat/sessions/999999/close')->assertNotFound();
    }

    public function test_manager_can_read_chat_logs_and_role_guards_apply(): void
    {
        $staff = $this->createUserWithRole(RoleName::Staff, 'st200');
        $manager = $this->createUserWithRole(RoleName::Manager, 'mg200');
        $customer = $this->createUserWithRole(RoleName::Customer);

        $closed = ChatSession::query()->create([
            'status' => 'closed',
            'handoff_at' => now()->subMinutes(20),
            'closed_at' => now()->subMinutes(10),
            'created_at' => now()->subMinutes(30),
        ]);
        $withStaff = ChatSession::query()->create([
            'status' => 'with_staff',
            'assigned_staff_id' => $staff->id,
            'handoff_at' => now()->subMinutes(5),
            'created_at' => now()->subMinutes(6),
        ]);

        ChatMessage::query()->create([
            'session_id' => $closed->id,
            'sender_type' => 'bot',
            'content' => 'Bot trả lời',
            'is_unanswered' => false,
            'created_at' => now()->subMinutes(25),
        ]);
        ChatMessage::query()->create([
            'session_id' => $withStaff->id,
            'sender_type' => 'staff',
            'sender_id' => $staff->id,
            'content' => 'Nhân viên trả lời',
            'is_unanswered' => false,
            'created_at' => now()->subMinute(),
        ]);

        $this->getJson('/api/v1/internal/chat/logs')->assertUnauthorized();

        Sanctum::actingAs($customer);
        $this->getJson('/api/v1/internal/chat/logs')->assertForbidden();

        Sanctum::actingAs($staff);
        $this->getJson('/api/v1/internal/chat/logs')->assertForbidden();

        Sanctum::actingAs($manager);
        $this->getJson('/api/v1/internal/chat/logs')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $withStaff->id)
            ->assertJsonPath('data.0.messages.0.content', 'Nhân viên trả lời')
            ->assertJsonPath('data.0.messages.0.sender_type', 'staff')
            ->assertJsonPath('data.1.id', $closed->id)
            ->assertJsonPath('data.1.messages.0.content', 'Bot trả lời');

        $this->getJson('/api/v1/internal/chat/logs?status=closed')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $closed->id);

        $this->getJson('/api/v1/internal/chat/logs?status=invalid')->assertUnprocessable();
    }

    private function createUserWithRole(RoleName $role, ?string $username = null): User
    {
        $user = User::factory()->create(['username' => $username]);
        $user->assignRole($role->value);

        return $user;
    }
}
