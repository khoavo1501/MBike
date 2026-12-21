<?php

namespace Tests\Unit\Modules\Promo;

use App\Modules\Promo\Models\Coupon;
use App\Modules\Promo\Models\CouponUsage;
use App\Modules\Promo\Services\CouponService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use RuntimeException;
use Tests\TestCase;

class CouponServiceTest extends TestCase
{
    use RefreshDatabase;

    private CouponService $service;

    protected function setUp(): void
    {
        parent::setUp();
        $this->service = new CouponService;
    }

    public function test_validates_percent_coupon_and_applies_max_discount(): void
    {
        Coupon::query()->create([
            'code' => 'PERCENT20',
            'type' => 'percent',
            'value' => 20,
            'min_order_value' => 1000000,
            'max_discount' => 300000,
            'per_user_limit' => 1,
            'starts_at' => now()->subDay(),
            'ends_at' => now()->addDay(),
            'is_active' => true,
        ]);

        $result = $this->service->validateAndCalculate('percent20', 10, 5000000);

        $this->assertTrue($result['valid']);
        $this->assertSame('PERCENT20', $result['code']);
        $this->assertSame(300000, $result['discount_amount']);
    }

    public function test_validates_fixed_coupon_and_caps_at_subtotal(): void
    {
        Coupon::query()->create([
            'code' => 'FIXED500K',
            'type' => 'fixed',
            'value' => 500000,
            'min_order_value' => 0,
            'per_user_limit' => 1,
            'starts_at' => now()->subDay(),
            'ends_at' => now()->addDay(),
            'is_active' => true,
        ]);

        $result = $this->service->validateAndCalculate('FIXED500K', 10, 350000);

        $this->assertTrue($result['valid']);
        $this->assertSame(350000, $result['discount_amount']);
    }

    public function test_rejects_inactive_expired_and_below_min_order_coupons(): void
    {
        Coupon::query()->create([
            'code' => 'INACTIVE10',
            'type' => 'percent',
            'value' => 10,
            'min_order_value' => 0,
            'per_user_limit' => 1,
            'starts_at' => now()->subDay(),
            'ends_at' => now()->addDay(),
            'is_active' => false,
        ]);

        Coupon::query()->create([
            'code' => 'EXPIRED10',
            'type' => 'percent',
            'value' => 10,
            'min_order_value' => 0,
            'per_user_limit' => 1,
            'starts_at' => now()->subDays(5),
            'ends_at' => now()->subDay(),
            'is_active' => true,
        ]);

        Coupon::query()->create([
            'code' => 'MIN2M',
            'type' => 'fixed',
            'value' => 100000,
            'min_order_value' => 2000000,
            'per_user_limit' => 1,
            'starts_at' => now()->subDay(),
            'ends_at' => now()->addDay(),
            'is_active' => true,
        ]);

        $this->assertFalse($this->service->validateAndCalculate('INACTIVE10', 1, 1000000)['valid']);
        $this->assertFalse($this->service->validateAndCalculate('EXPIRED10', 1, 1000000)['valid']);
        $this->assertFalse($this->service->validateAndCalculate('MIN2M', 1, 1500000)['valid']);
    }

    public function test_enforces_usage_limit_per_user_limit_and_idempotent_record_usage(): void
    {
        $coupon = Coupon::query()->create([
            'code' => 'LIMITED',
            'type' => 'fixed',
            'value' => 100000,
            'min_order_value' => 0,
            'usage_limit' => 2,
            'per_user_limit' => 1,
            'starts_at' => now()->subDay(),
            'ends_at' => now()->addDay(),
            'is_active' => true,
        ]);

        $this->service->recordUsage($coupon->id, 1, 101, 100000);
        // Recording the same order_id again must be idempotent
        $this->service->recordUsage($coupon->id, 1, 101, 100000);

        $this->assertSame(1, $coupon->fresh()->used_count);
        $this->assertSame(1, CouponUsage::query()->where('order_id', 101)->count());

        // Same user cannot exceed per_user_limit
        $this->assertFalse($this->service->validateAndCalculate('LIMITED', 1, 500000)['valid']);

        // Second user uses the second slot
        $this->assertTrue($this->service->validateAndCalculate('LIMITED', 2, 500000)['valid']);
        $this->service->recordUsage($coupon->id, 2, 102, 100000);
        $this->assertSame(2, $coupon->fresh()->used_count);

        // Third user is blocked by global usage_limit
        $this->assertFalse($this->service->validateAndCalculate('LIMITED', 3, 500000)['valid']);

        // Releasing usage decrements used_count
        $this->service->releaseUsage(102);
        $this->assertSame(1, $coupon->fresh()->used_count);
        $this->assertTrue($this->service->validateAndCalculate('LIMITED', 3, 500000)['valid']);
    }

    public function test_record_usage_throws_when_usage_limit_already_reached(): void
    {
        $coupon = Coupon::query()->create([
            'code' => 'FULL',
            'type' => 'fixed',
            'value' => 50000,
            'min_order_value' => 0,
            'usage_limit' => 1,
            'per_user_limit' => 1,
            'used_count' => 1,
            'starts_at' => now()->subDay(),
            'ends_at' => now()->addDay(),
            'is_active' => true,
        ]);

        $this->expectException(RuntimeException::class);
        $this->service->recordUsage($coupon->id, 99, 999, 50000);
    }
}

