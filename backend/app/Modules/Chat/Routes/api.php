<?php

use App\Modules\Chat\Http\Controllers\ChatMessageController;
use App\Modules\Chat\Http\Controllers\ChatSessionController;
use Illuminate\Support\Facades\Route;

Route::prefix('chat')->name('chat.')->group(function () {
    Route::post('/sessions', [ChatSessionController::class, 'store'])
        ->middleware('throttle:20,1')
        ->name('sessions.store');

    Route::get('/sessions/{id}/messages', [ChatMessageController::class, 'index'])
        ->whereNumber('id')
        ->middleware('throttle:60,1')
        ->name('messages.index');

    Route::post('/sessions/{id}/messages', [ChatMessageController::class, 'store'])
        ->whereNumber('id')
        ->middleware('throttle:30,1')
        ->name('messages.store');
});
