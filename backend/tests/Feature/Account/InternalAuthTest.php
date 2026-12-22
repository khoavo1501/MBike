<?php

namespace Tests\Feature\Account;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Account\Models\AuditLog;
use App\Modules\Account\Services\InternalAuthService;
use Database\Seeders\AdminSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use LogicException;
use Tests\TestCase;

class InternalAuthTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([
            RoleSeeder::class,
            AdminSeeder::class,
        ]);
    }

    public function test_seeded_admin_can_login_fetch_internal_me_and_logout(): void
    {
        $loginResponse = $this->postJson('/api/v1/internal/auth/login', [
            'username' => 'AD001',
            'password' => 'Admin123!',
        ]);

        $loginResponse->assertOk()
            ->assertJsonPath('data.user.username', 'ad001')
            ->assertJsonPath('data.user.role', RoleName::Admin->value)
            ->assertJsonPath('data.user.must_change_password', false)
            ->assertJsonPath('data.token_type', 'Bearer');

        $token = $loginResponse->json('data.token');

        $this->assertDatabaseHas('audit_logs', [
            'action' => 'internal_login',
            'target_type' => 'users',
        ]);

        $this->withToken($token)
            ->getJson('/api/v1/internal/me')
            ->assertOk()
            ->assertJsonPath('data.username', 'ad001')
            ->assertJsonPath('data.role', RoleName::Admin->value)
            ->assertJsonPath('data.staff_profile.manager_id', null);

        $this->withToken($token)
            ->postJson('/api/v1/internal/auth/logout')
            ->assertOk();

        $this->assertDatabaseCount('personal_access_tokens', 0);
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'internal_logout',
        ]);
    }

    public function test_internal_account_is_temporarily_locked_after_failed_attempts(): void
    {
        for ($i = 0; $i < InternalAuthService::MAX_FAILED_ATTEMPTS; $i++) {
            $this->postJson('/api/v1/internal/auth/login', [
                'username' => 'ad001',
                'password' => 'WrongPassword!',
            ])->assertUnprocessable();
        }

        $this->postJson('/api/v1/internal/auth/login', [
            'username' => 'ad001',
            'password' => 'Admin123!',
        ])->assertTooManyRequests();

        $this->assertDatabaseHas('audit_logs', [
            'action' => 'internal_login_failed',
        ]);
    }

    public function test_locked_internal_user_cannot_login(): void
    {
        $staff = User::factory()->locked()->create([
            'username' => 'st001',
            'email' => null,
            'password' => 'Staff123!',
        ]);
        $staff->assignRole(RoleName::Staff->value);

        $this->postJson('/api/v1/internal/auth/login', [
            'username' => 'st001',
            'password' => 'Staff123!',
        ])->assertForbidden();
    }

    public function test_customer_cannot_access_internal_me_endpoint(): void
    {
        $customer = User::factory()->create([
            'email' => 'buyer@example.com',
            'password' => 'Secret123!',
        ]);
        $customer->assignRole(RoleName::Customer->value);

        $token = $customer->createToken('customer-auth', ['customer'])->plainTextToken;

        $this->withToken($token)
            ->getJson('/api/v1/internal/me')
            ->assertForbidden();
    }

    public function test_unauthenticated_request_to_internal_me_returns_401(): void
    {
        $this->getJson('/api/v1/internal/me')->assertUnauthorized();
    }

    public function test_audit_log_is_append_only(): void
    {
        $log = AuditLog::create([
            'action' => 'test_event',
            'created_at' => now(),
        ]);

        $this->expectException(LogicException::class);
        $log->update(['action' => 'tampered']);
    }
}
