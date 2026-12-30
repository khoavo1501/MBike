<?php

namespace App\Modules\Payment\Services;

use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Stripe\Event;
use Stripe\StripeClient;

class PaymentService
{
    public function __construct(private readonly RefundService $refunds) {}

    private function stripe(): StripeClient
    {
        $secret = config('services.stripe.secret');

        abort_if(blank($secret), 503, 'Stripe chưa được cấu hình.');

        return new StripeClient($secret);
    }

    public function checkoutUrl(object $order): string
    {
        abort_unless(
            $order->payment_method === 'stripe'
                && $order->status === 'pending'
                && $order->payment_status !== 'paid',
            409,
            'Đơn này không thể thanh toán.',
        );

        $pendingPayment = DB::table('payments')
            ->where('order_id', $order->id)
            ->where('provider', 'stripe')
            ->where('status', 'pending')
            ->latest('id')
            ->first();

        if ($pendingPayment) {
            if ($pendingPayment->provider_session_id) {
                $existingSession = $this->stripe()
                    ->checkout
                    ->sessions
                    ->retrieve($pendingPayment->provider_session_id);

                if ($existingSession->status === 'open') {
                    return $existingSession->url;
                }

                if ($existingSession->status === 'complete') {
                    abort(409, 'Đang xác nhận thanh toán.');
                }
            }
        }

        $stripe = $this->stripe();
        $paymentId = DB::table('payments')->insertGetId([
            'order_id' => $order->id,
            'method' => 'stripe',
            'provider' => 'stripe',
            'amount' => $order->grand_total,
            'currency' => 'VND',
            'status' => 'pending',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $frontendUrl = rtrim((string) config('services.frontend_url'), '/');
        try {
            $session = $this->createCheckoutSession($stripe, [
                'mode' => 'payment',
                'line_items' => [[
                    'price_data' => [
                        'currency' => 'vnd',
                        'product_data' => [
                            'name' => "Đơn hàng {$order->order_code}",
                        ],
                        'unit_amount' => (int) $order->grand_total,
                    ],
                    'quantity' => 1,
                ]],
                'metadata' => [
                    'order_id' => (string) $order->id,
                    'payment_id' => (string) $paymentId,
                ],
                'success_url' => "{$frontendUrl}/checkout/success?order_id={$order->id}",
                'cancel_url' => "{$frontendUrl}/account/orders/{$order->id}",
            ]);
        } catch (\Throwable $exception) {
            DB::table('payments')->where('id', $paymentId)->update([
                'status' => 'failed',
                'updated_at' => now(),
            ]);

            throw $exception;
        }

        DB::table('payments')->where('id', $paymentId)->update([
            'provider_session_id' => $session->id,
            'updated_at' => now(),
        ]);

        return $session->url;
    }

    /** @param array<string, mixed> $parameters */
    protected function createCheckoutSession(StripeClient $stripe, array $parameters): object
    {
        return $stripe->checkout->sessions->create($parameters);
    }

    public function handle(Event $event): void
    {
        DB::transaction(function () use ($event): void {
            $inserted = DB::table('stripe_webhook_events')->insertOrIgnore([
                'event_id' => $event->id,
                'type' => $event->type,
                'payload' => json_encode($event->toArray()),
                'processed_at' => now(),
                'created_at' => now(),
            ]);

            if (! $inserted) {
                return;
            }

            $session = $event->data->object;
            if (in_array($event->type, ['refund.updated', 'refund.failed'], true)) {
                $this->refunds->handleWebhook(
                    (string) ($session->id ?? ''),
                    (string) ($session->status ?? ($event->type === 'refund.failed' ? 'failed' : 'pending')),
                );

                return;
            }

            $payment = $this->findPaymentForSession($session);

            if (! $payment) {
                if (in_array($event->type, [
                    'checkout.session.completed',
                    'checkout.session.expired',
                    'checkout.session.async_payment_failed',
                    'checkout.session.async_payment_succeeded',
                ], true)) {
                    abort(404, 'Payment for Stripe Checkout session was not found.');
                }

                return;
            }

            switch ($event->type) {
                case 'checkout.session.completed':
                    if (($session->payment_status ?? null) === 'paid') {
                        $this->markPaymentPaid($payment, $session, $event);
                    }

                    // Async methods can complete this session before payment settles.
                    return;

                case 'checkout.session.async_payment_succeeded':
                    $this->markPaymentPaid($payment, $session, $event);

                    return;

                case 'checkout.session.async_payment_failed':
                case 'checkout.session.expired':
                    $this->markPaymentFailed($payment, $event);

                    return;
            }
        });
    }

    private function findPaymentForSession(object $session): ?object
    {
        if (! isset($session->id) && ! isset($session->metadata->payment_id)) {
            return null;
        }

        return DB::table('payments')
            ->where('provider', 'stripe')
            ->where(function ($query) use ($session): void {
                if (isset($session->id)) {
                    $query->where('provider_session_id', $session->id);
                    // Keep processing sessions created before provider_session_id was added.
                    $query->orWhere('provider_ref', $session->id);
                }
                if (isset($session->metadata->payment_id)) {
                    $query->orWhere('id', (int) $session->metadata->payment_id);
                }
            })
            ->lockForUpdate()
            ->first();
    }

    private function markPaymentPaid(object $payment, object $session, Event $event): void
    {
        if ($payment->status !== 'succeeded') {
            DB::table('payments')
                ->where('id', $payment->id)
                ->update([
                    'status' => 'succeeded',
                    'provider_ref' => is_string($session->payment_intent ?? null)
                        ? $session->payment_intent
                        : ($session->payment_intent->id ?? $payment->provider_ref),
                    'paid_at' => $payment->paid_at ?? now(),
                    'raw_payload' => json_encode($event->toArray()),
                    'updated_at' => now(),
                ]);
        }

        DB::table('orders')
            ->where('id', $payment->order_id)
            ->where('payment_status', '!=', 'paid')
            ->update([
                'payment_status' => 'paid',
                'updated_at' => now(),
            ]);
    }

    private function markPaymentFailed(object $payment, Event $event): void
    {
        if ($payment->status === 'succeeded') {
            return;
        }

        DB::table('payments')
            ->where('id', $payment->id)
            ->update([
                'status' => 'failed',
                'raw_payload' => json_encode($event->toArray()),
                'updated_at' => now(),
            ]);

        DB::table('orders')
            ->where('id', $payment->order_id)
            ->where('payment_status', 'unpaid')
            ->update([
                'payment_status' => 'failed',
                'updated_at' => now(),
            ]);
    }

    public function expireForOrder(int $orderId): void
    {
        $payment = DB::table('payments')
            ->where('order_id', $orderId)
            ->where('provider', 'stripe')
            ->where('status', 'pending')
            ->latest('id')
            ->first();

        if (! $payment) {
            return;
        }

        $sessionId = $payment->provider_session_id ?: $payment->provider_ref;
        if ($sessionId) {
            $this->stripe()->checkout->sessions->expire($sessionId);
        }

        DB::table('payments')
            ->where('id', $payment->id)
            ->update([
                'status' => 'failed',
                'updated_at' => now(),
            ]);
    }

    public function invoice(object $order): Response
    {
        $invoice = DB::table('invoices')
            ->where('order_id', $order->id)
            ->first();

        if (! $invoice) {
            $invoiceNumber = 'INV-'.now()->format('Ymd').'-'.Str::upper(Str::random(6));

            DB::table('invoices')->insert([
                'invoice_no' => $invoiceNumber,
                'order_id' => $order->id,
                'total' => $order->grand_total,
                'issued_at' => now(),
            ]);

            $invoice = DB::table('invoices')
                ->where('order_id', $order->id)
                ->first();
        }

        $items = DB::table('order_items')
            ->where('order_id', $order->id)
            ->orderBy('id')
            ->get();
        $payment = DB::table('payments')
            ->where('order_id', $order->id)
            ->whereNotNull('paid_at')
            ->latest('paid_at')
            ->first();

        $lines = [
            'MBIKE - BIKE SHOP',
            'HOA DON BAN HANG',
            "So hoa don: {$invoice->invoice_no}",
            'Ngay lap: '.($invoice->issued_at
                ? now()->parse($invoice->issued_at)->format('d/m/Y H:i')
                : now()->format('d/m/Y H:i')),
            "Ma don: {$order->order_code}",
            '',
            'NGUOI NHAN',
            'Ho ten: '.$this->toInvoiceText($order->receiver_name),
            'Dien thoai: '.$this->toInvoiceText($order->receiver_phone),
            'Dia chi: '.$this->toInvoiceText($order->shipping_address),
            '',
            'SAN PHAM',
            'TEN SAN PHAM | SIZE/MAU | SKU | SL | DON GIA (VND) | THANH TIEN (VND)',
            str_repeat('-', 96),
        ];

        foreach ($items as $item) {
            $productLines = $this->wrapInvoiceText($item->product_name, 24);
            $variantLines = $this->wrapInvoiceText($item->variant_label ?: '-', 13);
            $skuLines = $this->wrapInvoiceText($item->sku ?: '-', 12);
            $rowLineCount = max(count($productLines), count($variantLines), count($skuLines));

            for ($line = 0; $line < $rowLineCount; $line++) {
                $lines[] = sprintf(
                    '%-24s | %-13s | %-12s | %3s | %15s | %17s',
                    $productLines[$line] ?? '',
                    $variantLines[$line] ?? '',
                    $skuLines[$line] ?? '',
                    $line === 0 ? (string) $item->quantity : '',
                    $line === 0 ? number_format((int) $item->unit_price) : '',
                    $line === 0 ? number_format((int) $item->line_total) : '',
                );
            }
        }

        $lines = [
            ...$lines,
            str_repeat('-', 96),
            'Tam tinh: '.number_format((int) $order->subtotal).' VND',
            'Phi van chuyen: '.number_format((int) $order->shipping_fee).' VND',
            'Giam gia: '.number_format((int) $order->discount_total).' VND',
            'TONG CONG: '.number_format((int) $order->grand_total).' VND',
            '',
            'Phuong thuc thanh toan: '.strtoupper((string) $order->payment_method),
            'Trang thai thanh toan: '.strtoupper((string) $order->payment_status),
            'Thoi diem thanh toan: '.($payment?->paid_at
                ? now()->parse($payment->paid_at)->format('d/m/Y H:i')
                : 'Chua thanh toan'),
        ];

        $pages = array_chunk($lines, 48);
        $pdf = $this->createInvoicePdf($pages);

        return response($pdf, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$invoice->invoice_no.'.pdf"',
        ]);
    }

    /** @param list<list<string>> $pages */
    private function createInvoicePdf(array $pages): string
    {
        $pageReferences = [];
        foreach (array_keys($pages) as $index) {
            $pageReferences[] = (3 + ($index * 2)).' 0 R';
        }

        $objects = [
            '<< /Type /Catalog /Pages 2 0 R >>',
            '<< /Type /Pages /Kids ['.implode(' ', $pageReferences).'] /Count '.count($pages).' >>',
        ];

        foreach ($pages as $index => $pageLines) {
            $pageObjectId = 3 + ($index * 2);
            $contentObjectId = $pageObjectId + 1;
            $content = "BT\n/F1 8 Tf\n50 790 Td\n";

            foreach ($pageLines as $lineIndex => $line) {
                if ($lineIndex > 0) {
                    $content .= "0 -14 Td\n";
                }

                $escapedLine = str_replace(['\\', '(', ')'], ['\\\\', '\\(', '\\)'], $line);
                $content .= "({$escapedLine}) Tj\n";
            }
            $content .= 'ET';

            $objects[$pageObjectId - 1] =
                '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] '
                .'/Resources << /Font << /F1 '.(3 + (count($pages) * 2)).' 0 R >> >> '
                ."/Contents {$contentObjectId} 0 R >>";
            $objects[$contentObjectId - 1] =
                '<< /Length '.strlen($content).">>\nstream\n{$content}\nendstream";
        }

        $fontObjectId = count($objects) + 1;
        $objects[] = '<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>';
        foreach (array_keys($pages) as $index) {
            $pageObjectId = 3 + ($index * 2);
            $objects[$pageObjectId - 1] = str_replace(
                (3 + (count($pages) * 2)).' 0 R',
                $fontObjectId.' 0 R',
                $objects[$pageObjectId - 1],
            );
        }

        $pdf = "%PDF-1.4\n";
        $offsets = [0];
        foreach ($objects as $index => $object) {
            $offsets[] = strlen($pdf);
            $pdf .= ($index + 1)." 0 obj\n{$object}\nendobj\n";
        }

        $crossReferenceOffset = strlen($pdf);
        $pdf .= "xref\n0 ".count($offsets)."\n0000000000 65535 f \n";
        foreach (array_slice($offsets, 1) as $offset) {
            $pdf .= sprintf("%010d 00000 n \n", $offset);
        }
        $pdf .= "trailer\n<< /Size ".count($offsets)." /Root 1 0 R >>\n";
        $pdf .= "startxref\n{$crossReferenceOffset}\n%%EOF";

        return $pdf;
    }

    private function toInvoiceText(?string $value): string
    {
        $text = iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', (string) $value);

        return trim(preg_replace('/[\x00-\x1F\x7F]+/', ' ', $text === false ? '' : $text));
    }

    /** @return list<string> */
    private function wrapInvoiceText(?string $value, int $width): array
    {
        $text = $this->toInvoiceText($value);
        if ($text === '') {
            return ['-'];
        }

        return explode("\n", wordwrap($text, $width, "\n", true));
    }
}
