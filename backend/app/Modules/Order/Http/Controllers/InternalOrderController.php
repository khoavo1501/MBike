<?php

namespace App\Modules\Order\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Order\Http\Requests\InternalOrderIndexRequest;
use App\Modules\Order\Http\Resources\OrderResource;
use App\Modules\Order\Models\Order;

class InternalOrderController extends Controller
{
    public function index(InternalOrderIndexRequest $request)
    {
        $filters = $request->validated();
        $query = Order::query()->with('user:id,full_name,email,phone')->withCount('items');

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
        ])->loadCount('items'));
    }
}
