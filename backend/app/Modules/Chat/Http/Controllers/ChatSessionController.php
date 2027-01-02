<?php

namespace App\Modules\Chat\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Chat\Http\Controllers\Concerns\AuthorizesChatSession;
use App\Modules\Chat\Http\Requests\HandoffChatSessionRequest;
use App\Modules\Chat\Http\Resources\ChatSessionResource;
use App\Modules\Chat\Models\ChatSession;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class ChatSessionController extends Controller
{
    use AuthorizesChatSession;

    public function index(Request $request): AnonymousResourceCollection
    {
        $validated = $request->validate([
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        $perPage = max(1, min(50, (int) ($validated['per_page'] ?? 20)));

        $sessions = ChatSession::query()
            ->where('user_id', $request->user()->id)
            ->whereHas('messages')
            ->with('latestMessage')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($perPage);

        return ChatSessionResource::collection($sessions);
    }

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

    public function show(Request $request, int $id): ChatSessionResource
    {
        $session = ChatSession::query()->findOrFail($id);
        $this->authorizeSession($request, $session);

        return new ChatSessionResource($session);
    }

    public function handoff(HandoffChatSessionRequest $request, int $id): ChatSessionResource
    {
        $session = ChatSession::query()->findOrFail($id);
        $this->authorizeSession($request, $session);

        if ($session->status !== 'bot') {
            throw ValidationException::withMessages([
                'session' => $session->status === 'closed'
                    ? 'Phiên chat đã đóng.'
                    : 'Phiên chat không còn ở trạng thái trò chuyện với bot.',
            ]);
        }

        $reason = $request->validated('reason');

        $session->update([
            'status' => 'waiting_staff',
            'handoff_reason' => is_string($reason) && $reason !== '' ? $reason : null,
            'handoff_at' => now(),
        ]);

        return new ChatSessionResource($session->fresh());
    }
}
