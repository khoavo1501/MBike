<?php

namespace Tests\Feature\Modules;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Notify\Models\AppNotification;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class NotifyFeatureTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
    }

    public function test_customer_can_only_mark_own_notifications_as_read(): void
    {
        $this->getJson('/api/v1/notifications')->assertUnauthorized();

        $owner = $this->createUserWithRole(RoleName::Customer);
        $other = $this->createUserWithRole(RoleName::Customer);

        $notif1 = AppNotification::query()->create([
            'user_id' => $owner->id,
            'type' => 'order_status',
            'title' => 'Đơn hàng mới',
            'body' => 'Đơn hàng đã được xác nhận.',
            'created_at' => now(),
        ]);
        $notif2 = AppNotification::query()->create([
            'user_id' => $owner->id,
            'type' => 'order_status',
            'title' => 'Đang giao hàng',
            'body' => 'Đơn hàng đang giao.',
            'created_at' => now(),
        ]);
        $otherNotif = AppNotification::query()->create([
            'user_id' => $other->id,
            'type' => 'order_status',
            'title' => 'Khác',
            'body' => 'Thông báo người khác.',
            'created_at' => now(),
        ]);

        // Other user cannot mark owner's notification as read
        $this->actingAs($other, 'sanctum')
            ->patchJson("/api/v1/notifications/{$notif1->id}/read")
            ->assertNotFound();

        $this->assertNull($notif1->fresh()->read_at);

        // Owner marks one notification as read
        $this->actingAs($owner, 'sanctum')
            ->patchJson("/api/v1/notifications/{$notif1->id}/read")
            ->assertOk();

        $this->assertNotNull($notif1->fresh()->read_at);

        // Owner marks all remaining as read; other user's notification remains unread
        $this->actingAs($owner, 'sanctum')
            ->postJson('/api/v1/notifications/read-all')
            ->assertOk();

        $this->assertNotNull($notif2->fresh()->read_at);
        $this->assertNull($otherNotif->fresh()->read_at);
    }

    public function test_internal_notifications_block_customers_and_allow_internal_users(): void
    {
        $this->getJson('/api/v1/internal/notifications')->assertUnauthorized();

        $customer = $this->createUserWithRole(RoleName::Customer);
        $this->actingAs($customer, 'sanctum')
            ->getJson('/api/v1/internal/notifications')
            ->assertForbidden();

        $staff = $this->createUserWithRole(RoleName::Staff, 'st001');
        $notif = AppNotification::query()->create([
            'user_id' => $staff->id,
            'type' => 'complaint_update',
            'title' => 'Khiếu nại mới',
            'body' => 'Có khiếu nại mới.',
            'created_at' => now(),
        ]);

        $this->actingAs($staff, 'sanctum')
            ->getJson('/api/v1/internal/notifications')
            ->assertOk()
            ->assertJsonPath('unread_count', 1);

        $this->actingAs($staff, 'sanctum')
            ->patchJson("/api/v1/internal/notifications/{$notif->id}/read")
            ->assertOk();

        $this->assertNotNull($notif->fresh()->read_at);

        $notif2 = AppNotification::query()->create([
            'user_id' => $staff->id,
            'type' => 'complaint_update',
            'title' => 'Khiếu nại mới 2',
            'body' => 'Có khiếu nại mới 2.',
            'created_at' => now(),
        ]);

        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/internal/notifications/read-all')
            ->assertForbidden();

        $this->actingAs($staff, 'sanctum')
            ->postJson('/api/v1/internal/notifications/read-all')
            ->assertOk();

        $this->assertNotNull($notif2->fresh()->read_at);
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
