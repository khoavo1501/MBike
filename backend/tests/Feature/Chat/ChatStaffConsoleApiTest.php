<?php

namespace Tests\Feature\Chat;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Chat\Models\ChatMessage;
use App\Modules\Chat\Models\ChatSession;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ChatStaffConsoleApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
    }

    public function test_public_session_show_returns_status_for_owner_or_guest_token_only(): void
    {
        $created = $this->postJson('/api/v1/chat/sessions')->assertCreated();
        $sessionId = $created->json('data.id');
        $headers = ['X-Chat-Token' => $created->json('data.token')];

        $this->getJson("/api/v1/chat/sessions/{$sessionId}")->assertForbidden();
        $this->getJson("/api/v1/chat/sessions/{$sessionId}", ['X-Chat-Token' => 'sai-token'])->assertForbidden();
        $this->getJson('/api/v1/chat/sessions/999999', $headers)->assertNotFound();

        $this->getJson("/api/v1/chat/sessions/{$sessionId}", $headers)
            ->assertOk()
            ->assertJsonPath('data.id', $sessionId)
            ->assertJsonPath('data.status', 'bot')
            ->assertJsonPath('data.assigned_staff_id', null);

        $this->postJson("/api/v1/chat/sessions/{$sessionId}/handoff", ['reason' => 'Cần nhân viên'], $headers)->assertOk();

        $this->getJson("/api/v1/chat/sessions/{$sessionId}", $headers)
            ->assertOk()
            ->assertJsonPath('data.status', 'waiting_staff');

        $owner = User::factory()->create();
        $other = User::factory()->create();

        Sanctum::actingAs($owner);
        $ownerSessionId = $this->postJson('/api/v1/chat/sessions')->assertCreated()->json('data.id');

        $this->getJson("/api/v1/chat/sessions/{$ownerSessionId}")
            ->assertOk()
            ->assertJsonPath('data.user_id', $owner->id);

        Sanctum::actingAs($other);
        $this->getJson("/api/v1/chat/sessions/{$ownerSessionId}")->assertForbidden();
    }

    public function test_staff_console_lists_only_waiting_and_own_sessions_while_manager_sees_all(): void
    {
        $staffA = $this->createUserWithRole(RoleName::Staff, 'stA');
        $staffB = $this->createUserWithRole(RoleName::Staff, 'stB');
        $manager = $this->createUserWithRole(RoleName::Manager, 'mgA');
        $customer = $this->createUserWithRole(RoleName::Customer);

        $waiting = ChatSession::query()->create([
            'status' => 'waiting_staff',
            'handoff_reason' => 'Khách cần tư vấn',
            'handoff_at' => now()->subMinutes(3),
            'created_at' => now()->subMinutes(5),
        ]);
        $staffASession = ChatSession::query()->create([
            'status' => 'with_staff',
            'assigned_staff_id' => $staffA->id,
            'handoff_at' => now()->subMinutes(4),
            'created_at' => now()->subMinutes(4),
        ]);
        $staffBSession = ChatSession::query()->create([
            'status' => 'with_staff',
            'assigned_staff_id' => $staffB->id,
            'handoff_at' => now()->subMinutes(4),
            'created_at' => now()->subMinutes(4),
        ]);
        $closedOwn = ChatSession::query()->create([
            'status' => 'closed',
            'assigned_staff_id' => $staffA->id,
            'handoff_at' => now()->subMinutes(30),
            'closed_at' => now()->subMinutes(20),
            'created_at' => now()->subMinutes(40),
        ]);
        $botSession = ChatSession::query()->create([
            'status' => 'bot',
            'created_at' => now()->subMinute(),
        ]);

        ChatMessage::query()->create([
            'session_id' => $waiting->id,
            'sender_type' => 'user',
            'content' => 'Cần người thật hỗ trợ',
            'is_unanswered' => false,
            'created_at' => now()->subMinutes(3),
        ]);

        // RBAC.
        $this->getJson('/api/v1/internal/chat/sessions')->assertUnauthorized();
        Sanctum::actingAs($customer);
        $this->getJson('/api/v1/internal/chat/sessions')->assertForbidden();

        // Staff chỉ thấy phiên đang chờ + phiên của mình, không thấy phiên staff khác/bot.
        Sanctum::actingAs($staffA);
        $response = $this->getJson('/api/v1/internal/chat/sessions')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $waiting->id)
            ->assertJsonPath('data.0.messages.0.content', 'Cần người thật hỗ trợ')
            ->assertJsonPath('data.1.id', $staffASession->id);

        $ids = collect($response->json('data'))->pluck('id')->all();
        $this->assertNotContains($staffBSession->id, $ids);
        $this->assertNotContains($closedOwn->id, $ids);
        $this->assertNotContains($botSession->id, $ids);

        // Lọc theo status trong phạm vi được phép.
        $this->getJson('/api/v1/internal/chat/sessions?status=closed')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $closedOwn->id);

        $this->getJson('/api/v1/internal/chat/sessions?status=with_staff')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $staffASession->id);

        $this->getJson('/api/v1/internal/chat/sessions?status=bot')
            ->assertOk()
            ->assertJsonCount(0, 'data');

        // Manager thấy tất cả phiên đang hoạt động theo mặc định và lọc được mọi trạng thái.
        Sanctum::actingAs($manager);
        $this->getJson('/api/v1/internal/chat/sessions')
            ->assertOk()
            ->assertJsonCount(3, 'data')
            ->assertJsonPath('data.0.id', $waiting->id);

        $this->getJson('/api/v1/internal/chat/sessions?status=closed')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $closedOwn->id);

        $this->getJson('/api/v1/internal/chat/sessions?status=bot')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $botSession->id);

        $this->getJson('/api/v1/internal/chat/sessions?per_page=1')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('meta.per_page', 1);

        $this->getJson('/api/v1/internal/chat/sessions?status=invalid')->assertUnprocessable();
        $this->getJson('/api/v1/internal/chat/sessions?per_page=500')->assertUnprocessable();
    }

    public function test_staff_can_view_session_detail_only_when_waiting_or_assigned(): void
    {
        $staffA = $this->createUserWithRole(RoleName::Staff, 'stC');
        $staffB = $this->createUserWithRole(RoleName::Staff, 'stD');
        $manager = $this->createUserWithRole(RoleName::Manager, 'mgC');
        $customer = $this->createUserWithRole(RoleName::Customer);

        $waiting = ChatSession::query()->create([
            'status' => 'waiting_staff',
            'handoff_at' => now()->subMinute(),
            'created_at' => now()->subMinutes(2),
        ]);
        $staffASession = ChatSession::query()->create([
            'status' => 'with_staff',
            'assigned_staff_id' => $staffA->id,
            'handoff_at' => now()->subMinutes(2),
            'created_at' => now()->subMinutes(3),
        ]);
        $staffBSession = ChatSession::query()->create([
            'status' => 'with_staff',
            'assigned_staff_id' => $staffB->id,
            'handoff_at' => now()->subMinutes(2),
            'created_at' => now()->subMinutes(3),
        ]);
        $closedOther = ChatSession::query()->create([
            'status' => 'closed',
            'assigned_staff_id' => $staffB->id,
            'handoff_at' => now()->subMinutes(10),
            'closed_at' => now()->subMinutes(5),
            'created_at' => now()->subMinutes(15),
        ]);

        ChatMessage::query()->create([
            'session_id' => $waiting->id,
            'sender_type' => 'user',
            'content' => 'Xin chào',
            'is_unanswered' => false,
            'created_at' => now(),
        ]);

        $this->getJson("/api/v1/internal/chat/sessions/{$waiting->id}")->assertUnauthorized();

        Sanctum::actingAs($customer);
        $this->getJson("/api/v1/internal/chat/sessions/{$waiting->id}")->assertForbidden();

        Sanctum::actingAs($staffA);
        $this->getJson("/api/v1/internal/chat/sessions/{$waiting->id}")
            ->assertOk()
            ->assertJsonPath('data.id', $waiting->id)
            ->assertJsonPath('data.messages.0.content', 'Xin chào');

        $this->getJson("/api/v1/internal/chat/sessions/{$staffASession->id}")->assertOk();
        $this->getJson("/api/v1/internal/chat/sessions/{$staffBSession->id}")->assertForbidden();
        $this->getJson("/api/v1/internal/chat/sessions/{$closedOther->id}")->assertForbidden();
        $this->getJson('/api/v1/internal/chat/sessions/999999')->assertNotFound();

        Sanctum::actingAs($manager);
        $this->getJson("/api/v1/internal/chat/sessions/{$staffBSession->id}")->assertOk();
        $this->getJson("/api/v1/internal/chat/sessions/{$closedOther->id}")->assertOk();
    }

    private function createUserWithRole(RoleName $role, ?string $username = null): User
    {
        $user = User::factory()->create($username === null ? [] : ['username' => $username]);
        $user->assignRole($role->value);

        return $user;
    }
}
