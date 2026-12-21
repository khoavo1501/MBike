<?php

use App\Modules\Review\Http\Controllers\ReviewController;
use Illuminate\Support\Facades\Route;

Route::get('/products/{id}/reviews', [ReviewController::class, 'indexByProduct']);

Route::middleware('auth:sanctum')->group(function () {
    Route::post('/products/{id}/reviews', [ReviewController::class, 'store']);
    Route::put('/reviews/{id}', [ReviewController::class, 'update']);
    Route::delete('/reviews/{id}', [ReviewController::class, 'destroy']);

    Route::prefix('internal')
        ->middleware(['internal', 'role:staff|manager'])
        ->group(function () {
            Route::get('/reviews', [ReviewController::class, 'internalIndex']);
            Route::post('/reviews/{id}/reply', [ReviewController::class, 'reply']);
            Route::patch('/reviews/{id}/visibility', [ReviewController::class, 'toggleVisibility'])
                ->middleware('role:manager');
        });
});
