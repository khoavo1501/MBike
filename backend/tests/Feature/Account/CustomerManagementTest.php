<?php

namespace Tests\Feature\Account;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use Database\Seeders\AdminSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CustomerManagementTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([RoleSeeder::class, AdminSeeder::class]);
    }

    public function test_admin_can_list_view_update_lock_and_soft_delete_customers(): void
    {
        $admin = User::where('username', 'ad001')->firstOrFail();
        $customer = $this->makeCustomer('khach1@example.com', 'Nguyen Khach');

        $token = $admin->createToken('internal-auth', ['internal'])->plainTextToken;

        $this->withToken($token)
            ->getJson('/api/v1/internal/customers?q=khach1')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $customer->id);

        $this->withToken($token)
            ->getJson("/api/v1/internal/customers/{$customer->id}")
            ->assertOk()
            ->assertJsonPath('data.email', 'khach1@example.com');

        $this->withToken($token)
            ->putJson("/api/v1/internal/customers/{$customer->id}", [
                'full_name' => 'Nguyen Khach Updated',
                'phone' => '0988777666',
            ])
            ->assertOk()
            ->assertJsonPath('data.full_name', 'Nguyen Khach Updated');

        $this->withToken($token)
            ->patchJson("/api/v1/internal/customers/{$customer->id}/status", [
                'status' => 'locked',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'locked');

        $this->withToken($token)
            ->deleteJson("/api/v1/internal/customers/{$customer->id}")
            ->assertOk();

        $this->assertSoftDeleted('users', ['id' => $customer->id]);
        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $admin->id,
            'action' => 'delete_customer',
            'target_id' => $customer->id,
        ]);
    }

    public function test_manager_can_view_customers_but_cannot_modify_or_delete(): void
    {
        $manager = User::factory()->create(['username' => 'mg001', 'email' => null, 'must_change_password' => false]);
        $manager->assignRole(RoleName::Manager->value);
        $customer = $this->makeCustomer('khach2@example.com', 'Tran Khach');

        $token = $manager->createToken('internal-auth', ['internal'])->plainTextToken;

        $this->withToken($token)
            ->getJson('/api/v1/internal/customers')
            ->assertOk()
            ->assertJsonPath('meta.total', 1);

        $this->withToken($token)
            ->putJson("/api/v1/internal/customers/{$customer->id}", [
                'full_name' => 'Should Fail',
            ])
            ->assertForbidden();

        $this->withToken($token)
            ->patchJson("/api/v1/internal/customers/{$customer->id}/status", ['status' => 'locked'])
            ->assertForbidden();

        $this->withToken($token)
            ->deleteJson("/api/v1/internal/customers/{$customer->id}")
            ->assertForbidden();
    }

    public function test_staff_cannot_view_customers(): void
    {
        $staff = User::factory()->create(['username' => 'st001', 'email' => null, 'must_change_password' => false]);
        $staff->assignRole(RoleName::Staff->value);

        $token = $staff->createToken('internal-auth', ['internal'])->plainTextToken;

        $this->withToken($token)
            ->getJson('/api/v1/internal/customers')
            ->assertForbidden();
    }

    private function makeCustomer(string $email, string $fullName): User
    {
        $user = User::factory()->create([
            'email' => $email,
            'full_name' => $fullName,
        ]);
        $user->assignRole(RoleName::Customer->value);

        return $user;
    }
}
