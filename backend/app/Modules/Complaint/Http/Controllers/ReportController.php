<?php

namespace App\Modules\Complaint\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Complaint\Models\Report;
use App\Modules\Complaint\Models\ReportAction;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ReportController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'target_user_id' => ['nullable', 'integer'],
            'target_type' => ['required', 'in:user,review,chat_message,staff'],
            'target_id' => ['required', 'integer'],
            'reason' => ['required', 'string', 'max:100'],
            'description' => ['nullable', 'string', 'max:2000'],
        ]);

        $report = Report::query()->create([
            ...$validated,
            'reporter_id' => (int) $request->user()->id,
            'status' => 'new',
            'created_at' => now(),
        ]);

        return response()->json(['data' => $report], 201);
    }

    public function internalIndex(Request $request): JsonResponse
    {
        $query = Report::query()->orderByDesc('id');

        if ($request->filled('status')) {
            $query->where('status', $request->string('status'));
        }

        return response()->json($query->paginate(20));
    }

    public function internalShow(int $id): JsonResponse
    {
        $report = Report::query()->with('actions')->findOrFail($id);

        return response()->json(['data' => $report]);
    }

    public function updateStatus(Request $request, int $id): JsonResponse
    {
        $report = Report::query()->findOrFail($id);
        $validated = $request->validate([
            'status' => ['required', 'in:new,received,processing,resolved,rejected'],
            'note' => ['nullable', 'string', 'max:500'],
        ]);

        $fromStatus = $report->status;
        $report->update([
            'status' => $validated['status'],
            'assigned_to' => $report->assigned_to ?? (int) $request->user()->id,
        ]);

        ReportAction::query()->create([
            'report_id' => $report->id,
            'actor_id' => (int) $request->user()->id,
            'action' => 'status_change',
            'from_status' => $fromStatus,
            'to_status' => $validated['status'],
            'note' => $validated['note'] ?? null,
            'created_at' => now(),
        ]);

        return response()->json(['data' => $report->fresh()->load('actions')]);
    }

    public function resolve(Request $request, int $id): JsonResponse
    {
        $report = Report::query()->findOrFail($id);
        $validated = $request->validate([
            'status' => ['required', 'in:resolved,rejected'],
            'resolution' => ['required', 'string', 'max:100'], // cảnh cáo, khóa, xóa, từ chối
            'note' => ['nullable', 'string', 'max:1000'],
        ]);

        $fromStatus = $report->status;
        $report->update([
            'status' => $validated['status'],
            'resolution' => $validated['resolution'],
            'resolved_by' => (int) $request->user()->id,
            'resolved_at' => now(),
        ]);

        ReportAction::query()->create([
            'report_id' => $report->id,
            'actor_id' => (int) $request->user()->id,
            'action' => 'resolve',
            'from_status' => $fromStatus,
            'to_status' => $validated['status'],
            'note' => $validated['note'] ?? $validated['resolution'],
            'created_at' => now(),
        ]);

        return response()->json(['data' => $report->fresh()->load('actions')]);
    }
}

