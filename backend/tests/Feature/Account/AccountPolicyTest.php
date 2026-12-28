<?php

namespace Tests\Feature\Account;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Account\Models\StaffProfile;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AccountPolicyTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RoleSeeder::class);
    }

    public function test_admin_can_manage_lower_internal_roles_and_customers_but_not_self_or_other_admin(): void
    {
        $admin = $this->makeUser('ad001', RoleName::Admin);
        $otherAdmin = $this->makeUser('ad002', RoleName::Admin);
        $manager = $this->makeUser('mg001', RoleName::Manager);
        $staff = $this->makeUser('st001', RoleName::Staff, $manager);
        $customer = $this->makeCustomer('cust@example.com');

        $this->assertTrue($admin->can('createStaff', [User::class, RoleName::Manager]));
        $this->assertTrue($admin->can('createStaff', [User::class, RoleName::Staff]));
        $this->assertFalse($admin->can('createStaff', [User::class, RoleName::Admin]));

        $this->assertTrue($admin->can('manageStaff', $manager));
        $this->assertTrue($admin->can('manageStaff', $staff));
        $this->assertTrue($admin->can('deleteStaff', $manager));
        $this->assertFalse($admin->can('manageStaff', $admin));
        $this->assertFalse($admin->can('manageStaff', $otherAdmin));

        $this->assertTrue($admin->can('viewCustomers', User::class));
        $this->assertTrue($admin->can('manageCustomer', $customer));
        $this->assertTrue($admin->can('viewAuditLogs', User::class));
    }

    public function test_manager_can_only_manage_own_staff_and_view_customers(): void
    {
        $admin = $this->makeUser('ad001', RoleName::Admin);
        $manager1 = $this->makeUser('mg001', RoleName::Manager);
        $manager2 = $this->makeUser('mg002', RoleName::Manager);
        $ownStaff = $this->makeUser('st001', RoleName::Staff, $manager1);
        $otherStaff = $this->makeUser('st002', RoleName::Staff, $manager2);
        $customer = $this->makeCustomer('buyer@example.com');

        $this->assertTrue($manager1->can('createStaff', [User::class, RoleName::Staff]));
        $this->assertFalse($manager1->can('createStaff', [User::class, RoleName::Manager]));

        $this->assertTrue($manager1->can('manageStaff', $ownStaff));
        $this->assertFalse($manager1->can('manageStaff', $otherStaff));
        $this->assertFalse($manager1->can('manageStaff', $manager2));
        $this->assertFalse($manager1->can('manageStaff', $admin));
        $this->assertFalse($manager1->can('deleteStaff', $ownStaff));

        $this->assertTrue($manager1->can('viewCustomers', User::class));
        $this->assertFalse($manager1->can('manageCustomer', $customer));
        $this->assertFalse($manager1->can('viewAuditLogs', User::class));
    }

    public function test_staff_cannot_manage_any_accounts(): void
    {
        $manager = $this->makeUser('mg001', RoleName::Manager);
        $staff1 = $this->makeUser('st001', RoleName::Staff, $manager);
        $staff2 = $this->makeUser('st002', RoleName::Staff, $manager);

        $this->assertFalse($staff1->can('viewAnyStaff', User::class));
        $this->assertFalse($staff1->can('createStaff', [User::class, RoleName::Staff]));
        $this->assertFalse($staff1->can('manageStaff', $staff2));
        $this->assertFalse($staff1->can('viewCustomers', User::class));
        $this->assertFalse($staff1->can('viewAuditLogs', User::class));
    }

    private function makeUser(string $username, RoleName $role, ?User $manager = null): User
    {
        $user = User::factory()->create([
            'username' => $username,
            'email' => null,
        ]);
        $user->assignRole($role->value);

        StaffProfile::create([
            'user_id' => $user->id,
            'manager_id' => $manager?->id,
            'created_by' => $manager?->id,
            'created_at' => now(),
        ]);

        return $user->load(['roles', 'staffProfile']);
    }

    private function makeCustomer(string $email): User
    {
        $user = User::factory()->create(['email' => $email]);
        $user->assignRole(RoleName::Customer->value);

        return $user->load('roles');
    }
}
