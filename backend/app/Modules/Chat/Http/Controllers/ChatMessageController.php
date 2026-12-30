<?php

namespace App\Modules\Chat\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Chat\Http\Controllers\Concerns\AuthorizesChatSession;
use App\Modules\Chat\Http\Requests\StoreChatFeedbackRequest;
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
    use AuthorizesChatSession;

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
                'reply' => $result['reply'] ? new ChatMessageResource($result['reply']) : null,
            ],
        ], 201);
    }

    public function storeFeedback(StoreChatFeedbackRequest $request, int $id): ChatMessageResource
    {
        $message = ChatMessage::query()->findOrFail($id);
        $session = ChatSession::query()->findOrFail($message->session_id);
        $this->authorizeSession($request, $session);

        if ($message->sender_type !== 'bot') {
            throw ValidationException::withMessages([
                'message' => 'Chỉ có thể đánh giá câu trả lời của bot.',
            ]);
        }

        $message->update(['feedback' => (string) $request->validated('feedback')]);

        return new ChatMessageResource($message->fresh());
    }
}
