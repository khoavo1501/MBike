<?php

use App\Modules\Order\Http\Controllers\InternalOrderController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum', 'internal', 'role:staff|manager|admin'])
    ->prefix('internal/orders')
    ->name('orders.internal.')
    ->group(function (): void {
        Route::get('', [InternalOrderController::class, 'index'])->name('index');
        Route::get('{order}', [InternalOrderController::class, 'show'])
            ->whereNumber('order')
            ->name('show');

        Route::patch('{order}/confirm', [InternalOrderController::class, 'confirm'])
            ->whereNumber('order')
            ->name('confirm');
        Route::patch('{order}/reject', [InternalOrderController::class, 'reject'])
            ->whereNumber('order')
            ->name('reject');
        Route::patch('{order}/status', [InternalOrderController::class, 'updateStatus'])
            ->whereNumber('order')
            ->name('status');
    });

Route::middleware(['auth:sanctum', 'internal', 'role:staff'])
    ->prefix('internal/orders')
    ->name('orders.internal.')
    ->group(function (): void {
        Route::post('{order}/escalate', [InternalOrderController::class, 'escalate'])
            ->whereNumber('order')
            ->name('escalate');
    });
