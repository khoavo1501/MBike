<?php

namespace App\Modules\Promo\Services;

use App\Modules\Promo\Contracts\CouponServiceInterface;
use App\Modules\Promo\Models\Coupon;
use App\Modules\Promo\Models\CouponUsage;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class CouponService implements CouponServiceInterface
{
    public function validateAndCalculate(string $code, int $userId, int $orderSubtotal): array
    {
        $normalizedCode = strtoupper(trim($code));

        if ($normalizedCode === '') {
            return $this->invalid($normalizedCode, 'Vui lòng nhập mã giảm giá.');
        }

        $coupon = Coupon::query()->whereRaw('UPPER(code) = ?', [$normalizedCode])->first();

        if (! $coupon || ! $coupon->is_active) {
            return $this->invalid($normalizedCode, 'Mã giảm giá không tồn tại hoặc đã ngừng áp dụng.');
        }

        $now = now();
        if ($coupon->starts_at && $coupon->starts_at->gt($now)) {
            return $this->invalid($coupon->code, 'Mã giảm giá chưa đến thời gian áp dụng.');
        }

        if ($coupon->ends_at && $coupon->ends_at->lt($now)) {
            return $this->invalid($coupon->code, 'Mã giảm giá đã hết hạn.');
        }

        if ($orderSubtotal < $coupon->min_order_value) {
            return $this->invalid(
                $coupon->code,
                sprintf('Đơn hàng tối thiểu %s₫ để áp dụng mã này.', number_format($coupon->min_order_value))
            );
        }

        if ($coupon->usage_limit !== null && $coupon->used_count >= $coupon->usage_limit) {
            return $this->invalid($coupon->code, 'Mã giảm giá đã hết lượt sử dụng.');
        }

        $userUsed = CouponUsage::query()
            ->where('coupon_id', $coupon->id)
            ->where('user_id', $userId)
            ->count();

        if ($userUsed >= $coupon->per_user_limit) {
            return $this->invalid($coupon->code, 'Bạn đã sử dụng hết lượt cho mã giảm giá này.');
        }

        $discount = $coupon->type === 'percent'
            ? (int) floor($orderSubtotal * $coupon->value / 100)
            : $coupon->value;

        if ($coupon->type === 'percent' && $coupon->max_discount !== null) {
            $discount = min($discount, $coupon->max_discount);
        }

        $discount = max(0, min($discount, $orderSubtotal));

        return [
            'valid' => true,
            'coupon_id' => $coupon->id,
            'code' => $coupon->code,
            'discount_amount' => $discount,
            'message' => 'Áp dụng mã giảm giá thành công.',
        ];
    }

    public function recordUsage(int $couponId, int $userId, int $orderId, int $discountAmount): void
    {
        DB::transaction(function () use ($couponId, $userId, $orderId, $discountAmount): void {
            $coupon = Coupon::query()->lockForUpdate()->findOrFail($couponId);

            $existing = CouponUsage::query()->where('order_id', $orderId)->first();
            if ($existing) {
                return;
            }

            if ($coupon->usage_limit !== null && $coupon->used_count >= $coupon->usage_limit) {
                throw new RuntimeException('Mã giảm giá đã hết lượt sử dụng.');
            }

            CouponUsage::query()->create([
                'coupon_id' => $coupon->id,
                'user_id' => $userId,
                'order_id' => $orderId,
                'discount_amount' => $discountAmount,
                'used_at' => now(),
            ]);

            $coupon->increment('used_count');
        });
    }

    public function releaseUsage(int $orderId): void
    {
        DB::transaction(function () use ($orderId): void {
            $usage = CouponUsage::query()->where('order_id', $orderId)->lockForUpdate()->first();
            if (! $usage) {
                return;
            }

            $coupon = Coupon::query()->lockForUpdate()->find($usage->coupon_id);
            $usage->delete();

            if ($coupon && $coupon->used_count > 0) {
                $coupon->decrement('used_count');
            }
        });
    }

    public function listAvailableForUser(int $userId): array
    {
        $now = now();

        $coupons = Coupon::query()
            ->where('is_active', true)
            ->where('starts_at', '<=', $now)
            ->where('ends_at', '>=', $now)
            ->where(function ($query): void {
                $query->whereNull('usage_limit')
                    ->orWhereColumn('used_count', '<', 'usage_limit');
            })
            ->orderBy('ends_at')
            ->get();

        $usedByUser = CouponUsage::query()
            ->where('user_id', $userId)
            ->selectRaw('coupon_id, COUNT(*) as total')
            ->groupBy('coupon_id')
            ->pluck('total', 'coupon_id');

        return $coupons
            ->filter(fn (Coupon $coupon) => ($usedByUser[$coupon->id] ?? 0) < $coupon->per_user_limit)
            ->map(fn (Coupon $coupon) => [
                'id' => $coupon->id,
                'code' => $coupon->code,
                'type' => $coupon->type,
                'value' => $coupon->value,
                'min_order_value' => $coupon->min_order_value,
                'max_discount' => $coupon->max_discount,
                'ends_at' => $coupon->ends_at?->toIso8601String(),
            ])
            ->values()
            ->all();
    }

    /**
     * @return array{valid: bool, coupon_id: null, code: string, discount_amount: int, message: string}
     */
    private function invalid(string $code, string $message): array
    {
        return [
            'valid' => false,
            'coupon_id' => null,
            'code' => $code,
            'discount_amount' => 0,
            'message' => $message,
        ];
    }
}
