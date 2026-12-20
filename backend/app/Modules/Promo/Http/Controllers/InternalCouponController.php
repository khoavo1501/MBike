<?php

namespace App\Modules\Promo\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Promo\Models\Coupon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class InternalCouponController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = Coupon::query()->orderByDesc('id');

        if ($request->filled('q')) {
            $q = strtoupper(trim((string) $request->input('q')));
            $query->whereRaw('UPPER(code) LIKE ?', ["%{$q}%"]);
        }

        if ($request->filled('is_active')) {
            $query->where('is_active', filter_var($request->input('is_active'), FILTER_VALIDATE_BOOLEAN));
        }

        return response()->json($query->paginate(20));
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:50', 'unique:coupons,code'],
            'type' => ['required', 'in:percent,fixed'],
            'value' => ['required', 'integer', 'min:1'],
            'min_order_value' => ['nullable', 'integer', 'min:0'],
            'max_discount' => ['nullable', 'integer', 'min:0'],
            'usage_limit' => ['nullable', 'integer', 'min:1'],
            'per_user_limit' => ['nullable', 'integer', 'min:1'],
            'starts_at' => ['required', 'date'],
            'ends_at' => ['required', 'date', 'after:starts_at'],
            'is_active' => ['boolean'],
        ]);

        if ($validated['type'] === 'percent' && $validated['value'] > 100) {
            return response()->json(['message' => 'Giá trị phần trăm không được vượt quá 100.'], 422);
        }

        $coupon = Coupon::query()->create([
            ...$validated,
            'code' => strtoupper(trim($validated['code'])),
            'min_order_value' => $validated['min_order_value'] ?? 0,
            'per_user_limit' => $validated['per_user_limit'] ?? 1,
            'is_active' => $validated['is_active'] ?? true,
            'created_by' => $request->user()?->id,
        ]);

        return response()->json(['data' => $coupon], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $coupon = Coupon::query()->findOrFail($id);

        $validated = $request->validate([
            'code' => ['sometimes', 'string', 'max:50', 'unique:coupons,code,'.$coupon->id],
            'type' => ['sometimes', 'in:percent,fixed'],
            'value' => ['sometimes', 'integer', 'min:1'],
            'min_order_value' => ['nullable', 'integer', 'min:0'],
            'max_discount' => ['nullable', 'integer', 'min:0'],
            'usage_limit' => ['nullable', 'integer', 'min:1'],
            'per_user_limit' => ['sometimes', 'integer', 'min:1'],
            'starts_at' => ['sometimes', 'date'],
            'ends_at' => ['sometimes', 'date'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        if (isset($validated['code'])) {
            $validated['code'] = strtoupper(trim($validated['code']));
        }

        $coupon->update($validated);

        return response()->json(['data' => $coupon->fresh()]);
    }

    public function destroy(int $id): JsonResponse
    {
        $coupon = Coupon::query()->findOrFail($id);
        $coupon->update(['is_active' => false]);

        return response()->json(['message' => 'Đã vô hiệu hóa mã giảm giá.']);
    }
}

