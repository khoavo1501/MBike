<?php

namespace App\Modules\Order\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Order\Models\Order;
use App\Modules\Order\Models\OrderRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

class PosVoidRequestController extends Controller
{
    public function store(Request $request, Order $order): JsonResponse
    {
        $data = $request->validate([
            'reason' => ['required', 'string', 'max:1000'],
        ]);
        $reason = trim($data['reason']);

        if (mb_strlen($reason) < 3) {
            throw ValidationException::withMessages([
                'reason' => ['Lý do hủy bill cần có ít nhất 3 ký tự.'],
            ]);
        }

        $orderRequest = DB::transaction(function () use ($order, $request, $reason): OrderRequest {
            $lockedOrder = Order::query()->lockForUpdate()->findOrFail($order->id);

            if ($lockedOrder->channel !== 'pos') {
                abort(404);
            }

            if ($lockedOrder->status !== 'completed' || $lockedOrder->payment_status !== 'paid') {
                throw new ConflictHttpException('Chỉ có thể yêu cầu hủy bill POS đã thanh toán thành công.');
            }

            if ($lockedOrder->requests()->where('type', 'pos_void')->where('status', 'pending')->exists()) {
                throw new ConflictHttpException('Bill này đã có yêu cầu hủy đang chờ Manager xử lý.');
            }

            return $lockedOrder->requests()->create([
                'requested_by' => (int) $request->user()->id,
                'type' => 'pos_void',
                'reason' => $reason,
                'status' => 'pending',
            ]);
        }, attempts: 3);

        return response()->json(['data' => $orderRequest], 201);
    }
}
