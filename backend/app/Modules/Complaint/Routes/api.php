<?php

use App\Modules\Complaint\Http\Controllers\ComplaintController;
use App\Modules\Complaint\Http\Controllers\ReportController;
use Illuminate\Support\Facades\Route;

Route::middleware('auth:sanctum')->group(function () {
    Route::post('/complaints', [ComplaintController::class, 'store']);
    Route::get('/complaints', [ComplaintController::class, 'myComplaints']);
    Route::get('/complaints/{id}', [ComplaintController::class, 'showMy']);
    Route::post('/complaints/{id}/messages', [ComplaintController::class, 'addMyMessage']);

    Route::post('/reports', [ReportController::class, 'store']);

    Route::prefix('internal')->middleware('internal')->group(function () {
        Route::middleware('role:staff|manager')->group(function () {
            Route::get('/complaints', [ComplaintController::class, 'internalIndex']);
            Route::get('/complaints/{id}', [ComplaintController::class, 'internalShow']);
            Route::patch('/complaints/{id}/assign', [ComplaintController::class, 'assign']);
            Route::patch('/complaints/{id}/status', [ComplaintController::class, 'updateStatus']);
            Route::post('/complaints/{id}/messages', [ComplaintController::class, 'internalMessage']);
            Route::post('/complaints/{id}/escalate', [ComplaintController::class, 'escalate']);
            Route::post('/complaints/{id}/resolve', [ComplaintController::class, 'resolve']);
        });

        Route::middleware('role:admin')->group(function () {
            Route::get('/reports', [ReportController::class, 'internalIndex']);
            Route::get('/reports/{id}', [ReportController::class, 'internalShow']);
            Route::patch('/reports/{id}/status', [ReportController::class, 'updateStatus']);
            Route::post('/reports/{id}/resolve', [ReportController::class, 'resolve']);
        });
    });
});
