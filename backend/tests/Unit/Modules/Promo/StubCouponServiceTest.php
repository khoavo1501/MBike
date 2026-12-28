<?php

namespace Tests\Unit\Modules\Promo;

use App\Modules\Promo\Services\StubCouponService;
use PHPUnit\Framework\TestCase;

class StubCouponServiceTest extends TestCase
{
    private StubCouponService $service;

    protected function setUp(): void
    {
        parent::setUp();
        $this->service = new StubCouponService;
    }

    public function test_validates_percent_coupon_and_respects_max_discount(): void
    {
        $result = $this->service->validateAndCalculate('mbike10', 1, 10000000);

        $this->assertTrue($result['valid']);
        $this->assertSame('MBIKE10', $result['code']);
        $this->assertSame(500000, $result['discount_amount']);
        $this->assertNotNull($result['coupon_id']);
    }

    public function test_validates_fixed_coupon(): void
    {
        $result = $this->service->validateAndCalculate('GIAM100K', 1, 1500000);

        $this->assertTrue($result['valid']);
        $this->assertSame(100000, $result['discount_amount']);
    }

    public function test_rejects_coupon_when_subtotal_below_minimum(): void
    {
        $result = $this->service->validateAndCalculate('GIAM100K', 1, 500000);

        $this->assertFalse($result['valid']);
        $this->assertSame(0, $result['discount_amount']);
        $this->assertNull($result['coupon_id']);
    }

    public function test_rejects_unknown_coupon(): void
    {
        $result = $this->service->validateAndCalculate('INVALID_CODE', 1, 2000000);

        $this->assertFalse($result['valid']);
        $this->assertSame(0, $result['discount_amount']);
    }

    public function test_lists_available_stub_coupons(): void
    {
        $coupons = $this->service->listAvailableForUser(1);

        $this->assertCount(2, $coupons);
    }
}
