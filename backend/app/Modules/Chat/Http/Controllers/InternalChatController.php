<?php

namespace App\Modules\Chat\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Chat\Http\Requests\StoreStaffChatMessageRequest;
use App\Modules\Chat\Http\Resources\ChatMessageResource;
use App\Modules\Chat\Http\Resources\ChatSessionResource;
use App\Modules\Chat\Models\ChatMessage;
use App\Modules\Chat\Models\ChatSession;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;

class InternalChatController extends Controller
{
    public function queue(Request $request): AnonymousResourceCollection
    {
        $request->validate([
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $sessions = ChatSession::query()
            ->with(['messages' => fn ($query) => $query->orderBy('id')])
            ->where('status', 'waiting_staff')
            ->orderByRaw('handoff_at IS NULL')
            ->orderBy('handoff_at')
            ->orderBy('id')
            ->paginate($this->perPage($request));

        return ChatSessionResource::collection($sessions);
    }

    public function sessions(Request $request): AnonymousResourceCollection
    {
        $validated = $request->validate([
            'status' => ['nullable', 'in:bot,waiting_staff,with_staff,closed'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $actor = $request->user();
        $privileged = $actor->hasAnyRole(['manager', 'admin']);
        $status = $validated['status'] ?? null;

        $query = ChatSession::query()
            ->with(['messages' => fn ($query) => $query->orderBy('id')]);

        if (! $privileged) {
            $query->where(function ($query) use ($actor): void {
                $query->where('status', 'waiting_staff')
                    ->orWhere('assigned_staff_id', $actor->id);
            });
        }

        if ($status !== null) {
            $query->where('status', $status);
        } else {
            $query->whereIn('status', ['waiting_staff', 'with_staff']);
        }

        $sessions = $query
            ->orderByRaw("CASE status WHEN 'waiting_staff' THEN 0 WHEN 'with_staff' THEN 1 ELSE 2 END")
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($this->perPage($request));

        return ChatSessionResource::collection($sessions);
    }

    public function show(Request $request, int $id): ChatSessionResource
    {
        $session = ChatSession::query()
            ->with(['messages' => fn ($query) => $query->orderBy('id')])
            ->findOrFail($id);

        $actor = $request->user();
        $privileged = $actor->hasAnyRole(['manager', 'admin']);

        if (! $privileged) {
            $canView = $session->status === 'waiting_staff'
                || (int) $session->assigned_staff_id === (int) $actor->id;

            if (! $canView) {
                abort(403, 'Bạn không có quyền xem phiên chat này.');
            }
        }

        return new ChatSessionResource($session);
    }

    public function accept(Request $request, int $id): ChatSessionResource
    {
        $session = DB::transaction(function () use ($request, $id): ChatSession {
            $session = ChatSession::query()->lockForUpdate()->findOrFail($id);

            if ($session->status !== 'waiting_staff') {
                abort(409, 'Phiên chat không ở trạng thái chờ nhân viên.');
            }

            $session->update([
                'status' => 'with_staff',
                'assigned_staff_id' => $request->user()->id,
            ]);

            return $session;
        });

        return new ChatSessionResource($session->load('messages'));
    }

    public function storeMessage(StoreStaffChatMessageRequest $request, int $id): JsonResponse
    {
        $session = ChatSession::query()->findOrFail($id);
        $actor = $request->user();

        if ($session->status !== 'with_staff') {
            abort(409, 'Phiên chat chưa được nhận hoặc đã đóng.');
        }

        if (! $this->canHandleSession($request, $session)) {
            abort(403, 'Phiên chat này do nhân viên khác phụ trách.');
        }

        $message = ChatMessage::query()->create([
            'session_id' => $session->id,
            'sender_type' => 'staff',
            'sender_id' => $actor->id,
            'content' => (string) $request->validated('content'),
            'is_unanswered' => false,
            'created_at' => now(),
        ]);

        return (new ChatMessageResource($message))
            ->response()
            ->setStatusCode(201);
    }

    public function close(Request $request, int $id): ChatSessionResource
    {
        $session = ChatSession::query()->findOrFail($id);

        if ($session->status === 'closed') {
            abort(409, 'Phiên chat đã đóng.');
        }

        if (! in_array($session->status, ['waiting_staff', 'with_staff'], true)) {
            abort(409, 'Phiên chat chưa được chuyển cho nhân viên.');
        }

        if ($session->assigned_staff_id !== null && ! $this->canHandleSession($request, $session)) {
            abort(403, 'Phiên chat này do nhân viên khác phụ trách.');
        }

        $session->update([
            'status' => 'closed',
            'closed_at' => now(),
        ]);

        return new ChatSessionResource($session->fresh());
    }

    public function logs(Request $request): AnonymousResourceCollection
    {
        $request->validate([
            'status' => ['nullable', 'in:bot,waiting_staff,with_staff,closed'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $sessions = ChatSession::query()
            ->with(['messages' => fn ($query) => $query->orderBy('id')])
            ->when($request->filled('status'), fn ($query) => $query->where('status', (string) $request->input('status')))
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($this->perPage($request));

        return ChatSessionResource::collection($sessions);
    }

    /**
     * Nhân viên được gán phiên hoặc Manager/Admin mới được gửi tin/đóng phiên.
     */
    private function canHandleSession(Request $request, ChatSession $session): bool
    {
        $actor = $request->user();

        return (int) $session->assigned_staff_id === (int) $actor->id
            || $actor->hasAnyRole(['manager', 'admin']);
    }

    private function perPage(Request $request): int
    {
        return max(1, min(100, (int) $request->integer('per_page', 20)));
    }
}
