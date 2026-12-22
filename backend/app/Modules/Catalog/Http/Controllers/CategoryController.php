<?php

namespace App\Modules\Catalog\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Http\Requests\StoreCategoryRequest;
use App\Modules\Catalog\Http\Requests\UpdateCategoryRequest;
use App\Modules\Catalog\Http\Resources\CategoryResource;
use App\Modules\Catalog\Models\Category;
use Illuminate\Http\Request;

class CategoryController extends Controller
{
    public function index(Request $request)
    {
        $query = Category::query();
        if (! $request->is('api/v1/internal/*')) {
            $query->active();
        }
        $categories = $query->orderBy('sort_order')->orderBy('id')->get()->groupBy(fn (Category $category) => $category->parent_id ?? 'root');
        $buildTree = function ($parentId) use (&$buildTree, $categories) {
            return $categories->get($parentId ?? 'root', collect())->map(function (Category $category) use (&$buildTree) {
                $category->setRelation('children', $buildTree($category->id));

                return $category;
            });
        };

        return CategoryResource::collection($buildTree(null));
    }

    public function show(Category $category)
    {
        return new CategoryResource($category->load('children'));
    }

    public function store(StoreCategoryRequest $request)
    {
        $category = Category::create($request->validated());

        return (new CategoryResource($category))->response()->setStatusCode(201);
    }

    public function update(UpdateCategoryRequest $request, Category $category)
    {
        $data = $request->validated();
        $parentId = $data['parent_id'] ?? null;
        $seen = [$category->id];
        while ($parentId !== null) {
            if (in_array((int) $parentId, $seen, true)) {
                return response()->json(['message' => 'A category cannot be its own ancestor.'], 422);
            }
            $seen[] = (int) $parentId;
            $parentId = Category::query()->whereKey($parentId)->value('parent_id');
        }
        $category->update($data);

        return new CategoryResource($category->fresh('children'));
    }

    public function destroy(Category $category)
    {
        if ($category->products()->exists() || $category->children()->exists()) {
            return response()->json(['message' => 'Category has products or child categories and cannot be deleted.'], 409);
        }
        $category->delete();

        return response()->json(['message' => 'Category deleted.']);
    }
}
