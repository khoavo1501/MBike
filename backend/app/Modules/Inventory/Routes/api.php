<?php

use App\Modules\Inventory\Http\Controllers\InventoryController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum', 'internal', 'role:staff|manager|admin'])
    ->prefix('internal/inventory')
    ->name('inventory.internal.')
    ->group(function (): void {
        Route::get('', [InventoryController::class, 'index'])->name('index');
        Route::get('low-stock', [InventoryController::class, 'lowStock'])->name('low-stock');
        Route::get('documents', [InventoryController::class, 'documents'])->name('documents.index');
        Route::get('documents/{documentId}', [InventoryController::class, 'showDocument'])->name('documents.show');
        Route::get('{variantId}/movements', [InventoryController::class, 'movements'])->name('movements.index');
        Route::post('receipts', [InventoryController::class, 'receive'])->name('receipts.store');
        Route::post('issues', [InventoryController::class, 'issue'])->name('issues.store');
        Route::post('adjustments', [InventoryController::class, 'requestAdjustment'])->name('adjustments.store');
    });

Route::middleware(['auth:sanctum', 'internal', 'role:manager'])
    ->prefix('internal/inventory')
    ->name('inventory.internal.')
    ->group(function (): void {
        Route::patch('adjustments/{documentId}/approve', [InventoryController::class, 'reviewAdjustment'])
            ->name('adjustments.review');
    });
