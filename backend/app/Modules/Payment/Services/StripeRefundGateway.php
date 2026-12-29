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
        ], [
            'idempotency_key' => $idempotencyKey,
        ]);
    }
}
