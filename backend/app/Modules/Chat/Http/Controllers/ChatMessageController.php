<?php

namespace App\Modules\Chat\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Chat\Http\Requests\StoreChatMessageRequest;
use App\Modules\Chat\Http\Resources\ChatMessageResource;
use App\Modules\Chat\Models\ChatMessage;
use App\Modules\Chat\Models\ChatSession;
use App\Modules\Chat\Services\RagChatService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\ValidationException;

class ChatMessageController extends Controller
{
    public function index(Request $request, int $id): AnonymousResourceCollection
    {
        $session = ChatSession::query()->findOrFail($id);
        $this->authorizeSession($request, $session);

        $messages = ChatMessage::query()
            ->where('session_id', $session->id)
            ->orderByDesc('id')
            ->limit(200)
            ->get()
            ->reverse()
            ->values();

        return ChatMessageResource::collection($messages);
    }

    public function store(StoreChatMessageRequest $request, int $id, RagChatService $service): JsonResponse
    {
        $session = ChatSession::query()->findOrFail($id);
        $this->authorizeSession($request, $session);

        if ($session->status === 'closed') {
            throw ValidationException::withMessages([
                'session' => 'Phiên chat đã đóng.',
            ]);
        }

        $result = $service->sendMessage($session, (string) $request->validated('content'));

        return response()->json([
            'data' => [
                'user_message' => new ChatMessageResource($result['user_message']),
                'reply' => new ChatMessageResource($result['reply']),
            ],
        ], 201);
    }

    /**
     * Cho phép chủ phiên đã đăng nhập hoặc khách có đúng token phiên.
     */
    private function authorizeSession(Request $request, ChatSession $session): void
    {
        $user = $request->user('sanctum');

        if ($session->user_id !== null && $user !== null && (int) $user->id === (int) $session->user_id) {
            return;
        }

        $token = $request->header('X-Chat-Token') ?? $request->input('guest_token');

        if ($session->guest_token !== null && is_string($token) && $token !== '' && hash_equals($session->guest_token, hash('sha256', $token))) {
            return;
        }

        abort(403, 'Bạn không có quyền truy cập phiên chat này.');
    }
}
