<?php

use App\Modules\Inventory\Http\Controllers\InventoryController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum', 'internal', 'role:staff|manager|admin'])
    ->prefix('internal/inventory')
    ->name('inventory.internal.')
    ->group(function (): void {
        Route::get('', [InventoryController::class, 'index'])->name('index');
        Route::get('low-stock', [InventoryController::class, 'lowStock'])->name('low-stock');
        Route::post('receipts', [InventoryController::class, 'receive'])->name('receipts.store');
        Route::post('issues', [InventoryController::class, 'issue'])->name('issues.store');
    });
