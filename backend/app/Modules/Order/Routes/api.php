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
    });
