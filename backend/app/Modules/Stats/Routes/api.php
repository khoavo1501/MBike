<?php

use App\Modules\Stats\Http\Controllers\StatsController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum', 'internal'])->prefix('internal')->group(function () {
    Route::get('/stats/overview', [StatsController::class, 'overview'])
        ->middleware('role:staff|manager|admin');
    Route::get('/stats/revenue', [StatsController::class, 'revenue'])
        ->middleware('role:manager|admin');
    Route::get('/stats/orders-by-status', [StatsController::class, 'ordersByStatus'])
        ->middleware('role:manager');
    Route::get('/stats/top-products', [StatsController::class, 'topProducts'])
        ->middleware('role:manager');
    Route::get('/stats/channels', [StatsController::class, 'channels'])
        ->middleware('role:manager');
    Route::get('/stats/users-growth', [StatsController::class, 'usersGrowth'])
        ->middleware('role:admin');
    Route::get('/exports/{type}', [StatsController::class, 'export'])
        ->middleware('role:manager|admin');
});
