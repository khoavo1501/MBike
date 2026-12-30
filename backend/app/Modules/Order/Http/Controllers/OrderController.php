<?php

namespace App\Modules\Order\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Order\Http\Requests\CancelOrderRequest;
use App\Modules\Order\Http\Requests\IndexOrdersRequest;
use App\Modules\Order\Http\Requests\StoreOrderChangeRequest;
use App\Modules\Order\Http\Requests\StoreOrderRequest;
use App\Modules\Order\Http\Requests\UpdateOrderRequest;
use App\Modules\Order\Http\Resources\CustomerOrderResource;
use App\Modules\Order\Services\OrderService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class OrderController extends Controller
{
    public function index(IndexOrdersRequest $request, OrderService $orders): AnonymousResourceCollection
    {
        $data = $request->validated();

        return CustomerOrderResource::collection($orders->listForCustomer(
            $request->user(),
            $data['status'] ?? null,
            (int) ($data['per_page'] ?? 15),
        ));
    }

    public function store(StoreOrderRequest $request, OrderService $orders): JsonResponse
    {
        $order = $orders->place($request->user(), $request->validated());

        return (new CustomerOrderResource($order))->response()->setStatusCode(201);
    }

    public function show(Request $request, int $id, OrderService $orders): CustomerOrderResource
    {
        return new CustomerOrderResource($orders->findForCustomer($request->user(), $id));
    }

    public function timeline(Request $request, int $id, OrderService $orders): JsonResponse
    {
        return response()->json([
            'data' => $orders->timelineForCustomer($request->user(), $id),
        ]);
    }

    public function update(UpdateOrderRequest $request, int $id, OrderService $orders): CustomerOrderResource
    {
        return new CustomerOrderResource($orders->updatePendingForCustomer(
            $request->user(),
            $id,
            $request->validated(),
        ));
    }

    public function cancel(CancelOrderRequest $request, int $id, OrderService $orders): CustomerOrderResource
    {
        return new CustomerOrderResource($orders->cancelForCustomer(
            $request->user(),
            $id,
            $request->validated()['reason'] ?? null,
        ));
    }

    public function requestChange(
        StoreOrderChangeRequest $request,
        int $id,
        OrderService $orders,
    ): JsonResponse {
        $orderRequest = $orders->requestForCustomer(
            $request->user(),
            $id,
            $request->validated('type'),
            $request->validated('reason'),
        );

        return response()->json(['data' => $orderRequest], 201);
    }
}
