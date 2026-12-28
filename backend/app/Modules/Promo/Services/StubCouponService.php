<?php

namespace App\Modules\Promo\Services;

use App\Modules\Promo\Contracts\CouponServiceInterface;

/**
 * Stub implementation for P0-P2 so Order/Cart/POS can integrate before P3 DB CRUD is ready.
 */
class StubCouponService implements CouponServiceInterface
{
    /**
     * @var array<string, array<string, mixed>>
     */
    private const STUB_COUPONS = [
        'MBIKE10' => [
            'id' => 1,
            'code' => 'MBIKE10',
            'type' => 'percent',
            'value' => 10,
            'min_order_value' => 500000,
            'max_discount' => 500000,
            'description' => 'Giảm 10% (tối đa 500.000đ) cho đơn từ 500.000đ',
        ],
        'GIAM100K' => [
            'id' => 2,
            'code' => 'GIAM100K',
            'type' => 'fixed',
            'value' => 100000,
            'min_order_value' => 1000000,
            'max_discount' => null,
            'description' => 'Giảm 100.000đ cho đơn từ 1.000.000đ',
        ],
    ];

    public function validateAndCalculate(string $code, int $userId, int $orderSubtotal): array
    {
        $normalized = strtoupper(trim($code));

        if ($normalized === '' || ! isset(self::STUB_COUPONS[$normalized])) {
            return [
                'valid' => false,
                'coupon_id' => null,
                'code' => $normalized,
                'discount_amount' => 0,
                'message' => 'Mã giảm giá không tồn tại hoặc đã hết hạn.',
            ];
        }

        $coupon = self::STUB_COUPONS[$normalized];
        $minOrder = (int) $coupon['min_order_value'];

        if ($orderSubtotal < $minOrder) {
            return [
                'valid' => false,
                'coupon_id' => null,
                'code' => $normalized,
                'discount_amount' => 0,
                'message' => sprintf('Đơn hàng tối thiểu %s đ để áp dụng mã %s.', number_format($minOrder, 0, ',', '.'), $normalized),
            ];
        }

        $discount = $this->calculateDiscount($coupon, $orderSubtotal);

        return [
            'valid' => true,
            'coupon_id' => (int) $coupon['id'],
            'code' => $normalized,
            'discount_amount' => $discount,
            'message' => 'Áp dụng mã giảm giá thành công.',
        ];
    }

    public function recordUsage(int $couponId, int $userId, int $orderId, int $discountAmount): void
    {
        // No-op in stub; real persistence will be added in P3.
    }

    public function releaseUsage(int $orderId): void
    {
        // No-op in stub; real persistence will be added in P3.
    }

    public function listAvailableForUser(int $userId): array
    {
        return array_values(self::STUB_COUPONS);
    }

    /**
     * @param  array<string, mixed>  $coupon
     */
    private function calculateDiscount(array $coupon, int $orderSubtotal): int
    {
        if ($coupon['type'] === 'percent') {
            $discount = (int) floor($orderSubtotal * ((int) $coupon['value']) / 100);
            if ($coupon['max_discount'] !== null) {
                $discount = min($discount, (int) $coupon['max_discount']);
            }

            return min($discount, $orderSubtotal);
        }

        return min((int) $coupon['value'], $orderSubtotal);
    }
}
