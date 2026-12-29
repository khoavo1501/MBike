<?php

namespace App\Modules\Order\Services;

use App\Modules\Inventory\Contracts\InventoryServiceInterface;
use App\Modules\Order\Models\Order;
use App\Modules\Order\Models\OrderRequest;
use App\Modules\Order\Models\OrderStatusHistory;
use App\Modules\Payment\Services\RefundService;
use App\Modules\Promo\Contracts\CouponServiceInterface;
use App\Support\Enums\OrderStatus;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

class InternalOrderRequestService
{
    public function __construct(
        private readonly RefundService $refunds,
        private readonly InventoryServiceInterface $inventory,
        private readonly CouponServiceInterface $coupons,
    ) {}

    /**
     * @return array{request: OrderRequest, refund: array{id: string, status: string, amount: int}|null}
     */
    public function decide(int $requestId, int $managerId, string $decision, ?string $note): array
    {
        $result = DB::transaction(function () use ($requestId, $managerId, $decision, $note): array {
            $orderRequest = OrderRequest::query()
                ->with('order')
                ->lockForUpdate()
                ->findOrFail($requestId);

            if ($orderRequest->status !== 'pending') {
                throw new ConflictHttpException('YÃªu cáº§u nÃ y Ä‘Ã£ Ä‘Æ°á»£c xá»­ lÃ½.');
            }

            if ($decision === 'approved') {
                $this->assertApprovalAllowed($orderRequest);
            }

            $refundId = null;
            if ($decision === 'approved' && $orderRequest->order->payment_status === 'paid') {
                $refundId = $this->refunds->createPendingForOrder(
                    (int) $orderRequest->order_id,
                    (int) $orderRequest->requested_by,
                    $managerId,
                    null,
                    $orderRequest->reason,
                    (int) $orderRequest->id,
                );
            }

            if ($decision === 'approved' && in_array($orderRequest->type, ['cancel', 'return'], true)) {
                $this->inventory->restoreForOrder(
                    (int) $orderRequest->order_id,
                    $managerId,
                    $note ?? $orderRequest->reason,
                );
            }

            if ($decision === 'approved' && $orderRequest->type === 'cancel') {
                $this->cancelOrder($orderRequest->order, $managerId, $note ?? $orderRequest->reason);
                $this->releaseCouponUsage($orderRequest);
            }

            if ($decision === 'approved' && $orderRequest->type === 'return') {
                $this->returnOrder($orderRequest->order, $managerId, $note ?? $orderRequest->reason);
                $this->releaseCouponUsage($orderRequest);
            }

            $orderRequest->forceFill([
                'status' => $decision,
                'decided_by' => $managerId,
                'decided_at' => now(),
                'decision_note' => $note,
            ])->save();

            return [
                'request' => $orderRequest->fresh(['order', 'requester']),
                'refund_id' => $refundId,
            ];
        }, attempts: 3);

        $refund = $result['refund_id'] === null
            ? null
            : $this->refunds->process($result['refund_id']);

        return [
            'request' => $result['request'],
            'refund' => $refund,
        ];
    }

    private function assertApprovalAllowed(OrderRequest $orderRequest): void
    {
        $order = $orderRequest->order;
        $allowed = match ($orderRequest->type) {
            'cancel' => in_array($order->status, ['confirmed', 'packing', 'shipping'], true),
            'return' => in_array($order->status, ['delivered', 'completed'], true),
            'refund' => $order->payment_status === 'paid',
            default => false,
        };

        if (! $allowed) {
            throw new ConflictHttpException('YÃªu cáº§u khÃ´ng cÃ²n phÃ¹ há»£p vá»›i tráº¡ng thÃ¡i Ä‘Æ¡n hÃ ng hiá»‡n táº¡i.');
        }
    }

    private function releaseCouponUsage(OrderRequest $orderRequest): void
    {
        if ($orderRequest->order->coupon_code !== null) {
            $this->coupons->releaseUsage((int) $orderRequest->order_id);
        }
    }

    private function cancelOrder(Order $order, int $managerId, string $reason): void
    {
        $this->changeOrderStatus($order, OrderStatus::Cancelled, $managerId, $reason);
        $order->forceFill(['cancel_reason' => $reason])->save();
    }

    private function returnOrder(Order $order, int $managerId, string $reason): void
    {
        $this->changeOrderStatus($order, OrderStatus::Returned, $managerId, $reason);
    }

    private function changeOrderStatus(Order $order, OrderStatus $status, int $managerId, string $reason): void
    {
        $fromStatus = $order->status;
        $order->forceFill(['status' => $status->value])->save();

        OrderStatusHistory::query()->create([
            'order_id' => $order->id,
            'from_status' => $fromStatus,
            'to_status' => $status->value,
            'actor_id' => $managerId,
            'note' => $reason,
            'created_at' => now(),
        ]);

        $order->actions()->create([
            'actor_id' => $managerId,
            'action' => $status === OrderStatus::Cancelled
                ? 'approve_cancel_request'
                : 'approve_return_request',
            'from_status' => $fromStatus,
            'to_status' => $status->value,
            'note' => $reason,
            'created_at' => now(),
        ]);
    }
}
