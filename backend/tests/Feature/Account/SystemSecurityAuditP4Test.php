<?php

namespace Tests\Feature\Account;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use Database\Seeders\AccountDemoSeeder;
use Database\Seeders\AdminSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SystemSecurityAuditP4Test extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([RoleSeeder::class, AdminSeeder::class, AccountDemoSeeder::class]);
    }

    public function test_chat_and_knowledge_internal_rbac_boundaries(): void
    {
        $customer = User::where('email', 'customer@mbike.local')->firstOrFail();
        $staff = User::where('username', 'st001')->firstOrFail();

        $customerToken = $customer->createToken('customer-auth', ['customer'])->plainTextToken;
        $staffToken = $staff->createToken('internal-auth', ['internal'])->plainTextToken;

        foreach ([
            ['GET', '/api/v1/internal/chat/queue'],
            ['GET', '/api/v1/internal/chat/logs'],
            ['GET', '/api/v1/internal/knowledge/documents'],
            ['POST', '/api/v1/internal/knowledge/reindex'],
            ['GET', '/api/v1/internal/knowledge/unanswered'],
        ] as [$method, $uri]) {
            $this->withToken($customerToken)->json($method, $uri)->assertForbidden();
        }

        $this->app['auth']->forgetGuards();

        foreach ([
            ['GET', '/api/v1/internal/chat/logs'],
            ['GET', '/api/v1/internal/knowledge/documents'],
            ['POST', '/api/v1/internal/knowledge/reindex'],
            ['GET', '/api/v1/internal/knowledge/unanswered'],
        ] as [$method, $uri]) {
            $this->withToken($staffToken)->json($method, $uri)->assertForbidden();
        }
    }

    public function test_inventory_and_payment_internal_rbac_boundaries(): void
    {
        $customer = User::where('email', 'customer@mbike.local')->firstOrFail();
        $staff = User::where('username', 'st001')->firstOrFail();
        $manager = User::where('username', 'mg001')->firstOrFail();

        $customerToken = $customer->createToken('customer-auth', ['customer'])->plainTextToken;
        $staffToken = $staff->createToken('internal-auth', ['internal'])->plainTextToken;
        $managerToken = $manager->createToken('internal-auth', ['internal'])->plainTextToken;

        foreach ([
            ['GET', '/api/v1/internal/inventory/documents'],
            ['POST', '/api/v1/internal/inventory/receipts'],
            ['POST', '/api/v1/internal/inventory/issues'],
            ['POST', '/api/v1/internal/inventory/adjustments'],
            ['PATCH', '/api/v1/internal/inventory/adjustments/1/approve'],
            ['GET', '/api/v1/internal/order-requests'],
            ['POST', '/api/v1/internal/orders/1/approve-special'],
            ['POST', '/api/v1/internal/orders/1/refund'],
            ['POST', '/api/v1/internal/payments/1/refund'],
        ] as [$method, $uri]) {
            $this->withToken($customerToken)->json($method, $uri)->assertForbidden();
        }

        $this->app['auth']->forgetGuards();

        foreach ([
            ['PATCH', '/api/v1/internal/inventory/adjustments/1/approve'],
            ['GET', '/api/v1/internal/order-requests'],
            ['POST', '/api/v1/internal/orders/1/approve-special'],
            ['POST', '/api/v1/internal/orders/1/refund'],
            ['POST', '/api/v1/internal/payments/1/refund'],
            ['POST', '/api/v1/payments/stripe/intent'],
            ['GET', '/api/v1/orders/1/payment'],
            ['GET', '/api/v1/orders/1/invoice'],
        ] as [$method, $uri]) {
            $this->withToken($staffToken)->json($method, $uri)->assertForbidden();
        }

        $this->app['auth']->forgetGuards();

        $this->withToken($managerToken)
            ->postJson('/api/v1/internal/orders/1/escalate')
            ->assertForbidden();
    }

    public function test_account_responses_never_leak_sensitive_fields(): void
    {
        $admin = User::where('username', 'ad001')->firstOrFail();
        $customer = User::where('email', 'customer@mbike.local')->firstOrFail();

        $adminToken = $admin->createToken('internal-auth', ['internal'])->plainTextToken;
        $customerToken = $customer->createToken('customer-auth', ['customer'])->plainTextToken;

        $forbiddenKeys = ['password', 'remember_token', 'otp_hash', 'reset_token_hash'];

        $customerMe = $this->withToken($customerToken)->getJson('/api/v1/me')->assertOk()->json();
        $customerSessions = $this->withToken($customerToken)->getJson('/api/v1/me/sessions')->assertOk()->json();

        $this->assertNoForbiddenKeys($customerMe, $forbiddenKeys);
        $this->assertNoForbiddenKeys($customerSessions, [...$forbiddenKeys, 'token']);

        $this->app['auth']->forgetGuards();

        $internalMe = $this->withToken($adminToken)->getJson('/api/v1/internal/me')->assertOk()->json();
        $internalSessions = $this->withToken($adminToken)->getJson('/api/v1/internal/me/sessions')->assertOk()->json();
        $staffList = $this->withToken($adminToken)->getJson('/api/v1/internal/staff-accounts')->assertOk()->json();
        $customerList = $this->withToken($adminToken)->getJson('/api/v1/internal/customers')->assertOk()->json();
        $auditList = $this->withToken($adminToken)->getJson('/api/v1/internal/audit-logs')->assertOk()->json();

        foreach ([$internalMe, $staffList, $customerList, $auditList] as $payload) {
            $this->assertNoForbiddenKeys($payload, $forbiddenKeys);
        }

        $this->assertNoForbiddenKeys($internalSessions, [...$forbiddenKeys, 'token']);
        $this->assertTrue($admin->hasRole(RoleName::Admin->value));
    }

    /**
     * @param  array<mixed>  $payload
     * @param  list<string>  $forbiddenKeys
     */
    private function assertNoForbiddenKeys(array $payload, array $forbiddenKeys): void
    {
        foreach ($payload as $key => $value) {
            if (is_string($key)) {
                $this->assertNotContains($key, $forbiddenKeys, "Sensitive key [{$key}] leaked in API response.");
            }

            if (is_array($value)) {
                $this->assertNoForbiddenKeys($value, $forbiddenKeys);
            }
        }
    }
}
