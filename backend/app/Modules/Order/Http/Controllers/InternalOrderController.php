<?php

namespace App\Modules\Order\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Order\Exceptions\OrderWorkflowException;
use App\Modules\Order\Http\Requests\DecideSpecialOrderRequest;
use App\Modules\Order\Http\Requests\EscalateOrderRequest;
use App\Modules\Order\Http\Requests\InternalOrderIndexRequest;
use App\Modules\Order\Http\Requests\RejectOrderRequest;
use App\Modules\Order\Http\Requests\UpdateInternalOrderStatusRequest;
use App\Modules\Order\Http\Resources\OrderResource;
use App\Modules\Order\Models\Order;
use App\Modules\Order\Services\InternalOrderWorkflowService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class InternalOrderController extends Controller
{
    public function index(InternalOrderIndexRequest $request)
    {
        $filters = $request->validated();
        $query = Order::query()
            ->with('user:id,full_name,email,phone')
            ->with(['actions' => fn ($actions) => $actions
                ->whereIn('action', ['approve_special', 'reject_special'])
                ->latest('id')])
            ->withCount('items');

        $query
            ->when($filters['status'] ?? null, fn ($orders, $status) => $orders->where('status', $status))
            ->when($filters['channel'] ?? null, fn ($orders, $channel) => $orders->where('channel', $channel))
            ->when($filters['from'] ?? null, fn ($orders, $date) => $orders->whereDate('created_at', '>=', $date))
            ->when($filters['to'] ?? null, fn ($orders, $date) => $orders->whereDate('created_at', '<=', $date))
            ->when($filters['q'] ?? null, fn ($orders, $term) => $orders->search($term));

        return OrderResource::collection(
            $query->latest('created_at')->latest('id')
                ->paginate($filters['per_page'] ?? 20)->withQueryString()
        );
    }

    public function show(Order $order): OrderResource
    {
        return new OrderResource($order->load([
            'user:id,full_name,email,phone',
            'items' => fn ($items) => $items->orderBy('id'),
            'requests' => fn ($requests) => $requests->where('type', 'pos_void')->latest('id'),
            'actions' => fn ($actions) => $actions
                ->whereIn('action', ['approve_special', 'reject_special'])
                ->latest('id'),
        ])->loadCount('items'));
    }

    public function confirm(Request $request, Order $order, InternalOrderWorkflowService $workflow): OrderResource|JsonResponse
    {
        return $this->runWorkflow(fn () => $workflow->confirm($order->id, (int) $request->user()->id));
    }

    public function reject(
        RejectOrderRequest $request,
        Order $order,
        InternalOrderWorkflowService $workflow,
    ): OrderResource|JsonResponse {
        return $this->runWorkflow(fn () => $workflow->reject(
            $order->id,
            (int) $request->user()->id,
            $request->validated('reason'),
        ));
    }

    public function updateStatus(
        UpdateInternalOrderStatusRequest $request,
        Order $order,
        InternalOrderWorkflowService $workflow,
    ): OrderResource|JsonResponse {
        return $this->runWorkflow(fn () => $workflow->changeStatus(
            $order->id,
            (int) $request->user()->id,
            $request->validated('status'),
        ));
    }

    public function escalate(
        EscalateOrderRequest $request,
        Order $order,
        InternalOrderWorkflowService $workflow,
    ): OrderResource|JsonResponse {
        return $this->runWorkflow(fn () => $workflow->escalate(
            $order->id,
            (int) $request->user()->id,
            $request->validated('note'),
        ));
    }

    public function approveSpecial(
        DecideSpecialOrderRequest $request,
        Order $order,
        InternalOrderWorkflowService $workflow,
    ): OrderResource|JsonResponse {
        return $this->runWorkflow(fn () => $workflow->decideSpecial(
            $order->id,
            (int) $request->user()->id,
            $request->validated('decision'),
            $request->validated('note'),
        ));
    }

    private function runWorkflow(callable $action): OrderResource|JsonResponse
    {
        try {
            return new OrderResource($action());
        } catch (OrderWorkflowException $exception) {
            return response()->json(['message' => $exception->getMessage()], 409);
        }
    }
}
