<?php

namespace Tests\Feature\Modules;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Promo\Models\Banner;
use App\Modules\Promo\Models\Coupon;
use App\Modules\Promo\Models\Page;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PromoFeatureTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
    }

    public function test_public_promo_endpoints_work_and_validate_contact(): void
    {
        Banner::query()->create([
            'title' => 'Hero Banner',
            'image_url' => 'https://example.com/banner.jpg',
            'position' => 'home_hero',
            'sort_order' => 1,
            'is_active' => true,
        ]);

        Page::query()->create([
            'slug' => 'warranty',
            'title' => 'Chính sách bảo hành',
            'content' => 'Bảo hành 24 tháng.',
            'is_published' => true,
        ]);

        $this->getJson('/api/v1/banners')->assertOk()->assertJsonCount(1, 'data');
        $this->getJson('/api/v1/pages/warranty')->assertOk()->assertJsonPath('data.slug', 'warranty');

        $this->postJson('/api/v1/contact', [])->assertUnprocessable();
        $this->postJson('/api/v1/contact', [
            'name' => 'Nguyen Van A',
            'email' => 'a@example.com',
            'message' => 'Tư vấn xe đạp road.',
        ])->assertCreated();
    }

    public function test_available_coupons_requires_auth(): void
    {
        $this->getJson('/api/v1/coupons/available')->assertUnauthorized();

        $customer = $this->createUserWithRole(RoleName::Customer);
        Coupon::query()->create([
            'code' => 'WELCOME10',
            'type' => 'percent',
            'value' => 10,
            'min_order_value' => 0,
            'per_user_limit' => 1,
            'starts_at' => now()->subDay(),
            'ends_at' => now()->addDay(),
            'is_active' => true,
        ]);

        $this->actingAs($customer, 'sanctum')
            ->getJson('/api/v1/coupons/available')
            ->assertOk()
            ->assertJsonCount(1, 'data');
    }

    public function test_internal_promo_routes_enforce_auth_and_manager_or_admin_role(): void
    {
        $this->getJson('/api/v1/internal/coupons')->assertUnauthorized();
        $this->getJson('/api/v1/internal/banners')->assertUnauthorized();
        $this->getJson('/api/v1/internal/pages')->assertUnauthorized();

        $customer = $this->createUserWithRole(RoleName::Customer);
        $this->actingAs($customer, 'sanctum')->getJson('/api/v1/internal/coupons')->assertForbidden();
        $this->actingAs($customer, 'sanctum')->getJson('/api/v1/internal/banners')->assertForbidden();
        $this->actingAs($customer, 'sanctum')->getJson('/api/v1/internal/pages')->assertForbidden();

        $staff = $this->createUserWithRole(RoleName::Staff, 'st001');
        $this->actingAs($staff, 'sanctum')->getJson('/api/v1/internal/coupons')->assertForbidden();
        $this->actingAs($staff, 'sanctum')->postJson('/api/v1/internal/banners', [])->assertForbidden();

        $manager = $this->createUserWithRole(RoleName::Manager, 'mg001');

        $this->actingAs($manager, 'sanctum')
            ->postJson('/api/v1/internal/coupons', ['code' => ''])
            ->assertUnprocessable();

        $couponRes = $this->actingAs($manager, 'sanctum')
            ->postJson('/api/v1/internal/coupons', [
                'code' => 'SALE50K',
                'type' => 'fixed',
                'value' => 50000,
                'min_order_value' => 500000,
                'starts_at' => now()->toIso8601String(),
                'ends_at' => now()->addDays(7)->toIso8601String(),
            ])
            ->assertCreated();

        $couponId = $couponRes->json('data.id');

        $this->actingAs($manager, 'sanctum')
            ->putJson("/api/v1/internal/coupons/{$couponId}", ['value' => 60000])
            ->assertOk()
            ->assertJsonPath('data.value', 60000);

        $this->actingAs($manager, 'sanctum')
            ->deleteJson("/api/v1/internal/coupons/{$couponId}")
            ->assertOk();

        $bannerRes = $this->actingAs($manager, 'sanctum')
            ->postJson('/api/v1/internal/banners', [
                'title' => 'Summer Sale',
                'image_url' => 'https://example.com/summer.jpg',
            ])
            ->assertCreated();

        $this->actingAs($manager, 'sanctum')
            ->deleteJson('/api/v1/internal/banners/'.$bannerRes->json('data.id'))
            ->assertOk();

        $pageRes = $this->actingAs($manager, 'sanctum')
            ->postJson('/api/v1/internal/pages', [
                'slug' => 'about',
                'title' => 'Về MBike',
                'content' => 'Giới thiệu cửa hàng.',
            ])
            ->assertCreated();

        $this->actingAs($manager, 'sanctum')
            ->deleteJson('/api/v1/internal/pages/'.$pageRes->json('data.id'))
            ->assertOk();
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

