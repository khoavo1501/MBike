<?php

namespace App\Modules\Chat\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Chat\Http\Controllers\Concerns\AuthorizesChatSession;
use App\Modules\Chat\Http\Requests\StoreChatFeedbackRequest;
use App\Modules\Chat\Http\Requests\StoreChatMessageRequest;
use App\Modules\Chat\Http\Resources\ChatMessageResource;
use App\Modules\Chat\Models\ChatMessage;
use App\Modules\Chat\Models\ChatSession;
use App\Modules\Chat\Services\PromptGuard;
use App\Modules\Chat\Services\RagChatService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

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

    public function store(StoreChatMessageRequest $request, int $id, RagChatService $service, PromptGuard $guard): JsonResponse
    {
        $session = ChatSession::query()->findOrFail($id);
        $this->authorizeSession($request, $session);

        if ($session->status === 'closed') {
            throw ValidationException::withMessages([
                'session' => 'Phiên chat đã đóng.',
            ]);
        }

        $content = (string) $request->validated('content');
        $guard->assertSafe($content);

        $result = $service->sendMessage($session, $content);

        return response()->json([
            'data' => [
                'user_message' => new ChatMessageResource($result['user_message']),
                'reply' => $result['reply'] ? new ChatMessageResource($result['reply']) : null,
            ],
        ], 201);
    }

    public function stream(StoreChatMessageRequest $request, int $id, RagChatService $service, PromptGuard $guard): StreamedResponse
    {
        $session = ChatSession::query()->findOrFail($id);
        $this->authorizeSession($request, $session);

        if ($session->status === 'closed') {
            throw ValidationException::withMessages([
                'session' => 'Phiên chat đã đóng.',
            ]);
        }

        $content = (string) $request->validated('content');
        $guard->assertSafe($content);

        return response()->stream(function () use ($service, $session, $content): void {
            $send = function (string $event, array $payload): void {
                echo "event: {$event}\n";
                echo 'data: '.json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)."\n\n";

                if (ob_get_level() > 0) {
                    @ob_flush();
                }

                flush();
            };

            try {
                foreach ($service->streamMessage($session, $content) as $item) {
                    if ($item['type'] === 'user_message') {
                        $send('user_message', [
                            'data' => ['user_message' => new ChatMessageResource($item['user_message'])],
                        ]);
                    } elseif ($item['type'] === 'delta') {
                        $send('delta', ['delta' => $item['text']]);
                    } elseif ($item['type'] === 'done') {
                        $send('done', [
                            'data' => [
                                'reply' => $item['reply'] ? new ChatMessageResource($item['reply']) : null,
                            ],
                        ]);
                    }
                }
            } catch (Throwable $exception) {
                report($exception);
                $send('error', ['message' => 'Không thể hoàn tất câu trả lời. Vui lòng thử lại.']);
            }
        }, 200, [
            'Content-Type' => 'text/event-stream; charset=UTF-8',
            'Cache-Control' => 'no-cache, no-transform',
            'X-Accel-Buffering' => 'no',
            'Connection' => 'keep-alive',
        ]);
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
