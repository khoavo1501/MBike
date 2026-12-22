<?php

namespace App\Modules\Promo\Contracts;

interface CouponServiceInterface
{
    /**
     * Validate a coupon code for a given user and order subtotal, and compute discount amount.
     *
     * @return array{
     *     valid: bool,
     *     coupon_id: int|null,
     *     code: string,
     *     discount_amount: int,
     *     message: string
     * }
     */
    public function validateAndCalculate(string $code, int $userId, int $orderSubtotal): array;

    /**
     * Record coupon usage when an order is placed.
     */
    public function recordUsage(int $couponId, int $userId, int $orderId, int $discountAmount): void;

    /**
     * Release coupon usage when an order is cancelled or rejected.
     */
    public function releaseUsage(int $orderId): void;

    /**
     * List currently active/available coupons for a customer.
     *
     * @return array<int, array<string, mixed>>
     */
    public function listAvailableForUser(int $userId): array;
}
