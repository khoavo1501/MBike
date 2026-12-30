<?php

namespace App\Modules\Payment\Services;

use App\Modules\Order\Models\Order;
use App\Modules\Payment\Models\Refund;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Stripe\Exception\ApiConnectionException;
use Stripe\Exception\ApiErrorException;
use Stripe\Exception\IdempotencyException;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;
use Throwable;

class RefundService
{
    public function __construct(private readonly StripeRefundGateway $stripeRefunds) {}

    /** @return array{id: string, status: string, amount: int} */
    public function refundPayment(
        int $paymentId,
        int $managerId,
        ?int $amount,
        ?string $reason,
    ): array {
        $refundId = $this->createPendingForPayment(
            $paymentId,
            $managerId,
            $managerId,
            $amount,
            $reason,
        );

        return $this->process($refundId);
    }

    /** @return array{id: string, status: string, amount: int} */
    public function refundOrder(
        int $orderId,
        int $managerId,
        ?int $amount,
        ?string $reason,
    ): array {
        $refundId = $this->createPendingForOrder(
            $orderId,
            $managerId,
            $managerId,
            $amount,
            $reason,
        );

        return $this->process($refundId);
    }

    public function createPendingForOrder(
        int $orderId,
        int $requestedBy,
        int $approvedBy,
        ?int $amount,
        ?string $reason,
        ?int $orderRequestId = null,
    ): int {
        return DB::transaction(function () use (
            $orderId,
            $requestedBy,
            $approvedBy,
            $amount,
            $reason,
            $orderRequestId,
        ): int {
            $order = Order::query()->lockForUpdate()->findOrFail($orderId);

            if ($order->payment_status !== 'paid') {
                throw new ConflictHttpException('ÄÆ¡n hÃ ng chÆ°a Ä‘Æ°á»£c thanh toÃ¡n, khÃ´ng thá»ƒ hoÃ n tiá»n.');
            }

            $payment = DB::table('payments')
                ->where('order_id', $order->id)
                ->whereIn('status', ['succeeded', 'partially_refunded'])
                ->orderByDesc('id')
                ->lockForUpdate()
                ->first();

            if (! $payment && $order->payment_method === 'cod') {
                $paymentId = DB::table('payments')->insertGetId([
                    'order_id' => $order->id,
                    'method' => 'cod',
                    'provider' => null,
                    'amount' => $order->grand_total,
                    'currency' => 'VND',
                    'status' => 'succeeded',
                    'paid_at' => now(),
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
                $payment = DB::table('payments')->where('id', $paymentId)->lockForUpdate()->first();
            }

            if (! $payment) {
                throw new ConflictHttpException('KhÃ´ng tÃ¬m tháº¥y giao dá»‹ch Ä‘Ã£ thanh toÃ¡n cá»§a Ä‘Æ¡n hÃ ng.');
            }

            return $this->createPendingForLockedPayment(
                $payment,
                $requestedBy,
                $approvedBy,
                $amount,
                $reason,
                $orderRequestId,
            );
        }, attempts: 3);
    }

    public function createPendingForPayment(
        int $paymentId,
        int $requestedBy,
        int $approvedBy,
        ?int $amount,
        ?string $reason,
        ?int $orderRequestId = null,
    ): int {
        return DB::transaction(function () use (
            $paymentId,
            $requestedBy,
            $approvedBy,
            $amount,
            $reason,
            $orderRequestId,
        ): int {
            $payment = DB::table('payments')->where('id', $paymentId)->lockForUpdate()->first();

            if (! $payment || ! in_array($payment->status, ['succeeded', 'partially_refunded'], true)) {
                throw new ConflictHttpException('Giao dá»‹ch khÃ´ng á»Ÿ tráº¡ng thÃ¡i cÃ³ thá»ƒ hoÃ n tiá»n.');
            }

            return $this->createPendingForLockedPayment(
                $payment,
                $requestedBy,
                $approvedBy,
                $amount,
                $reason,
                $orderRequestId,
            );
        }, attempts: 3);
    }

    /** @return array{id: string, status: string, amount: int} */
    public function process(int $refundId): array
    {
        $refund = DB::transaction(function () use ($refundId): Refund {
            $refund = Refund::query()->lockForUpdate()->findOrFail($refundId);

            if ($refund->status === 'pending') {
                $refund->forceFill(['status' => 'processing'])->save();
            }

            return $refund->fresh();
        });
        $payment = DB::table('payments')->where('id', $refund->payment_id)->first();

        if (! in_array($refund->status, ['pending', 'processing'], true)) {
            return $this->refundResult($refund);
        }

        if ($payment->provider !== 'stripe') {
            return $this->finalize($refundId, null, 'succeeded');
        }

        try {
            $paymentIntentId = $this->paymentIntentId($payment);
        } catch (Throwable $exception) {
            $this->finalize($refundId, null, 'failed');

            throw $exception;
        }

        $checkingOldAttempt = false;
        try {
            if (
                $refund->first_attempt_at !== null
                && $refund->first_attempt_at->lte(now()->subHours(24))
            ) {
                $checkingOldAttempt = true;
                $stripeRefund = $this->stripeRefunds->findRefund($paymentIntentId, (int) $refund->id);
                $checkingOldAttempt = false;
                if ($stripeRefund !== null) {
                    return $this->finalize(
                        $refundId,
                        (string) $stripeRefund->id,
                        $this->normalizeStripeStatus((string) ($stripeRefund->status ?? 'pending')),
                    );
                }
                if (! $refund->stripe_metadata_enabled) {
                    $exception = new \RuntimeException(
                        'Refund metadata is unavailable for this legacy Stripe request; manual reconciliation is required.',
                    );
                    $this->recordGatewayError($refundId, $exception, true);

                    throw new RefundGatewayException(
                        'Không thể xác minh yêu cầu hoàn tiền cũ trên Stripe. Vui lòng kiểm tra giao dịch trước khi thử lại.',
                        502,
                        $exception,
                    );
                }
            }

            DB::table('refunds')->where('id', $refundId)->update([
                'first_attempt_at' => $refund->first_attempt_at ?? now(),
                'stripe_metadata_enabled' => true,
            ]);

            $stripeRefund = $this->stripeRefunds->createRefund(
                $paymentIntentId,
                (int) $refund->amount,
                'refund-'.$refund->id,
            );
        } catch (RefundGatewayException $exception) {
            throw $exception;
        } catch (ApiErrorException $exception) {
            $status = $exception->getHttpStatus();
            $uncertain = $checkingOldAttempt
                || $exception instanceof ApiConnectionException
                || $exception instanceof IdempotencyException
                || $status === null
                || $status >= 500
                || in_array($status, [409, 429], true);

            $this->recordGatewayError($refundId, $exception, $uncertain);
            report($exception);

            throw new RefundGatewayException(
                $uncertain
                    ? 'Chưa xác nhận được kết quả từ Stripe. Vui lòng thử lại yêu cầu hiện tại; không tạo yêu cầu hoàn tiền mới.'
                    : 'Stripe từ chối hoàn tiền. Vui lòng kiểm tra lại giao dịch.',
                $uncertain ? 502 : 422,
                $exception,
            );
        } catch (Throwable $exception) {
            $this->recordGatewayError($refundId, $exception, true);
            report($exception);

            throw new RefundGatewayException(
                'Chưa xác nhận được kết quả từ Stripe. Vui lòng thử lại yêu cầu hiện tại; không tạo yêu cầu hoàn tiền mới.',
                502,
                $exception,
            );
        }

        return $this->finalize(
            $refundId,
            (string) $stripeRefund->id,
            $this->normalizeStripeStatus((string) ($stripeRefund->status ?? 'pending')),
        );
    }

    public function handleWebhook(string $providerRef, string $status): void
    {
        DB::transaction(function () use ($providerRef, $status): void {
            $refund = Refund::query()
                ->where('provider_ref', $providerRef)
                ->lockForUpdate()
                ->first();

            if (! $refund) {
                return;
            }

            $normalizedStatus = $this->normalizeStripeStatus($status);
            if (
                $refund->status === 'succeeded'
                || ($refund->status === 'failed' && $normalizedStatus === 'processing')
            ) {
                return;
            }

            $refund->forceFill([
                'status' => $normalizedStatus,
                'error_message' => null,
                'processed_at' => in_array($normalizedStatus, ['succeeded', 'failed'], true) ? now() : null,
            ])->save();

            $this->syncPaymentAndOrder($refund);
        });
    }

    private function createPendingForLockedPayment(
        object $payment,
        int $requestedBy,
        int $approvedBy,
        ?int $amount,
        ?string $reason,
        ?int $orderRequestId,
    ): int {
        if ($orderRequestId !== null) {
            $existingRequestRefund = Refund::query()
                ->where('order_request_id', $orderRequestId)
                ->lockForUpdate()
                ->first();

            if ($existingRequestRefund) {
                if ($existingRequestRefund->status === 'failed') {
                    throw new ConflictHttpException('YÃªu cáº§u nÃ y Ä‘Ã£ cÃ³ giao dá»‹ch hoÃ n tiá»n bá»‹ tá»« chá»‘i.');
                }

                return (int) $existingRequestRefund->id;
            }
        }

        $inFlightRefund = Refund::query()
            ->where('payment_id', $payment->id)
            ->whereIn('status', ['pending', 'processing'])
            ->lockForUpdate()
            ->first();

        if ($inFlightRefund) {
            if ($orderRequestId !== null) {
                throw new ConflictHttpException('Giao dá»‹ch hoÃ n tiá»n khÃ¡c Ä‘ang Ä‘Æ°á»£c xá»­ lÃ½.');
            }

            return (int) $inFlightRefund->id;
        }

        $refundedTotal = (int) DB::table('refunds')
            ->where('payment_id', $payment->id)
            ->whereIn('status', ['pending', 'processing', 'succeeded'])
            ->sum('amount');
        $remaining = (int) $payment->amount - $refundedTotal;
        $refundAmount = $amount ?? $remaining;

        if ($remaining <= 0 || $refundAmount <= 0 || $refundAmount > $remaining) {
            throw new ConflictHttpException('Tá»•ng tiá»n hoÃ n khÃ´ng Ä‘Æ°á»£c vÆ°á»£t quÃ¡ sá»‘ tiá»n Ä‘Ã£ thanh toÃ¡n cÃ²n láº¡i.');
        }

        return (int) DB::table('refunds')->insertGetId([
            'payment_id' => $payment->id,
            'order_id' => $payment->order_id,
            'order_request_id' => $orderRequestId,
            'amount' => $refundAmount,
            'reason' => $reason,
            'status' => 'pending',
            'requested_by' => $requestedBy,
            'approved_by' => $approvedBy,
            'created_at' => now(),
        ]);
    }

    /** @return array{id: string, status: string, amount: int} */
    private function finalize(int $refundId, ?string $providerRef, string $status): array
    {
        return DB::transaction(function () use ($refundId, $providerRef, $status): array {
            $refund = Refund::query()->lockForUpdate()->findOrFail($refundId);
            $refund->forceFill([
                'provider_ref' => $providerRef ?? $refund->provider_ref,
                'status' => $status,
                'error_message' => null,
                'processed_at' => in_array($status, ['succeeded', 'failed'], true) ? now() : null,
            ])->save();

            $this->syncPaymentAndOrder($refund);

            return $this->refundResult($refund);
        });
    }

    private function syncPaymentAndOrder(Refund $refund): void
    {
        $succeededTotal = (int) DB::table('refunds')
            ->where('payment_id', $refund->payment_id)
            ->where('status', 'succeeded')
            ->sum('amount');
        $payment = DB::table('payments')->where('id', $refund->payment_id)->first();

        if ($succeededTotal >= (int) $payment->amount) {
            DB::table('payments')->where('id', $payment->id)->update([
                'status' => 'refunded',
                'updated_at' => now(),
            ]);
            DB::table('orders')->where('id', $refund->order_id)->update([
                'payment_status' => 'refunded',
                'updated_at' => now(),
            ]);

            return;
        }

        if ($succeededTotal > 0) {
            DB::table('payments')->where('id', $payment->id)->update([
                'status' => 'partially_refunded',
                'updated_at' => now(),
            ]);
        }
    }

    private function recordGatewayError(int $refundId, Throwable $exception, bool $uncertain): void
    {
        DB::table('refunds')->where('id', $refundId)->update([
            'status' => $uncertain ? 'processing' : 'failed',
            'error_message' => Str::limit($exception->getMessage(), 500),
            'processed_at' => $uncertain ? null : now(),
        ]);
    }

    private function normalizeStripeStatus(string $status): string
    {
        return match ($status) {
            'succeeded' => 'succeeded',
            'failed', 'canceled' => 'failed',
            default => 'processing',
        };
    }

    /** @return array{id: string, status: string, amount: int} */
    private function refundResult(Refund $refund): array
    {
        return [
            'id' => (string) ($refund->provider_ref ?? $refund->id),
            'status' => (string) $refund->status,
            'amount' => (int) $refund->amount,
        ];
    }

    private function paymentIntentId(object $payment): string
    {
        $reference = (string) ($payment->provider_ref ?? '');
        if (str_starts_with($reference, 'pi_')) {
            return $reference;
        }

        $payload = is_string($payment->raw_payload ?? null)
            ? json_decode($payment->raw_payload, true)
            : (array) ($payment->raw_payload ?? []);
        $intent = data_get($payload, 'data.object.payment_intent');
        if (is_array($intent)) {
            $intent = $intent['id'] ?? null;
        }

        if (! is_string($intent) || $intent === '') {
            throw new ConflictHttpException('KhÃ´ng láº¥y Ä‘Æ°á»£c PaymentIntent cá»§a giao dá»‹ch Stripe.');
        }

        return $intent;
    }
}
