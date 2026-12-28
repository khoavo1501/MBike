<?php

use App\Modules\Catalog\Http\Controllers\BrandController;
use App\Modules\Catalog\Http\Controllers\CategoryController;
use App\Modules\Catalog\Http\Controllers\ProductController;
use Illuminate\Support\Facades\Route;

Route::get('products', [ProductController::class, 'index']);
Route::get('products/suggest', [ProductController::class, 'suggest']);
Route::get('products/{id}/related', [ProductController::class, 'related'])->whereNumber('id');
Route::get('products/{slug}', [ProductController::class, 'show'])->where('slug', '[A-Za-z0-9-]+');
Route::get('categories', [CategoryController::class, 'index']);
Route::get('brands', [BrandController::class, 'index']);

Route::middleware('auth:sanctum')->prefix('internal')->name('catalog.internal.')->group(function () {
    Route::middleware(['internal', 'role:staff|manager|admin'])->group(function () {
        Route::get('products', [ProductController::class, 'internalIndex']);
        Route::get('products/{product}', [ProductController::class, 'internalShow']);
        Route::get('categories', [CategoryController::class, 'index']);
        Route::get('categories/{category}', [CategoryController::class, 'show']);
        Route::get('brands', [BrandController::class, 'index']);
        Route::get('brands/{brand}', [BrandController::class, 'show']);
    });

    Route::middleware(['internal', 'role:manager|admin'])->group(function () {
        Route::post('products', [ProductController::class, 'store']);
        Route::put('products/{product}', [ProductController::class, 'update']);
        Route::delete('products/{product}', [ProductController::class, 'destroy']);
        Route::patch('products/{product}/status', [ProductController::class, 'setStatus']);
        Route::post('products/{product}/images', [ProductController::class, 'storeImage']);
        Route::put('products/{product}/images/{image}', [ProductController::class, 'updateImage']);
        Route::delete('products/{product}/images/{image}', [ProductController::class, 'destroyImage']);
        Route::post('products/{product}/variants', [ProductController::class, 'storeVariant']);
        Route::put('products/{product}/variants/{variant}', [ProductController::class, 'updateVariant']);
        Route::delete('products/{product}/variants/{variant}', [ProductController::class, 'destroyVariant']);

        Route::post('categories', [CategoryController::class, 'store']);
        Route::put('categories/{category}', [CategoryController::class, 'update']);
        Route::delete('categories/{category}', [CategoryController::class, 'destroy']);
        Route::post('brands', [BrandController::class, 'store']);
        Route::put('brands/{brand}', [BrandController::class, 'update']);
        Route::delete('brands/{brand}', [BrandController::class, 'destroy']);
    });
});
