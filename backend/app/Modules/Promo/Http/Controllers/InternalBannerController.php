<?php

namespace App\Modules\Promo\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Promo\Models\Banner;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class InternalBannerController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json([
            'data' => Banner::query()->orderBy('sort_order')->orderByDesc('id')->get(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'image_url' => ['required', 'string', 'max:500'],
            'link_url' => ['nullable', 'string', 'max:500'],
            'position' => ['nullable', 'string', 'max:50'],
            'sort_order' => ['nullable', 'integer'],
            'starts_at' => ['nullable', 'date'],
            'ends_at' => ['nullable', 'date'],
            'is_active' => ['boolean'],
        ]);

        $banner = Banner::query()->create([
            ...$validated,
            'position' => $validated['position'] ?? 'home_hero',
            'sort_order' => $validated['sort_order'] ?? 0,
            'is_active' => $validated['is_active'] ?? true,
        ]);

        return response()->json(['data' => $banner], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $banner = Banner::query()->findOrFail($id);

        $validated = $request->validate([
            'title' => ['sometimes', 'string', 'max:255'],
            'image_url' => ['sometimes', 'string', 'max:500'],
            'link_url' => ['nullable', 'string', 'max:500'],
            'position' => ['sometimes', 'string', 'max:50'],
            'sort_order' => ['sometimes', 'integer'],
            'starts_at' => ['nullable', 'date'],
            'ends_at' => ['nullable', 'date'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $banner->update($validated);

        return response()->json(['data' => $banner->fresh()]);
    }

    public function destroy(int $id): JsonResponse
    {
        Banner::query()->findOrFail($id)->delete();

        return response()->json(['message' => 'Đã xóa banner.']);
    }
}

