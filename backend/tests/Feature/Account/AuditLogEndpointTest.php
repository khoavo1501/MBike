<?php

namespace Tests\Feature\Account;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Account\Models\AuditLog;
use Database\Seeders\AdminSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuditLogEndpointTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([RoleSeeder::class, AdminSeeder::class]);
    }

    public function test_admin_can_list_and_filter_audit_logs(): void
    {
        $admin = User::where('username', 'ad001')->firstOrFail();

        AuditLog::create([
            'actor_id' => $admin->id,
            'action' => 'create_staff',
            'target_type' => 'users',
            'target_id' => 99,
            'ip_address' => '127.0.0.1',
            'created_at' => now(),
        ]);

        AuditLog::create([
            'actor_id' => $admin->id,
            'action' => 'lock_customer',
            'target_type' => 'users',
            'target_id' => 100,
            'ip_address' => '127.0.0.1',
            'created_at' => now(),
        ]);

        $token = $admin->createToken('internal-auth', ['internal'])->plainTextToken;

        $this->withToken($token)
            ->getJson('/api/v1/internal/audit-logs?action=create_staff')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.action', 'create_staff')
            ->assertJsonPath('data.0.actor.username', 'ad001');
    }

    public function test_manager_cannot_view_audit_logs(): void
    {
        $manager = User::factory()->create(['username' => 'mg001', 'email' => null, 'must_change_password' => false]);
        $manager->assignRole(RoleName::Manager->value);

        $token = $manager->createToken('internal-auth', ['internal'])->plainTextToken;

        $this->withToken($token)
            ->getJson('/api/v1/internal/audit-logs')
            ->assertForbidden();
    }
}
