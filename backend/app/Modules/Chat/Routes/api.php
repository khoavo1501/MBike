<?php

use App\Modules\Chat\Http\Controllers\ChatMessageController;
use App\Modules\Chat\Http\Controllers\ChatSessionController;
use App\Modules\Chat\Http\Controllers\InternalChatController;
use App\Modules\Chat\Http\Controllers\InternalKnowledgeController;
use Illuminate\Support\Facades\Route;

Route::prefix('chat')->name('chat.')->group(function () {
    Route::post('/sessions', [ChatSessionController::class, 'store'])
        ->middleware('throttle:chat-session-create')
        ->name('sessions.store');

    Route::get('/sessions', [ChatSessionController::class, 'index'])
        ->middleware(['auth:sanctum', 'throttle:chat-history'])
        ->name('sessions.index');

    Route::get('/sessions/{id}', [ChatSessionController::class, 'show'])
        ->whereNumber('id')
        ->middleware('throttle:chat-history')
        ->name('sessions.show');

    Route::post('/sessions/{id}/handoff', [ChatSessionController::class, 'handoff'])
        ->whereNumber('id')
        ->middleware('throttle:chat-handoff')
        ->name('sessions.handoff');

    Route::get('/sessions/{id}/messages', [ChatMessageController::class, 'index'])
        ->whereNumber('id')
        ->middleware('throttle:chat-history')
        ->name('messages.index');

    Route::post('/sessions/{id}/messages', [ChatMessageController::class, 'store'])
        ->whereNumber('id')
        ->middleware('throttle:chat-messages')
        ->name('messages.store');

    Route::post('/sessions/{id}/messages/stream', [ChatMessageController::class, 'stream'])
        ->whereNumber('id')
        ->middleware('throttle:chat-stream')
        ->name('messages.stream');

    Route::post('/messages/{id}/feedback', [ChatMessageController::class, 'storeFeedback'])
        ->whereNumber('id')
        ->middleware('throttle:chat-feedback')
        ->name('messages.feedback');
});

Route::middleware(['auth:sanctum', 'internal', 'throttle:chat-internal'])->group(function () {
    Route::prefix('internal/chat')
        ->name('chat.internal.')
        ->middleware('role:staff|manager|admin')
        ->group(function () {
            Route::get('/sessions', [InternalChatController::class, 'sessions'])
                ->name('sessions.index');

            Route::get('/sessions/{id}', [InternalChatController::class, 'show'])
                ->whereNumber('id')
                ->name('sessions.show');

            Route::get('/queue', [InternalChatController::class, 'queue'])
                ->name('queue');

            Route::post('/sessions/{id}/accept', [InternalChatController::class, 'accept'])
                ->whereNumber('id')
                ->name('sessions.accept');

            Route::post('/sessions/{id}/messages', [InternalChatController::class, 'storeMessage'])
                ->whereNumber('id')
                ->name('sessions.messages.store');

            Route::post('/sessions/{id}/close', [InternalChatController::class, 'close'])
                ->whereNumber('id')
                ->name('sessions.close');
        });

    Route::get('/internal/chat/logs', [InternalChatController::class, 'logs'])
        ->middleware('role:manager|admin')
        ->name('chat.internal.logs');

    Route::prefix('internal/knowledge')
        ->name('chat.internal.knowledge.')
        ->middleware('role:manager|admin')
        ->group(function () {
            Route::get('/documents', [InternalKnowledgeController::class, 'index'])
                ->name('documents.index');

            Route::post('/documents', [InternalKnowledgeController::class, 'store'])
                ->name('documents.store');

            Route::put('/documents/{id}', [InternalKnowledgeController::class, 'update'])
                ->whereNumber('id')
                ->name('documents.update');

            Route::delete('/documents/{id}', [InternalKnowledgeController::class, 'destroy'])
                ->whereNumber('id')
                ->name('documents.destroy');

            Route::post('/reindex', [InternalKnowledgeController::class, 'reindex'])
                ->middleware('throttle:chat-reindex')
                ->name('reindex');

            Route::get('/unanswered', [InternalKnowledgeController::class, 'unanswered'])
                ->name('unanswered');
        });
});
