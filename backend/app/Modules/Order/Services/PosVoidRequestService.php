<?php

namespace App\Modules\Order\Services;

use App\Models\User;
use App\Modules\Order\Models\Order;
use App\Modules\Order\Models\OrderRequest;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

class PosVoidRequestService
{
    public function request(Order $order, User $staff, string $reason): OrderRequest
    {
        return DB::transaction(function () use ($order, $staff, $reason): OrderRequest {
            $lockedOrder = Order::query()->whereKey($order->id)->lockForUpdate()->firstOrFail();
            abort_unless($lockedOrder->channel === 'pos', 404);

            if ($lockedOrder->status !== 'completed' || $lockedOrder->payment_status !== 'paid') {
                throw new ConflictHttpException('Chỉ có thể yêu cầu hủy bill POS đã hoàn tất và thanh toán.');
            }

            $hasPendingRequest = OrderRequest::query()
                ->where('order_id', $lockedOrder->id)
                ->where('type', 'pos_void')
                ->where('status', 'pending')
                ->exists();

            if ($hasPendingRequest) {
                throw new ConflictHttpException('Bill này đã có yêu cầu hủy đang chờ Manager duyệt.');
            }

            return OrderRequest::query()->create([
                'order_id' => $lockedOrder->id,
                'requested_by' => $staff->id,
                'type' => 'pos_void',
                'reason' => $reason,
                'status' => 'pending',
            ]);
        }, attempts: 3);
    }
}
