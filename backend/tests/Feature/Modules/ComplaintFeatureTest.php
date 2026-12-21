<?php

namespace Tests\Feature\Modules;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ComplaintFeatureTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
    }

    public function test_customer_can_only_view_and_message_own_complaints(): void
    {
        $this->postJson('/api/v1/complaints', [])->assertUnauthorized();

        $owner = $this->createUserWithRole(RoleName::Customer);
        $other = $this->createUserWithRole(RoleName::Customer);

        $this->actingAs($owner, 'sanctum')
            ->postJson('/api/v1/complaints', [])
            ->assertUnprocessable();

        $res = $this->actingAs($owner, 'sanctum')
            ->postJson('/api/v1/complaints', [
                'order_id' => 10,
                'subject' => 'Trầy khung xe',
                'description' => 'Khung xe bị trầy khi giao hàng.',
            ])
            ->assertCreated();

        $complaintId = $res->json('data.id');

        $this->actingAs($owner, 'sanctum')
            ->getJson("/api/v1/complaints/{$complaintId}")
            ->assertOk();

        $this->actingAs($other, 'sanctum')
            ->getJson("/api/v1/complaints/{$complaintId}")
            ->assertNotFound();

        $this->actingAs($other, 'sanctum')
            ->postJson("/api/v1/complaints/{$complaintId}/messages", ['content' => 'Xin chào'])
            ->assertNotFound();
    }

    public function test_internal_complaints_enforce_staff_or_manager_role(): void
    {
        $this->getJson('/api/v1/internal/complaints')->assertUnauthorized();

        $customer = $this->createUserWithRole(RoleName::Customer);
        $this->actingAs($customer, 'sanctum')->getJson('/api/v1/internal/complaints')->assertForbidden();

        $admin = $this->createUserWithRole(RoleName::Admin, 'ad001');
        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/internal/complaints')->assertForbidden();

        $staff = $this->createUserWithRole(RoleName::Staff, 'st001');
        $manager = $this->createUserWithRole(RoleName::Manager, 'mg001');

        $complaintRes = $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/complaints', [
                'subject' => 'Thiếu phụ kiện',
                'description' => 'Thiếu chuông xe.',
            ])
            ->assertCreated();

        $complaintId = $complaintRes->json('data.id');

        $this->actingAs($staff, 'sanctum')
            ->getJson('/api/v1/internal/complaints')
            ->assertOk();

        $this->actingAs($staff, 'sanctum')
            ->patchJson("/api/v1/internal/complaints/{$complaintId}/status", ['status' => 'processing'])
            ->assertOk();

        $this->actingAs($manager, 'sanctum')
            ->postJson("/api/v1/internal/complaints/{$complaintId}/escalate", ['note' => 'Chuyển quản lý'])
            ->assertOk();

        $this->actingAs($manager, 'sanctum')
            ->postJson("/api/v1/internal/complaints/{$complaintId}/resolve", [
                'status' => 'resolved',
                'resolution' => 'Đã gửi bù phụ kiện.',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'resolved');
    }

    public function test_reports_internal_routes_enforce_admin_and_no_duplicate_post(): void
    {
        $this->getJson('/api/v1/internal/reports')->assertUnauthorized();

        $customer = $this->createUserWithRole(RoleName::Customer);
        $staff = $this->createUserWithRole(RoleName::Staff, 'st002');
        $manager = $this->createUserWithRole(RoleName::Manager, 'mg002');
        $admin = $this->createUserWithRole(RoleName::Admin, 'ad002');

        // POST /internal/reports was removed (only POST /reports exists for customer)
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/internal/reports', [
                'target_type' => 'review',
                'target_id' => 1,
                'reason' => 'spam',
            ])
            ->assertMethodNotAllowed();

        $reportRes = $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/reports', [
                'target_type' => 'review',
                'target_id' => 1,
                'reason' => 'spam',
            ])
            ->assertCreated();

        $reportId = $reportRes->json('data.id');

        $this->actingAs($customer, 'sanctum')->getJson('/api/v1/internal/reports')->assertForbidden();
        $this->actingAs($staff, 'sanctum')->getJson('/api/v1/internal/reports')->assertForbidden();
        $this->actingAs($manager, 'sanctum')->getJson('/api/v1/internal/reports')->assertForbidden();

        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/internal/reports')->assertOk();
        $this->actingAs($admin, 'sanctum')
            ->postJson("/api/v1/internal/reports/{$reportId}/resolve", [
                'status' => 'resolved',
                'resolution' => 'xóa',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'resolved');
    }

    private function createUserWithRole(RoleName $role, ?string $username = null): User
    {
        $user = User::factory()->create([
            'username' => $username,
        ]);
        $user->assignRole($role->value);

        return $user;
    }
}

