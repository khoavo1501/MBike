<?php

use App\Modules\Cart\Http\Controllers\CartController;
use App\Modules\Cart\Http\Controllers\CheckoutQuoteController;
use App\Modules\Cart\Http\Controllers\WishlistController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum', 'role:customer'])->group(function (): void {
    Route::get('/cart', [CartController::class, 'show']);
    Route::post('/cart/items', [CartController::class, 'add']);
    Route::put('/cart/items/{id}', [CartController::class, 'update'])->whereNumber('id');
    Route::delete('/cart/items/{id}', [CartController::class, 'delete'])->whereNumber('id');
    Route::delete('/cart', [CartController::class, 'clear']);
    Route::post('/cart/merge', [CartController::class, 'merge']);
    Route::post('/cart/coupon', [CartController::class, 'applyCoupon']);
    Route::delete('/cart/coupon', [CartController::class, 'removeCoupon']);

    Route::post('/checkout/quote', CheckoutQuoteController::class);

    Route::get('/wishlist', [WishlistController::class, 'index']);
    Route::post('/wishlist/{productId}', [WishlistController::class, 'store'])->whereNumber('productId');
    Route::delete('/wishlist/{productId}', [WishlistController::class, 'destroy'])->whereNumber('productId');
});
