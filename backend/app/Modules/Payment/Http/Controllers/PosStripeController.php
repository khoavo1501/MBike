<?php

namespace App\Modules\Payment\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Order\Models\Order;
use App\Modules\Payment\Services\PosStripeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class PosStripeController extends Controller
{
    public function createSession(Order $order, PosStripeService $stripe): JsonResponse
    {
        abort_unless($order->channel === 'pos', 404);

        return response()->json([
            'data' => [
                'checkout_url' => $stripe->createCheckoutSession($order),
                'payment_status' => $order->payment_status,
            ],
        ], 201);
    }

    public function status(Order $order): JsonResponse
    {
        abort_unless($order->channel === 'pos', 404);

        $payment = DB::table('payments')
            ->where('order_id', $order->id)
            ->where('provider', 'stripe')
            ->latest('id')
            ->first();

        return response()->json([
            'data' => [
                'order_status' => $order->status,
                'payment_status' => $order->payment_status,
                'provider_status' => $payment?->status,
                'paid_at' => $payment?->paid_at,
            ],
        ]);
    }
}
