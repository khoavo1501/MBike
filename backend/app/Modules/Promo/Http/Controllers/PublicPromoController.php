<?php

namespace App\Modules\Promo\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Promo\Contracts\CouponServiceInterface;
use App\Modules\Promo\Models\Banner;
use App\Modules\Promo\Models\ContactMessage;
use App\Modules\Promo\Models\Page;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PublicPromoController extends Controller
{
    public function banners(Request $request): JsonResponse
    {
        $now = now();
        $query = Banner::query()
            ->where('is_active', true)
            ->where(fn ($q) => $q->whereNull('starts_at')->orWhere('starts_at', '<=', $now))
            ->where(fn ($q) => $q->whereNull('ends_at')->orWhere('ends_at', '>=', $now))
            ->orderBy('sort_order')
            ->orderByDesc('id');

        if ($request->filled('position')) {
            $query->where('position', $request->string('position'));
        }

        return response()->json(['data' => $query->get()]);
    }

    public function page(string $slug): JsonResponse
    {
        $page = Page::query()
            ->where('slug', $slug)
            ->where('is_published', true)
            ->firstOrFail();

        return response()->json(['data' => $page]);
    }

    public function contact(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:150'],
            'phone' => ['nullable', 'string', 'max:30'],
            'message' => ['required', 'string', 'max:2000'],
        ]);

        $contact = ContactMessage::query()->create([
            ...$validated,
            'status' => 'new',
            'created_at' => now(),
        ]);

        return response()->json([
            'message' => 'Đã tiếp nhận thông tin liên hệ. Chúng tôi sẽ phản hồi sớm nhất.',
            'data' => $contact,
        ], 201);
    }

    public function availableCoupons(Request $request, CouponServiceInterface $coupons): JsonResponse
    {
        $userId = (int) $request->user()->id;

        return response()->json([
            'data' => $coupons->listAvailableForUser($userId),
        ]);
    }
}

