<?php

use App\Modules\Promo\Http\Controllers\InternalBannerController;
use App\Modules\Promo\Http\Controllers\InternalCouponController;
use App\Modules\Promo\Http\Controllers\InternalPageController;
use App\Modules\Promo\Http\Controllers\PublicPromoController;
use Illuminate\Support\Facades\Route;

Route::get('/banners', [PublicPromoController::class, 'banners']);
Route::get('/pages/{slug}', [PublicPromoController::class, 'page']);
Route::post('/contact', [PublicPromoController::class, 'contact']);

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/coupons/available', [PublicPromoController::class, 'availableCoupons']);

    Route::prefix('internal')
        ->middleware(['internal', 'role:manager|admin'])
        ->group(function () {
            Route::get('/coupons', [InternalCouponController::class, 'index']);
            Route::post('/coupons', [InternalCouponController::class, 'store']);
            Route::put('/coupons/{id}', [InternalCouponController::class, 'update']);
            Route::delete('/coupons/{id}', [InternalCouponController::class, 'destroy']);

            Route::apiResource('banners', InternalBannerController::class)->except(['show']);
            Route::apiResource('pages', InternalPageController::class)->except(['show']);
        });
});
