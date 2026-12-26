<?php

namespace Tests\Feature\Account;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Account\Models\StaffProfile;
use Database\Seeders\AdminSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class StaffAccountManagementTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([RoleSeeder::class, AdminSeeder::class]);
    }

    public function test_admin_can_create_update_reset_lock_and_soft_delete_staff_accounts(): void
    {
        $admin = User::where('username', 'ad001')->firstOrFail();
        $token = $admin->createToken('internal-auth', ['internal'])->plainTextToken;

        $createResponse = $this->withToken($token)
            ->postJson('/api/v1/internal/staff-accounts', [
                'full_name' => 'Tran Van Manager',
                'phone' => '0911111111',
                'role' => 'manager',
            ])
            ->assertCreated()
            ->assertJsonPath('data.user.username', 'mg001')
            ->assertJsonPath('data.user.role', 'manager')
            ->assertJsonPath('data.user.must_change_password', true);

        $managerId = $createResponse->json('data.user.id');
        $tempPassword = (string) $createResponse->json('data.temporary_password');
        $this->assertNotEmpty($tempPassword);

        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $admin->id,
            'action' => 'create_staff',
            'target_id' => $managerId,
        ]);

        $this->withToken($token)
            ->getJson('/api/v1/internal/staff-accounts?role=manager')
            ->assertOk()
            ->assertJsonPath('meta.total', 1);

        $this->withToken($token)
            ->putJson("/api/v1/internal/staff-accounts/{$managerId}", [
                'full_name' => 'Tran Van Manager Updated',
                'phone' => '0922222222',
                'role' => 'manager',
            ])
            ->assertOk()
            ->assertJsonPath('data.full_name', 'Tran Van Manager Updated');

        $resetResponse = $this->withToken($token)
            ->postJson("/api/v1/internal/staff-accounts/{$managerId}/reset-password")
            ->assertOk()
            ->assertJsonPath('data.user.must_change_password', true);

        $this->assertNotEmpty($resetResponse->json('data.temporary_password'));

        $this->withToken($token)
            ->patchJson("/api/v1/internal/staff-accounts/{$managerId}/status", [
                'status' => 'locked',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'locked');

        $this->withToken($token)
            ->deleteJson("/api/v1/internal/staff-accounts/{$managerId}")
            ->assertOk();

        $this->assertSoftDeleted('users', ['id' => $managerId]);

        $secondManager = $this->withToken($token)
            ->postJson('/api/v1/internal/staff-accounts', [
                'full_name' => 'Second Manager',
                'role' => 'manager',
            ])
            ->assertCreated();

        $this->assertSame('mg002', $secondManager->json('data.user.username'));
    }

    public function test_manager_can_only_manage_own_staff_and_cannot_create_manager_or_delete(): void
    {
        $manager1 = $this->makeInternalUser('mg001', RoleName::Manager);
        $manager2 = $this->makeInternalUser('mg002', RoleName::Manager);
        $otherStaff = $this->makeInternalUser('st001', RoleName::Staff, $manager2);

        $token = $manager1->createToken('internal-auth', ['internal'])->plainTextToken;

        $this->withToken($token)
            ->postJson('/api/v1/internal/staff-accounts', [
                'full_name' => 'Unauthorized Manager',
                'role' => 'manager',
            ])
            ->assertForbidden();

        $createdStaff = $this->withToken($token)
            ->postJson('/api/v1/internal/staff-accounts', [
                'full_name' => 'Own Staff',
                'phone' => '0933333333',
                'role' => 'staff',
            ])
            ->assertCreated()
            ->assertJsonPath('data.user.username', 'st002')
            ->assertJsonPath('data.user.staff_profile.manager_id', $manager1->id);

        $ownStaffId = $createdStaff->json('data.user.id');

        $this->withToken($token)
            ->getJson('/api/v1/internal/staff-accounts')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $ownStaffId);

        $this->withToken($token)
            ->patchJson("/api/v1/internal/staff-accounts/{$otherStaff->id}/status", ['status' => 'locked'])
            ->assertForbidden();

        $this->withToken($token)
            ->deleteJson("/api/v1/internal/staff-accounts/{$ownStaffId}")
            ->assertForbidden();
    }

    public function test_staff_cannot_access_staff_account_management_endpoints(): void
    {
        $staff = $this->makeInternalUser('st001', RoleName::Staff);
        $token = $staff->createToken('internal-auth', ['internal'])->plainTextToken;

        $this->withToken($token)
            ->getJson('/api/v1/internal/staff-accounts')
            ->assertForbidden();
    }

    private function makeInternalUser(string $username, RoleName $role, ?User $manager = null): User
    {
        $user = User::factory()->create([
            'username' => $username,
            'email' => null,
            'must_change_password' => false,
        ]);
        $user->assignRole($role->value);

        StaffProfile::create([
            'user_id' => $user->id,
            'manager_id' => $manager?->id,
            'created_by' => $manager?->id,
            'created_at' => now(),
        ]);

        return $user;
    }
}
