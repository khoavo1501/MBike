<?php

use App\Modules\Account\Enums\SocialProvider;
use App\Modules\Account\Http\Controllers\AddressController;
use App\Modules\Account\Http\Controllers\AuditLogController;
use App\Modules\Account\Http\Controllers\AuthController;
use App\Modules\Account\Http\Controllers\CustomerManagementController;
use App\Modules\Account\Http\Controllers\EmailVerificationController;
use App\Modules\Account\Http\Controllers\InternalAuthController;
use App\Modules\Account\Http\Controllers\PasswordResetController;
use App\Modules\Account\Http\Controllers\ProfileController;
use App\Modules\Account\Http\Controllers\SessionController;
use App\Modules\Account\Http\Controllers\SocialAuthController;
use App\Modules\Account\Http\Controllers\StaffAccountController;
use Illuminate\Support\Facades\Route;

Route::prefix('auth')->group(function () {
    Route::post('/register', [AuthController::class, 'register'])
        ->middleware('throttle:10,1')
        ->name('auth.register');

    Route::post('/verify-email', [EmailVerificationController::class, 'verify'])
        ->middleware('throttle:10,1')
        ->name('auth.verify-email');

    Route::post('/resend-verification', [EmailVerificationController::class, 'resend'])
        ->middleware('throttle:5,1')
        ->name('auth.resend-verification');

    Route::post('/login', [AuthController::class, 'login'])
        ->middleware('throttle:10,1')
        ->name('auth.login');

    Route::post('/forgot-password', [PasswordResetController::class, 'forgot'])
        ->middleware('throttle:5,1')
        ->name('auth.forgot-password');

    Route::post('/verify-otp', [PasswordResetController::class, 'verifyOtp'])
        ->middleware('throttle:10,1')
        ->name('auth.verify-otp');

    Route::post('/reset-password', [PasswordResetController::class, 'reset'])
        ->middleware('throttle:10,1')
        ->name('auth.reset-password');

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

Route::middleware(['auth:sanctum', 'account.active'])->group(function () {
    Route::get('/me', [AuthController::class, 'me'])->name('auth.me');

    Route::middleware('role:customer')->group(function () {
        Route::put('/me', [ProfileController::class, 'update'])->name('me.update');
        Route::put('/me/password', [ProfileController::class, 'changePassword'])->name('me.password');
        Route::post('/me/avatar', [ProfileController::class, 'uploadAvatar'])->name('me.avatar');

        Route::prefix('me/sessions')->group(function () {
            Route::get('/', [SessionController::class, 'index'])->name('me.sessions.index');
            Route::post('/revoke-others', [SessionController::class, 'revokeOthers'])->name('me.sessions.revoke-others');
            Route::delete('/{id}', [SessionController::class, 'destroy'])->whereNumber('id')->name('me.sessions.destroy');
        });

        Route::prefix('me/addresses')->group(function () {
            Route::get('/', [AddressController::class, 'index'])->name('me.addresses.index');
            Route::post('/', [AddressController::class, 'store'])->name('me.addresses.store');
            Route::put('/{id}', [AddressController::class, 'update'])->whereNumber('id')->name('me.addresses.update');
            Route::delete('/{id}', [AddressController::class, 'destroy'])->whereNumber('id')->name('me.addresses.destroy');
            Route::patch('/{id}/default', [AddressController::class, 'setDefault'])->whereNumber('id')->name('me.addresses.default');
        });
    });
});

Route::prefix('internal')->group(function () {
    Route::post('/auth/login', [InternalAuthController::class, 'login'])
        ->middleware('throttle:10,1')
        ->name('internal.auth.login');

    Route::middleware(['auth:sanctum', 'internal'])->group(function () {
        Route::post('/auth/logout', [InternalAuthController::class, 'logout'])
            ->name('internal.auth.logout');
        Route::post('/auth/change-password', [InternalAuthController::class, 'changePassword'])
            ->name('internal.auth.change-password');
        Route::get('/me', [InternalAuthController::class, 'me'])
            ->name('internal.me');
        Route::put('/me', [InternalAuthController::class, 'updateMe'])
            ->name('internal.me.update');

        Route::prefix('me/sessions')->group(function () {
            Route::get('/', [SessionController::class, 'index'])->name('internal.me.sessions.index');
            Route::post('/revoke-others', [SessionController::class, 'revokeOthers'])->name('internal.me.sessions.revoke-others');
            Route::delete('/{id}', [SessionController::class, 'destroy'])->whereNumber('id')->name('internal.me.sessions.destroy');
        });

        Route::prefix('staff-accounts')
            ->middleware('role:admin|manager')
            ->group(function () {
                Route::get('/', [StaffAccountController::class, 'index'])
                    ->name('internal.staff-accounts.index');
                Route::post('/', [StaffAccountController::class, 'store'])
                    ->name('internal.staff-accounts.store');
                Route::get('/{id}', [StaffAccountController::class, 'show'])
                    ->whereNumber('id')
                    ->name('internal.staff-accounts.show');
                Route::put('/{id}', [StaffAccountController::class, 'update'])
                    ->whereNumber('id')
                    ->name('internal.staff-accounts.update');
                Route::post('/{id}/reset-password', [StaffAccountController::class, 'resetPassword'])
                    ->whereNumber('id')
                    ->name('internal.staff-accounts.reset-password');
                Route::patch('/{id}/status', [StaffAccountController::class, 'updateStatus'])
                    ->whereNumber('id')
                    ->name('internal.staff-accounts.status');
                Route::delete('/{id}', [StaffAccountController::class, 'destroy'])
                    ->whereNumber('id')
                    ->middleware('role:admin')
                    ->name('internal.staff-accounts.destroy');
            });

        Route::prefix('customers')
            ->middleware('role:admin|manager')
            ->group(function () {
                Route::get('/', [CustomerManagementController::class, 'index'])
                    ->name('internal.customers.index');
                Route::get('/{id}', [CustomerManagementController::class, 'show'])
                    ->whereNumber('id')
                    ->name('internal.customers.show');

                Route::middleware('role:admin')->group(function () {
                    Route::put('/{id}', [CustomerManagementController::class, 'update'])
                        ->whereNumber('id')
                        ->name('internal.customers.update');
                    Route::patch('/{id}/status', [CustomerManagementController::class, 'updateStatus'])
                        ->whereNumber('id')
                        ->name('internal.customers.status');
                    Route::delete('/{id}', [CustomerManagementController::class, 'destroy'])
                        ->whereNumber('id')
                        ->name('internal.customers.destroy');
                });
            });

        Route::get('/audit-logs', [AuditLogController::class, 'index'])
            ->middleware('role:admin')
            ->name('internal.audit-logs.index');
    });
});
