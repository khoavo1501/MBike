<?php

namespace App\Modules\Promo\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Promo\Models\Page;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class InternalPageController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json([
            'data' => Page::query()->orderBy('slug')->get(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'slug' => ['required', 'string', 'max:100', 'unique:pages,slug'],
            'title' => ['required', 'string', 'max:255'],
            'content' => ['required', 'string'],
            'is_published' => ['boolean'],
        ]);

        $page = Page::query()->create([
            ...$validated,
            'is_published' => $validated['is_published'] ?? true,
            'updated_by' => $request->user()?->id,
        ]);

        return response()->json(['data' => $page], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $page = Page::query()->findOrFail($id);

        $validated = $request->validate([
            'slug' => ['sometimes', 'string', 'max:100', 'unique:pages,slug,'.$page->id],
            'title' => ['sometimes', 'string', 'max:255'],
            'content' => ['sometimes', 'string'],
            'is_published' => ['sometimes', 'boolean'],
        ]);

        $page->update([
            ...$validated,
            'updated_by' => $request->user()?->id,
        ]);

        return response()->json(['data' => $page->fresh()]);
    }

    public function destroy(int $id): JsonResponse
    {
        Page::query()->findOrFail($id)->delete();

        return response()->json(['message' => 'Đã xóa trang nội dung.']);
    }
}

