<?php

use App\Modules\Account\Enums\SocialProvider;
use App\Modules\Account\Http\Controllers\AuthController;
use App\Modules\Account\Http\Controllers\SocialAuthController;
use Illuminate\Support\Facades\Route;

Route::prefix('auth')->group(function () {
    Route::post('/register', [AuthController::class, 'register'])
        ->middleware('throttle:10,1')
        ->name('auth.register');

    Route::post('/login', [AuthController::class, 'login'])
        ->middleware('throttle:10,1')
        ->name('auth.login');

    Route::prefix('social/{provider}')
        ->whereIn('provider', SocialProvider::values())
        ->middleware('throttle:20,1')
        ->group(function () {
            Route::get('/redirect', [SocialAuthController::class, 'redirect'])
                ->name('auth.social.redirect');
            Route::get('/callback', [SocialAuthController::class, 'callback'])
                ->name('auth.social.callback');
        });

    Route::post('/logout', [AuthController::class, 'logout'])
        ->middleware('auth:sanctum')
        ->name('auth.logout');
});

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/me', [AuthController::class, 'me'])->name('auth.me');
});
