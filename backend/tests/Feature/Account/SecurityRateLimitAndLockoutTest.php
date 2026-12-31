<?php

namespace Tests\Feature\Account;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Account\Services\CustomerAuthService;
use Database\Seeders\AdminSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class SecurityRateLimitAndLockoutTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([RoleSeeder::class, AdminSeeder::class]);
        Mail::fake();
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();

        parent::tearDown();
    }

    public function test_forgot_password_endpoint_enforces_rate_limit(): void
    {
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/v1/auth/forgot-password', [
                'email' => "ratelimit{$i}@example.com",
            ])->assertOk();
        }

        $this->postJson('/api/v1/auth/forgot-password', [
            'email' => 'ratelimit5@example.com',
        ])->assertTooManyRequests();
    }

    public function test_internal_login_endpoint_enforces_rate_limit(): void
    {
        for ($i = 0; $i < 10; $i++) {
            $this->postJson('/api/v1/internal/auth/login', [
                'username' => "unknown{$i}",
                'password' => 'WrongPass123!',
            ])->assertUnprocessable();
        }

        $this->postJson('/api/v1/internal/auth/login', [
            'username' => 'unknown10',
            'password' => 'WrongPass123!',
        ])->assertTooManyRequests();
    }

    public function test_customer_lockout_expires_after_cooldown_and_resets_counter_on_login(): void
    {
        $customer = User::factory()->create([
            'email' => 'cooldown@example.com',
            'password' => 'CorrectPass123!',
        ]);
        $customer->assignRole(RoleName::Customer->value);

        for ($i = 0; $i < CustomerAuthService::MAX_FAILED_ATTEMPTS; $i++) {
            $this->postJson('/api/v1/auth/login', [
                'email' => 'cooldown@example.com',
                'password' => 'WrongPass!',
            ])->assertUnprocessable();
        }

        $this->postJson('/api/v1/auth/login', [
            'email' => 'cooldown@example.com',
            'password' => 'CorrectPass123!',
        ])->assertTooManyRequests();

        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $customer->id,
            'action' => 'customer_login_failed',
        ]);

        Carbon::setTestNow(now()->addMinutes(CustomerAuthService::LOCKOUT_MINUTES + 1));

        $loginResponse = $this->postJson('/api/v1/auth/login', [
            'email' => 'cooldown@example.com',
            'password' => 'CorrectPass123!',
        ])->assertOk();

        $fresh = $customer->fresh();
        $this->assertSame(0, $fresh->failed_login_count);
        $this->assertNull($fresh->locked_until);

        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $customer->id,
            'action' => 'customer_login',
        ]);

        $userPayload = $loginResponse->json('data.user');
        $this->assertArrayNotHasKey('password', $userPayload);
        $this->assertArrayNotHasKey('remember_token', $userPayload);
    }

    public function test_locking_customer_immediately_revokes_existing_tokens(): void
    {
        $admin = User::where('username', 'ad001')->firstOrFail();
        $customer = User::factory()->create([
            'email' => 'revoked@example.com',
            'password' => 'Secret123!',
        ]);
        $customer->assignRole(RoleName::Customer->value);

        $customerToken = $customer->createToken('customer-auth', ['customer'])->plainTextToken;
        $adminToken = $admin->createToken('internal-auth', ['internal'])->plainTextToken;

        $this->withToken($customerToken)
            ->getJson('/api/v1/me')
            ->assertOk();

        $this->app['auth']->forgetGuards();

        $this->withToken($adminToken)
            ->patchJson("/api/v1/internal/customers/{$customer->id}/status", ['status' => 'locked'])
            ->assertOk();

        $this->app['auth']->forgetGuards();

        $this->withToken($customerToken)
            ->getJson('/api/v1/me')
            ->assertUnauthorized();
    }

    public function test_locked_customer_with_remaining_token_is_blocked_by_active_middleware(): void
    {
        $customer = User::factory()->create([
            'email' => 'direct-lock@example.com',
            'password' => 'Secret123!',
        ]);
        $customer->assignRole(RoleName::Customer->value);

        $token = $customer->createToken('customer-auth', ['customer'])->plainTextToken;

        $customer->forceFill(['status' => 'locked'])->save();

        $this->withToken($token)
            ->getJson('/api/v1/me')
            ->assertForbidden();
    }
}
