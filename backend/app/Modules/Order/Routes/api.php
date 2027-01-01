<?php

use App\Modules\Order\Http\Controllers\InternalOrderController;
use App\Modules\Order\Http\Controllers\InternalOrderRequestController;
use App\Modules\Order\Http\Controllers\OrderController;
use App\Modules\Order\Http\Controllers\PosController;
use App\Modules\Payment\Http\Controllers\PaymentController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum', 'internal', 'role:staff|manager|admin'])
    ->prefix('internal/pos/orders')
    ->name('orders.internal.pos.')
    ->group(function (): void {
        Route::post('cash', [PosController::class, 'storeCashSale'])->name('cash.store');
        Route::post('stripe', [PosController::class, 'startStripeSale'])->name('stripe.store');
    });

Route::middleware(['auth:sanctum', 'internal', 'role:staff|manager|admin'])
    ->get('/internal/pos/bills/{order}/pdf', [PosController::class, 'downloadBillPdf'])
    ->whereNumber('order')
    ->name('orders.internal.pos.bills.pdf');

Route::middleware(['auth:sanctum', 'internal', 'role:staff|manager|admin'])
    ->post('/internal/pos/bills/{order}/void-request', [PosController::class, 'requestVoid'])
    ->whereNumber('order')
    ->name('orders.internal.pos.bills.void-request');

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

Route::middleware(['auth:sanctum', 'internal', 'role:manager'])
    ->prefix('internal/orders')
    ->name('orders.internal.')
    ->group(function (): void {
        Route::post('{order}/approve-special', [InternalOrderController::class, 'approveSpecial'])
            ->whereNumber('order')
            ->name('approve-special');
    });

Route::middleware(['auth:sanctum', 'internal', 'role:manager'])
    ->prefix('internal/order-requests')
    ->name('orders.internal.requests.')
    ->group(function (): void {
        Route::get('', [InternalOrderRequestController::class, 'index'])->name('index');
        Route::patch('{id}', [InternalOrderRequestController::class, 'update'])
            ->whereNumber('id')
            ->name('update');
    });

Route::middleware(['auth:sanctum', 'internal', 'role:manager'])->group(function (): void {
    Route::post('/internal/orders/{id}/refund', [PaymentController::class, 'refundOrder'])
        ->whereNumber('id');
    Route::post('/internal/payments/{id}/refund', [PaymentController::class, 'refundPayment'])
        ->whereNumber('id');
});

Route::middleware(['auth:sanctum', 'internal', 'role:staff'])
    ->prefix('internal/orders')
    ->name('orders.internal.')
    ->group(function (): void {
        Route::post('{order}/escalate', [InternalOrderController::class, 'escalate'])
            ->whereNumber('order')
            ->name('escalate');
    });

Route::middleware(['auth:sanctum', 'role:customer'])->group(function (): void {
    Route::post('/payments/stripe/intent', [PaymentController::class, 'intent']);
    Route::get('/orders/{id}/payment', [PaymentController::class, 'show'])->whereNumber('id');
    Route::get('/orders/{id}/invoice', [PaymentController::class, 'invoice'])->whereNumber('id');
    Route::get('/orders', [OrderController::class, 'index']);
    Route::post('/orders', [OrderController::class, 'store']);
    Route::get('/orders/{id}/timeline', [OrderController::class, 'timeline'])->whereNumber('id');
    Route::get('/orders/{id}', [OrderController::class, 'show'])->whereNumber('id');
    Route::put('/orders/{id}', [OrderController::class, 'update'])->whereNumber('id');
    Route::post('/orders/{id}/cancel', [OrderController::class, 'cancel'])->whereNumber('id');
    Route::post('/orders/{id}/return-request', [OrderController::class, 'requestChange'])->whereNumber('id');
});

Route::post('/webhooks/stripe', [PaymentController::class, 'webhook']);
