<?php

namespace App\Modules\Catalog\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Http\Requests\StoreBrandRequest;
use App\Modules\Catalog\Http\Requests\UpdateBrandRequest;
use App\Modules\Catalog\Http\Resources\BrandResource;
use App\Modules\Catalog\Models\Brand;

class BrandController extends Controller
{
    public function index()
    {
        return BrandResource::collection(Brand::query()->orderBy('name')->get());
    }

    public function show(Brand $brand)
    {
        return new BrandResource($brand);
    }

    public function store(StoreBrandRequest $request)
    {
        return (new BrandResource(Brand::create($request->validated())))->response()->setStatusCode(201);
    }

    public function update(UpdateBrandRequest $request, Brand $brand)
    {
        $brand->update($request->validated());

        return new BrandResource($brand);
    }

    public function destroy(Brand $brand)
    {
        if ($brand->products()->exists()) {
            return response()->json(['message' => 'Brand has products and cannot be deleted.'], 409);
        }
        $brand->delete();

        return response()->json(['message' => 'Brand deleted.']);
    }
}
