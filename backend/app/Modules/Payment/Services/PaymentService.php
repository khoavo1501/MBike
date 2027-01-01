<?php

namespace App\Modules\Payment\Services;

use App\Modules\Order\Services\PosOrderService;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Stripe\Event;
use Stripe\StripeClient;

class PaymentService
{
    public function __construct(
        private readonly RefundService $refunds,
        private readonly InvoiceService $invoices,
        private readonly PosOrderService $posOrders,
    ) {}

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
                'success_url' => $order->channel === 'pos'
                    ? "{$frontendUrl}/pos?payment=success&order_id={$order->id}"
                    : "{$frontendUrl}/checkout/success?order_id={$order->id}",
                'cancel_url' => $order->channel === 'pos'
                    ? "{$frontendUrl}/pos?payment=cancelled&order_id={$order->id}"
                    : "{$frontendUrl}/account/orders/{$order->id}",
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

        $order = DB::table('orders')->where('id', $payment->order_id)->first();
        if ($order?->payment_status === 'paid') {
            if ($order->channel === 'pos') {
                $this->posOrders->completeStripeSale((int) $order->id);
                $order = DB::table('orders')->where('id', $payment->order_id)->first();
            }
            $this->invoices->issue($order);
        }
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

        $order = DB::table('orders')->where('id', $payment->order_id)->first();
        if ($order?->channel === 'pos') {
            $this->posOrders->failStripeSale((int) $order->id, 'POS Stripe payment failed or expired.');
        }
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
        return $this->invoices->download($order);
    }
}
