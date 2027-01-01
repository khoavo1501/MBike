<?php

namespace App\Modules\Payment\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Notify\Contracts\MailServiceInterface;
use App\Modules\Order\Models\Order;
use App\Modules\Payment\Services\InvoiceService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Throwable;

class PosBillController extends Controller
{
    public function download(int $id, InvoiceService $invoices): Response
    {
        $order = Order::query()->findOrFail($id);
        abort_unless($order->channel === 'pos', 404);
        abort_unless($order->payment_status === 'paid', 409, 'Chỉ tải bill sau khi thanh toán thành công.');

        return $invoices->download($order);
    }

    public function sendEmail(
        Request $request,
        int $id,
        InvoiceService $invoices,
        MailServiceInterface $mailService,
    ): JsonResponse {
        $data = $request->validate([
            'email' => ['required', 'email', 'max:255'],
        ]);

        $order = Order::query()->findOrFail($id);
        abort_unless($order->channel === 'pos', 404);
        abort_unless($order->payment_status === 'paid', 409, 'Chỉ gửi bill sau khi thanh toán thành công.');

        $invoice = $invoices->issue($order);
        $order->load('items');
        $orderDetails = [
            'order_code' => $order->order_code,
            'ordered_at' => $order->created_at?->format('d/m/Y H:i'),
            'payment_method' => $order->payment_method,
            'payment_status' => $order->payment_status,
            'subtotal' => (int) $order->subtotal,
            'shipping_fee' => (int) $order->shipping_fee,
            'discount_total' => (int) $order->discount_total,
            'grand_total' => (int) $order->grand_total,
            'coupon_code' => $order->coupon_code,
            'items' => $order->items->map(fn ($item): array => [
                'product_name' => $item->product_name,
                'variant_label' => $item->variant_label,
                'sku' => $item->sku,
                'quantity' => (int) $item->quantity,
                'unit_price' => (int) $item->unit_price,
                'line_total' => (int) $item->line_total,
            ])->all(),
        ];

        try {
            $mailService->sendBill(
                $data['email'],
                $invoice->pdf_path,
                $invoice->invoice_no,
                $orderDetails,
            );
        } catch (Throwable $exception) {
            report($exception);

            return response()->json([
                'message' => 'Không thể gửi email bill lúc này. Vui lòng thử lại.',
            ], 502);
        }

        return response()->json([
            'message' => 'Đã gửi bill đến email khách hàng.',
            'data' => [
                'invoice_no' => $invoice->invoice_no,
                'email' => $data['email'],
            ],
        ]);
    }
}
