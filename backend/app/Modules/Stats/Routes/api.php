<?php

use App\Modules\Stats\Http\Controllers\StatsController;
use Illuminate\Support\Facades\Route;

Route::middleware('auth:sanctum')->prefix('internal')->group(function () {
    Route::get('/stats/overview', [StatsController::class, 'overview']);
    Route::get('/stats/revenue', [StatsController::class, 'revenue']);
    Route::get('/stats/orders-by-status', [StatsController::class, 'ordersByStatus']);
    Route::get('/stats/top-products', [StatsController::class, 'topProducts']);
    Route::get('/stats/channels', [StatsController::class, 'channels']);
    Route::get('/stats/users-growth', [StatsController::class, 'usersGrowth']);
    Route::get('/exports/{type}', [StatsController::class, 'export']);
});

