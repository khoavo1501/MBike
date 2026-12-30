<?php

namespace App\Modules\Payment\Services;

use Stripe\StripeClient;

class StripeRefundGateway
{
    public function createRefund(string $paymentIntentId, int $amount, string $idempotencyKey): object
    {
        $secret = config('services.stripe.secret');
        abort_if(blank($secret), 503, 'Stripe chÆ°a Ä‘Æ°á»£c cáº¥u hÃ¬nh.');

        return (new StripeClient($secret))->refunds->create([
            'payment_intent' => $paymentIntentId,
            'amount' => $amount,
            'metadata' => ['refund_id' => $idempotencyKey],
        ], [
            'idempotency_key' => $idempotencyKey,
        ]);
    }

    public function findRefund(string $paymentIntentId, int $refundId): ?object
    {
        $secret = config('services.stripe.secret');
        abort_if(blank($secret), 503, 'Stripe chưa được cấu hình.');

        $stripe = new StripeClient($secret);
        $startingAfter = null;

        do {
            $parameters = ['payment_intent' => $paymentIntentId, 'limit' => 100];
            if ($startingAfter !== null) {
                $parameters['starting_after'] = $startingAfter;
            }

            $page = $stripe->refunds->all($parameters);
            foreach ($page->data as $refund) {
                if (($refund->metadata->refund_id ?? null) === 'refund-'.$refundId) {
                    return $refund;
                }
            }

            $startingAfter = $page->has_more && count($page->data) > 0
                ? $page->data[array_key_last($page->data)]->id
                : null;
        } while ($startingAfter !== null);

        return null;
    }
}
