<?php

namespace Tests\Feature\Account;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use Database\Seeders\AdminSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class SessionManagementTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([RoleSeeder::class, AdminSeeder::class]);
    }

    public function test_customer_can_list_revoke_single_and_revoke_other_sessions(): void
    {
        $customer = User::factory()->create(['email' => 'sessions@example.com']);
        $customer->assignRole(RoleName::Customer->value);

        $tokenA = $customer->createToken('device-a', ['customer']);
        $tokenB = $customer->createToken('device-b', ['customer']);
        $tokenC = $customer->createToken('device-c', ['customer']);

        $listResponse = $this->withToken($tokenA->plainTextToken)
            ->getJson('/api/v1/me/sessions')
            ->assertOk()
            ->assertJsonCount(3, 'data');

        $items = collect($listResponse->json('data'));
        $current = $items->firstWhere('id', $tokenA->accessToken->id);
        $this->assertTrue($current['is_current']);
        $this->assertArrayNotHasKey('token', $current);

        $this->withToken($tokenA->plainTextToken)
            ->deleteJson("/api/v1/me/sessions/{$tokenB->accessToken->id}")
            ->assertOk();

        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $tokenB->accessToken->id]);
        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $customer->id,
            'action' => 'session_revoked',
        ]);

        $this->withToken($tokenA->plainTextToken)
            ->postJson('/api/v1/me/sessions/revoke-others')
            ->assertOk()
            ->assertJsonPath('data.revoked_count', 1);

        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $tokenC->accessToken->id]);
        $this->assertDatabaseHas('personal_access_tokens', ['id' => $tokenA->accessToken->id]);
    }

    public function test_customer_cannot_revoke_another_users_session(): void
    {
        $owner = User::factory()->create(['email' => 'owner-sess@example.com']);
        $owner->assignRole(RoleName::Customer->value);
        $other = User::factory()->create(['email' => 'other-sess@example.com']);
        $other->assignRole(RoleName::Customer->value);

        $ownerToken = $owner->createToken('owner-device', ['customer']);
        $otherToken = $other->createToken('other-device', ['customer']);

        $this->withToken($otherToken->plainTextToken)
            ->deleteJson("/api/v1/me/sessions/{$ownerToken->accessToken->id}")
            ->assertNotFound();

        $this->assertDatabaseHas('personal_access_tokens', ['id' => $ownerToken->accessToken->id]);
    }

    public function test_internal_user_can_manage_own_sessions(): void
    {
        $admin = User::where('username', 'ad001')->firstOrFail();
        $token1 = $admin->createToken('laptop', ['internal']);
        $token2 = $admin->createToken('tablet', ['internal']);

        $this->withToken($token1->plainTextToken)
            ->getJson('/api/v1/internal/me/sessions')
            ->assertOk()
            ->assertJsonCount(2, 'data');

        $this->withToken($token1->plainTextToken)
            ->postJson('/api/v1/internal/me/sessions/revoke-others')
            ->assertOk()
            ->assertJsonPath('data.revoked_count', 1);

        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $token2->accessToken->id]);
        $this->assertDatabaseHas('personal_access_tokens', ['id' => $token1->accessToken->id]);
    }

    public function test_revoke_others_refuses_when_current_token_cannot_be_identified(): void
    {
        $customer = User::factory()->create(['email' => 'transient@example.com']);
        $customer->assignRole(RoleName::Customer->value);

        $existingToken = $customer->createToken('existing-device', ['customer']);

        Sanctum::actingAs($customer, ['customer']);

        $this->postJson('/api/v1/me/sessions/revoke-others')
            ->assertStatus(409);

        $this->assertDatabaseHas('personal_access_tokens', [
            'id' => $existingToken->accessToken->id,
        ]);
    }
}
