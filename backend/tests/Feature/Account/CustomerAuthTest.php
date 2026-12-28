<?php

namespace Tests\Feature\Account;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Account\Services\CustomerAuthService;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CustomerAuthTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RoleSeeder::class);
    }

    public function test_customer_can_register_and_receive_token(): void
    {
        $response = $this->postJson('/api/v1/auth/register', [
            'full_name' => 'Nguyen Van A',
            'email' => 'CustomerA@Example.com',
            'phone' => '0912345678',
            'password' => 'Secret123!',
            'password_confirmation' => 'Secret123!',
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.user.full_name', 'Nguyen Van A')
            ->assertJsonPath('data.user.email', 'customera@example.com')
            ->assertJsonPath('data.user.role', RoleName::Customer->value)
            ->assertJsonPath('data.token_type', 'Bearer')
            ->assertJsonStructure([
                'message',
                'data' => [
                    'user' => ['id', 'email', 'full_name', 'phone', 'status', 'role', 'social_providers'],
                    'token',
                    'token_type',
                ],
            ]);

        $this->assertDatabaseHas('users', [
            'email' => 'customera@example.com',
            'full_name' => 'Nguyen Van A',
        ]);
    }

    public function test_customer_cannot_register_with_duplicate_email(): void
    {
        User::factory()->create(['email' => 'dup@example.com']);

        $response = $this->postJson('/api/v1/auth/register', [
            'full_name' => 'Duplicate User',
            'email' => 'dup@example.com',
            'password' => 'Secret123!',
            'password_confirmation' => 'Secret123!',
        ]);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors(['email']);
    }

    public function test_customer_can_login_fetch_profile_and_logout(): void
    {
        $user = User::factory()->create([
            'email' => 'bike@example.com',
            'password' => 'Secret123!',
        ]);
        $user->assignRole(RoleName::Customer->value);

        $loginResponse = $this->postJson('/api/v1/auth/login', [
            'email' => 'bike@example.com',
            'password' => 'Secret123!',
        ]);

        $loginResponse->assertOk()
            ->assertJsonPath('data.user.email', 'bike@example.com')
            ->assertJsonPath('data.token_type', 'Bearer');

        $token = $loginResponse->json('data.token');

        $this->withToken($token)
            ->getJson('/api/v1/me')
            ->assertOk()
            ->assertJsonPath('data.email', 'bike@example.com');

        $this->withToken($token)
            ->postJson('/api/v1/auth/logout')
            ->assertOk();

        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_customer_account_is_temporarily_locked_after_failed_attempts(): void
    {
        $user = User::factory()->create([
            'email' => 'lockme@example.com',
            'password' => 'Secret123!',
        ]);
        $user->assignRole(RoleName::Customer->value);

        for ($i = 0; $i < CustomerAuthService::MAX_FAILED_ATTEMPTS; $i++) {
            $this->postJson('/api/v1/auth/login', [
                'email' => 'lockme@example.com',
                'password' => 'WrongPass!',
            ])->assertUnprocessable();
        }

        $this->postJson('/api/v1/auth/login', [
            'email' => 'lockme@example.com',
            'password' => 'Secret123!',
        ])->assertTooManyRequests();
    }

    public function test_locked_customer_cannot_login(): void
    {
        $user = User::factory()->locked()->create([
            'email' => 'banned@example.com',
            'password' => 'Secret123!',
        ]);
        $user->assignRole(RoleName::Customer->value);

        $this->postJson('/api/v1/auth/login', [
            'email' => 'banned@example.com',
            'password' => 'Secret123!',
        ])->assertForbidden();
    }

    public function test_internal_account_cannot_login_on_customer_endpoint(): void
    {
        $admin = User::factory()->create([
            'username' => 'ad001',
            'email' => 'ad001@mbike.local',
            'password' => 'Secret123!',
        ]);
        $admin->assignRole(RoleName::Admin->value);

        $this->postJson('/api/v1/auth/login', [
            'email' => 'ad001@mbike.local',
            'password' => 'Secret123!',
        ])->assertForbidden();
    }
}
