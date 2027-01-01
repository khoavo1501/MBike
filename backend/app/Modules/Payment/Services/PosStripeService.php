<?php

namespace App\Modules\Payment\Services;

use App\Modules\Inventory\Services\InventoryService;
use App\Modules\Order\Models\Order;
use App\Modules\Promo\Contracts\CouponServiceInterface;
use Illuminate\Support\Facades\DB;
use Stripe\Event;
use Stripe\StripeClient;

class PosStripeService
{
    public function __construct(
        private readonly InventoryService $inventory,
        private readonly InvoiceService $invoices,
        private readonly CouponServiceInterface $coupons,
    ) {}

    public function createCheckoutSession(Order $order): string
    {
        abort_unless(
            $order->channel === 'pos'
                && $order->payment_method === 'stripe'
                && $order->status === 'pending'
                && $order->payment_status !== 'paid',
            409,
            'Đơn POS này không thể thanh toán bằng Stripe.',
        );

        $payment = DB::table('payments')
            ->where('order_id', $order->id)
            ->where('provider', 'stripe')
            ->where('status', 'pending')
            ->latest('id')
            ->first();

        if ($payment?->provider_session_id) {
            $existing = $this->stripe()->checkout->sessions->retrieve($payment->provider_session_id);

            if ($existing->status === 'open') {
                return $existing->url;
            }

            abort_if($existing->status === 'complete', 409, 'Đang xác nhận thanh toán.');
        }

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

        try {
            $session = $this->stripe()->checkout->sessions->create([
                'mode' => 'payment',
                'line_items' => [[
                    'price_data' => [
                        'currency' => 'vnd',
                        'product_data' => ['name' => "Đơn POS {$order->order_code}"],
                        'unit_amount' => (int) $order->grand_total,
                    ],
                    'quantity' => 1,
                ]],
                'metadata' => [
                    'order_id' => (string) $order->id,
                    'payment_id' => (string) $paymentId,
                    'channel' => 'pos',
                ],
                'success_url' => $this->returnUrl($order, 'success'),
                'cancel_url' => $this->returnUrl($order, 'cancel'),
            ]);
        } catch (\Throwable $exception) {
            DB::transaction(function () use ($paymentId, $order): void {
                DB::table('payments')->where('id', $paymentId)->update([
                    'status' => 'failed',
                    'updated_at' => now(),
                ]);
                $this->cancelUnpaidOrder($order, 'Stripe Checkout session could not be created.');
            });

            throw $exception;
        }

        DB::table('payments')->where('id', $paymentId)->update([
            'provider_session_id' => $session->id,
            'updated_at' => now(),
        ]);

        return $session->url;
    }

    public function handlePaid(object $payment, object $session, Event $event): void
    {
        $order = Order::query()->whereKey($payment->order_id)->lockForUpdate()->firstOrFail();
        abort_unless($order->channel === 'pos', 409, 'Stripe POS payment is linked to a non-POS order.');

        if ($order->payment_status !== 'paid') {
            $order->items()->orderBy('variant_id')->orderBy('id')->get()->each(
                fn ($item) => $this->inventory->deduct(
                    (int) $item->variant_id,
                    (int) $item->quantity,
                    (int) $order->id,
                    $order->created_by,
                    'POS Stripe payment completed',
                ),
            );

            DB::table('order_status_histories')->insert([
                'order_id' => $order->id,
                'from_status' => $order->status,
                'to_status' => 'completed',
                'actor_id' => null,
                'note' => 'POS Stripe payment completed.',
                'created_at' => now(),
            ]);

            $order->forceFill([
                'status' => 'completed',
                'payment_status' => 'paid',
            ])->save();
        }

        DB::table('payments')->where('id', $payment->id)->update([
            'status' => 'succeeded',
            'provider_ref' => is_string($session->payment_intent ?? null)
                ? $session->payment_intent
                : ($session->payment_intent->id ?? $payment->provider_ref),
            'paid_at' => $payment->paid_at ?? now(),
            'raw_payload' => json_encode($event->toArray()),
            'updated_at' => now(),
        ]);

        $this->invoices->issue($order->fresh());
    }

    public function handleFailed(object $payment, Event $event): void
    {
        $order = Order::query()->whereKey($payment->order_id)->lockForUpdate()->firstOrFail();
        abort_unless($order->channel === 'pos', 409, 'Stripe POS payment is linked to a non-POS order.');

        if ($payment->status === 'succeeded' || $order->payment_status === 'paid') {
            return;
        }

        $this->cancelUnpaidOrder($order, 'POS Stripe payment failed or expired.');

        DB::table('payments')->where('id', $payment->id)->update([
            'status' => 'failed',
            'raw_payload' => json_encode($event->toArray()),
            'updated_at' => now(),
        ]);
    }

    private function stripe(): StripeClient
    {
        $secret = config('services.stripe.secret');
        abort_if(blank($secret), 503, 'Stripe chưa được cấu hình.');

        return new StripeClient($secret);
    }

    private function cancelUnpaidOrder(Order $order, string $reason): void
    {
        $this->coupons->releaseUsage((int) $order->id);

        if ($order->status === 'cancelled') {
            if ($order->payment_status !== 'failed') {
                $order->forceFill([
                    'payment_status' => 'failed',
                    'cancel_reason' => $reason,
                ])->save();
            }

            return;
        }

        $order->items()->orderBy('variant_id')->orderBy('id')->get()->each(
            fn ($item) => $this->inventory->release(
                (int) $item->variant_id,
                (int) $item->quantity,
                (int) $order->id,
                $order->created_by,
                $reason,
            ),
        );

        DB::table('order_status_histories')->insert([
            'order_id' => $order->id,
            'from_status' => $order->status,
            'to_status' => 'cancelled',
            'actor_id' => null,
            'note' => $reason,
            'created_at' => now(),
        ]);

        $order->forceFill([
            'status' => 'cancelled',
            'payment_status' => 'failed',
            'cancel_reason' => $reason,
        ])->save();
    }

    private function returnUrl(Order $order, string $result): string
    {
        $baseUrl = rtrim((string) config('services.frontend_url'), '/');

        return "{$baseUrl}/pos?order_id={$order->id}&payment={$result}";
    }
}
