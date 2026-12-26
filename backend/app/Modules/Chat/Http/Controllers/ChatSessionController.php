<?php

namespace App\Modules\Chat\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Chat\Http\Resources\ChatSessionResource;
use App\Modules\Chat\Models\ChatSession;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class ChatSessionController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        $user = $request->user('sanctum');
        $token = $user === null ? Str::random(64) : null;

        $session = ChatSession::query()->create([
            'user_id' => $user?->id,
            // Chỉ lưu hash SHA-256 của token phiên khách, không lưu token gốc.
            'guest_token' => $token === null ? null : hash('sha256', $token),
            'status' => 'bot',
            'created_at' => now(),
        ]);

        return (new ChatSessionResource($session))
            ->withToken($token)
            ->response()
            ->setStatusCode(201);
    }
}
