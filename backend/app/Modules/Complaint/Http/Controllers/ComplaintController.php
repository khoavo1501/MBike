<?php

namespace App\Modules\Complaint\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Complaint\Models\Complaint;
use App\Modules\Complaint\Models\ComplaintAction;
use App\Modules\Complaint\Models\ComplaintMessage;
use App\Modules\Notify\Events\ComplaintUpdated;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class ComplaintController extends Controller
{
    public function myComplaints(Request $request): JsonResponse
    {
        $complaints = Complaint::query()
            ->where('user_id', (int) $request->user()->id)
            ->orderByDesc('id')
            ->paginate(15);

        return response()->json($complaints);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'order_id' => ['nullable', 'integer'],
            'subject' => ['required', 'string', 'max:255'],
            'description' => ['required', 'string', 'max:3000'],
            'attachments' => ['nullable', 'array'],
            'attachments.*' => ['string', 'max:500'],
        ]);

        $complaint = Complaint::query()->create([
            'code' => 'KN'.strtoupper(Str::random(6)),
            'user_id' => (int) $request->user()->id,
            'order_id' => $validated['order_id'] ?? null,
            'subject' => $validated['subject'],
            'description' => $validated['description'],
            'attachments' => $validated['attachments'] ?? [],
            'status' => 'new',
        ]);

        return response()->json(['data' => $complaint], 201);
    }

    public function showMy(Request $request, int $id): JsonResponse
    {
        $complaint = Complaint::query()
            ->with(['messages', 'actions'])
            ->where('id', $id)
            ->where('user_id', (int) $request->user()->id)
            ->firstOrFail();

        return response()->json(['data' => $complaint]);
    }

    public function addMyMessage(Request $request, int $id): JsonResponse
    {
        $complaint = Complaint::query()
            ->where('id', $id)
            ->where('user_id', (int) $request->user()->id)
            ->firstOrFail();

        return $this->createMessage($request, $complaint);
    }

    public function internalIndex(Request $request): JsonResponse
    {
        $query = Complaint::query()->orderByDesc('id');

        if ($request->filled('status')) {
            $query->where('status', $request->string('status'));
        }

        if ($request->filled('assigned_to')) {
            $query->where('assigned_to', (int) $request->input('assigned_to'));
        }

        return response()->json($query->paginate(20));
    }

    public function internalShow(int $id): JsonResponse
    {
        $complaint = Complaint::query()
            ->with(['messages', 'actions'])
            ->findOrFail($id);

        return response()->json(['data' => $complaint]);
    }

    public function assign(Request $request, int $id): JsonResponse
    {
        $complaint = Complaint::query()->findOrFail($id);
        $validated = $request->validate([
            'assigned_to' => ['required', 'integer'],
            'note' => ['nullable', 'string', 'max:500'],
        ]);

        $fromStatus = $complaint->status;
        $toStatus = $complaint->status === 'new' ? 'received' : $complaint->status;

        $complaint->update([
            'assigned_to' => $validated['assigned_to'],
            'status' => $toStatus,
        ]);

        $this->logAction($complaint->id, (int) $request->user()->id, 'assign', $fromStatus, $toStatus, $validated['note'] ?? null);

        return response()->json(['data' => $complaint->fresh()->load(['messages', 'actions'])]);
    }

    public function updateStatus(Request $request, int $id): JsonResponse
    {
        $complaint = Complaint::query()->findOrFail($id);
        $validated = $request->validate([
            'status' => ['required', 'in:new,received,processing,resolved,rejected,escalated'],
            'note' => ['nullable', 'string', 'max:500'],
        ]);

        $fromStatus = $complaint->status;
        $complaint->update(['status' => $validated['status']]);

        $this->logAction($complaint->id, (int) $request->user()->id, 'status_change', $fromStatus, $validated['status'], $validated['note'] ?? null);
        $this->dispatchComplaintUpdated($complaint->fresh(), $validated['note'] ?? '');

        return response()->json(['data' => $complaint->fresh()->load(['messages', 'actions'])]);
    }

    public function internalMessage(Request $request, int $id): JsonResponse
    {
        $complaint = Complaint::query()->findOrFail($id);

        return $this->createMessage($request, $complaint);
    }

    public function escalate(Request $request, int $id): JsonResponse
    {
        $complaint = Complaint::query()->findOrFail($id);
        $validated = $request->validate([
            'escalated_to' => ['nullable', 'integer'],
            'note' => ['nullable', 'string', 'max:1000'],
        ]);

        $fromStatus = $complaint->status;
        $complaint->update([
            'status' => 'escalated',
            'escalated_to' => $validated['escalated_to'] ?? null,
        ]);

        $this->logAction($complaint->id, (int) $request->user()->id, 'escalate', $fromStatus, 'escalated', $validated['note'] ?? null);
        $this->dispatchComplaintUpdated($complaint->fresh(), $validated['note'] ?? '');

        return response()->json(['data' => $complaint->fresh()->load(['messages', 'actions'])]);
    }

    public function resolve(Request $request, int $id): JsonResponse
    {
        $complaint = Complaint::query()->findOrFail($id);
        $validated = $request->validate([
            'status' => ['required', 'in:resolved,rejected'],
            'resolution' => ['required', 'string', 'max:2000'],
        ]);

        $fromStatus = $complaint->status;
        $complaint->update([
            'status' => $validated['status'],
            'resolution' => $validated['resolution'],
            'resolved_by' => (int) $request->user()->id,
            'resolved_at' => now(),
        ]);

        $this->logAction($complaint->id, (int) $request->user()->id, 'resolve', $fromStatus, $validated['status'], $validated['resolution']);
        $this->dispatchComplaintUpdated($complaint->fresh(), $validated['resolution']);

        return response()->json(['data' => $complaint->fresh()->load(['messages', 'actions'])]);
    }

    private function createMessage(Request $request, Complaint $complaint): JsonResponse
    {
        $validated = $request->validate([
            'content' => ['required', 'string', 'max:2000'],
            'attachments' => ['nullable', 'array'],
            'attachments.*' => ['string', 'max:500'],
        ]);

        $message = ComplaintMessage::query()->create([
            'complaint_id' => $complaint->id,
            'sender_id' => (int) $request->user()->id,
            'content' => $validated['content'],
            'attachments' => $validated['attachments'] ?? [],
            'created_at' => now(),
        ]);

        return response()->json(['data' => $message], 201);
    }

    private function logAction(int $complaintId, int $actorId, string $action, ?string $from, ?string $to, ?string $note): void
    {
        ComplaintAction::query()->create([
            'complaint_id' => $complaintId,
            'actor_id' => $actorId,
            'action' => $action,
            'from_status' => $from,
            'to_status' => $to,
            'note' => $note,
            'created_at' => now(),
        ]);
    }

    private function dispatchComplaintUpdated(Complaint $complaint, string $note = ''): void
    {
        $owner = User::query()->find($complaint->user_id);
        if (! $owner) {
            return;
        }

        ComplaintUpdated::dispatch(
            (int) $owner->id,
            (string) ($owner->email ?? ''),
            [
                'id' => $complaint->id,
                'code' => $complaint->code,
                'status' => $complaint->status,
            ],
            $note
        );
    }
}
