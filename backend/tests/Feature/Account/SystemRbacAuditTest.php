<?php

namespace Tests\Feature\Account;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use Database\Seeders\AdminSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SystemRbacAuditTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([RoleSeeder::class, AdminSeeder::class]);
    }

    public function test_guest_is_rejected_with_401_across_protected_modules(): void
    {
        $endpoints = [
            ['GET', '/api/v1/me'],
            ['GET', '/api/v1/me/sessions'],
            ['GET', '/api/v1/cart'],
            ['GET', '/api/v1/orders'],
            ['GET', '/api/v1/internal/me'],
            ['GET', '/api/v1/internal/staff-accounts'],
            ['GET', '/api/v1/internal/customers'],
            ['GET', '/api/v1/internal/audit-logs'],
            ['GET', '/api/v1/internal/products'],
            ['GET', '/api/v1/internal/inventory'],
            ['GET', '/api/v1/internal/orders'],
            ['GET', '/api/v1/internal/stats/overview'],
        ];

        foreach ($endpoints as [$method, $uri]) {
            $this->json($method, $uri)->assertUnauthorized();
        }
    }

    public function test_customer_is_forbidden_from_all_internal_module_endpoints(): void
    {
        $customer = $this->makeUser(null, 'cust-rbac@example.com', RoleName::Customer);
        $token = $customer->createToken('customer-auth', ['customer'])->plainTextToken;

        $internalEndpoints = [
            ['GET', '/api/v1/internal/me'],
            ['GET', '/api/v1/internal/me/sessions'],
            ['GET', '/api/v1/internal/staff-accounts'],
            ['GET', '/api/v1/internal/customers'],
            ['GET', '/api/v1/internal/audit-logs'],
            ['GET', '/api/v1/internal/products'],
            ['GET', '/api/v1/internal/inventory'],
            ['GET', '/api/v1/internal/orders'],
            ['GET', '/api/v1/internal/coupons'],
            ['GET', '/api/v1/internal/complaints'],
            ['GET', '/api/v1/internal/reports'],
            ['GET', '/api/v1/internal/reviews'],
            ['GET', '/api/v1/internal/stats/overview'],
        ];

        foreach ($internalEndpoints as [$method, $uri]) {
            $this->withToken($token)->json($method, $uri)->assertForbidden();
        }
    }

    public function test_staff_is_forbidden_from_manager_admin_and_customer_only_endpoints(): void
    {
        $staff = $this->makeUser('st001', null, RoleName::Staff);
        $token = $staff->createToken('internal-auth', ['internal'])->plainTextToken;

        $forbiddenForStaff = [
            ['GET', '/api/v1/cart'],
            ['GET', '/api/v1/orders'],
            ['PUT', '/api/v1/me'],
            ['GET', '/api/v1/internal/staff-accounts'],
            ['GET', '/api/v1/internal/customers'],
            ['GET', '/api/v1/internal/audit-logs'],
            ['POST', '/api/v1/internal/products'],
            ['POST', '/api/v1/internal/coupons'],
            ['GET', '/api/v1/internal/reports'],
            ['GET', '/api/v1/internal/stats/revenue'],
            ['GET', '/api/v1/internal/stats/users-growth'],
        ];

        foreach ($forbiddenForStaff as [$method, $uri]) {
            $this->withToken($token)->json($method, $uri)->assertForbidden();
        }
    }

    public function test_manager_is_forbidden_from_admin_only_endpoints(): void
    {
        $manager = $this->makeUser('mg001', null, RoleName::Manager);
        $staff = $this->makeUser('st001', null, RoleName::Staff);
        $token = $manager->createToken('internal-auth', ['internal'])->plainTextToken;

        $forbiddenForManager = [
            ['GET', '/api/v1/internal/audit-logs'],
            ['GET', '/api/v1/internal/reports'],
            ['GET', '/api/v1/internal/stats/users-growth'],
            ['DELETE', "/api/v1/internal/staff-accounts/{$staff->id}"],
        ];

        foreach ($forbiddenForManager as [$method, $uri]) {
            $this->withToken($token)->json($method, $uri)->assertForbidden();
        }
    }

    public function test_internal_user_with_must_change_password_is_blocked_from_all_module_endpoints(): void
    {
        $manager = $this->makeUser('mg002', null, RoleName::Manager, mustChangePassword: true);
        $token = $manager->createToken('internal-auth', ['internal'])->plainTextToken;

        $this->withToken($token)->getJson('/api/v1/internal/me')->assertOk();

        $blockedEndpoints = [
            ['GET', '/api/v1/internal/staff-accounts'],
            ['GET', '/api/v1/internal/products'],
            ['GET', '/api/v1/internal/inventory'],
            ['GET', '/api/v1/internal/orders'],
            ['GET', '/api/v1/internal/stats/overview'],
        ];

        foreach ($blockedEndpoints as [$method, $uri]) {
            $this->withToken($token)->json($method, $uri)->assertForbidden();
        }
    }

    private function makeUser(
        ?string $username,
        ?string $email,
        RoleName $role,
        bool $mustChangePassword = false,
    ): User {
        $user = User::factory()->create([
            'username' => $username,
            'email' => $email,
            'must_change_password' => $mustChangePassword,
        ]);
        $user->assignRole($role->value);

        return $user;
    }
}
