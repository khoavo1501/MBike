<?php

namespace App\Modules\Payment\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Payment\Http\Requests\StoreRefundRequest;
use App\Modules\Payment\Services\PaymentService;
use App\Modules\Payment\Services\RefundService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Stripe\Exception\SignatureVerificationException;
use Stripe\Webhook;
use UnexpectedValueException;

class PaymentController extends Controller
{
    public function intent(Request $request, PaymentService $service): JsonResponse
    {
        $data = $request->validate([
            'order_id' => ['required', 'integer'],
        ]);

        $order = DB::table('orders')
            ->where('id', $data['order_id'])
            ->where('user_id', $request->user()->id)
            ->first();

        abort_unless($order, 404);

        return response()->json([
            'url' => $service->checkoutUrl($order),
        ]);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $order = DB::table('orders')
            ->where('id', $id)
            ->where('user_id', $request->user()->id)
            ->first();

        abort_unless($order, 404);
        $payment = DB::table('payments')
            ->where('order_id', $order->id)
            ->whereNotNull('paid_at')
            ->latest('paid_at')
            ->first(['paid_at']);

        return response()->json([
            'payment_status' => $order->payment_status,
            'paid_at' => $payment?->paid_at,
        ]);
    }

    public function invoice(Request $request, int $id, PaymentService $service): Response
    {
        $order = DB::table('orders')
            ->where('id', $id)
            ->where('user_id', $request->user()->id)
            ->first();

        abort_unless($order, 404);
        abort_unless(
            $order->payment_status === 'paid',
            409,
            'Hóa đơn chỉ có sau khi thanh toán thành công.',
        );

        return $service->invoice($order);
    }

    public function refundOrder(StoreRefundRequest $request, int $id, RefundService $refunds): JsonResponse
    {
        $refund = $refunds->refundOrder(
            $id,
            (int) $request->user()->id,
            $request->validated('amount'),
            $request->validated('reason'),
        );

        return response()->json(['data' => $refund], 201);
    }

    public function refundPayment(StoreRefundRequest $request, int $id, RefundService $refunds): JsonResponse
    {
        $refund = $refunds->refundPayment(
            $id,
            (int) $request->user()->id,
            $request->validated('amount'),
            $request->validated('reason'),
        );

        return response()->json(['data' => $refund], 201);
    }

    public function webhook(Request $request, PaymentService $service): JsonResponse
    {
        try {
            $event = Webhook::constructEvent(
                $request->getContent(),
                $request->header('Stripe-Signature', ''),
                config('services.stripe.webhook_secret'),
            );
        } catch (UnexpectedValueException|SignatureVerificationException) {
            return response()->json([
                'message' => 'Chữ ký không hợp lệ',
            ], 400);
        }

        $service->handle($event);

        return response()->json([
            'received' => true,
        ]);
    }
}
