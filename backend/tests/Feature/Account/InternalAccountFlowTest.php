<?php

namespace Tests\Feature\Account;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Account\Services\UsernameGeneratorService;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class InternalAccountFlowTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RoleSeeder::class);
    }

    public function test_staff_must_change_password_before_updating_profile(): void
    {
        $staff = User::factory()->create([
            'username' => 'st001',
            'email' => null,
            'password' => 'TempPass123!',
            'must_change_password' => true,
        ]);
        $staff->assignRole(RoleName::Staff->value);

        $token = $staff->createToken('internal-auth', ['internal'])->plainTextToken;

        $this->withToken($token)
            ->getJson('/api/v1/internal/me')
            ->assertOk();

        $this->withToken($token)
            ->putJson('/api/v1/internal/me', [
                'full_name' => 'Staff Updated',
                'phone' => '0911222333',
            ])
            ->assertForbidden();

        $this->withToken($token)
            ->getJson('/api/v1/internal/products')
            ->assertForbidden();

        $this->withToken($token)
            ->postJson('/api/v1/internal/auth/change-password', [
                'current_password' => 'TempPass123!',
                'password' => 'NewStaffPass123!',
                'password_confirmation' => 'NewStaffPass123!',
            ])
            ->assertOk();

        $this->assertFalse($staff->fresh()->must_change_password);
        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $staff->id,
            'action' => 'internal_change_password',
        ]);

        $this->withToken($token)
            ->putJson('/api/v1/internal/me', [
                'full_name' => 'Staff Updated',
                'phone' => '0911222333',
            ])
            ->assertOk()
            ->assertJsonPath('data.full_name', 'Staff Updated')
            ->assertJsonPath('data.phone', '0911222333');

        $this->withToken($token)
            ->getJson('/api/v1/internal/products')
            ->assertOk();

        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $staff->id,
            'action' => 'internal_update_profile',
        ]);
    }

    public function test_internal_user_cannot_use_customer_profile_or_address_routes(): void
    {
        $staff = User::factory()->create([
            'username' => 'st050',
            'email' => null,
            'password' => 'Secret123!',
            'must_change_password' => false,
        ]);
        $staff->assignRole(RoleName::Staff->value);

        $token = $staff->createToken('internal-auth', ['internal'])->plainTextToken;

        $this->withToken($token)
            ->putJson('/api/v1/me', [
                'full_name' => 'Staff Updated',
                'phone' => '0911222333',
            ])
            ->assertForbidden();

        $this->withToken($token)
            ->getJson('/api/v1/me/addresses')
            ->assertForbidden();

        $this->withToken($token)
            ->getJson('/api/v1/me')
            ->assertOk();
    }

    public function test_username_generator_increments_and_never_reuses_soft_deleted_usernames(): void
    {
        $generator = app(UsernameGeneratorService::class);

        $this->assertSame('st001', $generator->generate(RoleName::Staff));

        $first = User::factory()->create(['username' => 'st001', 'email' => null]);
        $this->assertSame('st002', $generator->generate(RoleName::Staff));

        $first->delete();
        $this->assertSame('st002', $generator->generate(RoleName::Staff));

        User::factory()->create(['username' => 'mg005', 'email' => null]);
        $this->assertSame('mg006', $generator->generate(RoleName::Manager));
    }
}
