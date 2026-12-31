<?php

namespace Tests\Feature\Account;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use Database\Seeders\AccountDemoSeeder;
use Database\Seeders\AdminSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AccountSeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_account_seeders_are_idempotent_and_all_roles_can_login(): void
    {
        $this->seed([RoleSeeder::class, AdminSeeder::class, AccountDemoSeeder::class]);
        $this->seed([RoleSeeder::class, AdminSeeder::class, AccountDemoSeeder::class]);

        $this->assertSame(1, User::where('username', 'ad001')->count());
        $this->assertSame(1, User::where('username', 'mg001')->count());
        $this->assertSame(1, User::where('username', 'st001')->count());
        $this->assertSame(1, User::where('email', 'customer@mbike.local')->count());
        $this->assertSame(1, User::where('email', 'customer2@mbike.local')->count());

        $manager = User::where('username', 'mg001')->firstOrFail();
        $staff = User::where('username', 'st001')->with('staffProfile')->firstOrFail();

        $this->assertSame($manager->id, $staff->staffProfile?->manager_id);
        $this->assertTrue($manager->hasRole(RoleName::Manager->value));
        $this->assertTrue($staff->hasRole(RoleName::Staff->value));

        $this->postJson('/api/v1/internal/auth/login', [
            'username' => 'mg001',
            'password' => 'Manager123!',
        ])->assertOk()->assertJsonPath('data.user.role', 'manager');

        $this->postJson('/api/v1/internal/auth/login', [
            'username' => 'st001',
            'password' => 'Staff123!',
        ])->assertOk()->assertJsonPath('data.user.role', 'staff');

        $this->postJson('/api/v1/auth/login', [
            'email' => 'customer@mbike.local',
            'password' => 'Password123!',
        ])->assertOk()->assertJsonPath('data.user.role', 'customer');
    }
}
