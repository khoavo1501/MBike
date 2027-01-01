<?php

namespace App\Modules\Order\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Inventory\Exceptions\InventoryConflictException;
use App\Modules\Order\Http\Requests\StorePosSaleRequest;
use App\Modules\Order\Http\Resources\OrderResource;
use App\Modules\Order\Services\PosOrderService;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\JsonResponse;

class PosController extends Controller
{
    public function storeCashSale(StorePosSaleRequest $request, PosOrderService $orders): JsonResponse
    {
        try {
            $order = $orders->sellCash($request->user(), $request->validated());
        } catch (InventoryConflictException) {
            return response()->json(['message' => 'Không đủ tồn kho khả dụng để hoàn tất giao dịch POS.'], 409);
        } catch (ModelNotFoundException) {
            return response()->json(['message' => 'Không tìm thấy dòng tồn kho cho biến thể đã chọn.'], 409);
        }

        return (new OrderResource($order))->response()->setStatusCode(201);
    }
}
