<?php

namespace App\Modules\Order\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Order\Http\Requests\DecideOrderRequest;
use App\Modules\Order\Models\OrderRequest;
use App\Modules\Order\Services\InternalOrderRequestService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class InternalOrderRequestController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'status' => ['nullable', 'string', Rule::in(['pending', 'approved', 'rejected'])],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $requests = OrderRequest::query()
            ->with([
                'requester:id,full_name,email',
                'order:id,order_code,status,payment_status,payment_method,grand_total,channel,receiver_name,user_id',
                'order.user:id,full_name,email',
                'refund:id,order_request_id,amount,status,provider_ref,processed_at',
            ])
            ->when(
                $filters['status'] ?? 'pending',
                fn ($query, string $status) => $query->where('status', $status),
            )
            ->latest('created_at')
            ->latest('id')
            ->paginate($filters['per_page'] ?? 20);

        return response()->json($requests);
    }

    public function update(
        DecideOrderRequest $request,
        int $id,
        InternalOrderRequestService $service,
    ): JsonResponse {
        $result = $service->decide(
            $id,
            (int) $request->user()->id,
            $request->validated('decision'),
            $request->validated('note'),
        );

        return response()->json([
            'data' => $result['request'],
            'refund' => $result['refund'],
        ]);
    }
}
