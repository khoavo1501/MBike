<?php

namespace App\Modules\Order\Services;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Account\Enums\UserStatus;
use App\Modules\Inventory\Exceptions\InventoryConflictException;
use App\Modules\Inventory\Services\InventoryService;
use App\Modules\Notify\Events\OrderStatusChanged;
use App\Modules\Notify\Services\NotificationService;
use App\Modules\Order\Exceptions\OrderWorkflowException;
use App\Modules\Order\Models\Order;
use App\Modules\Payment\Services\InvoiceService;
use App\Modules\Payment\Services\RefundService;
use App\Modules\Promo\Contracts\CouponServiceInterface;
use App\Support\Enums\OrderStatus;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\DB;

class InternalOrderWorkflowService
{
    public function __construct(
        private readonly InventoryService $inventoryService,
        private readonly NotificationService $notificationService,
        private readonly CouponServiceInterface $couponService,
        private readonly InvoiceService $invoices,
        private readonly RefundService $refunds,
    ) {}

    public function confirm(int $orderId, int $actorId): Order
    {
        return DB::transaction(function () use ($orderId, $actorId): Order {
            $order = $this->lockOrder($orderId);
            $this->assertStatus($order, OrderStatus::Pending->value);
            $this->assertSpecialOrderApproved($order);
            $items = $order->items()->orderBy('variant_id')->orderBy('id')->get();

            if ($items->isEmpty()) {
                throw new OrderWorkflowException('An order without items cannot be confirmed.');
            }

            try {
                foreach ($items as $item) {
                    $this->inventoryService->deduct($item->variant_id, $item->quantity, $order->id, $actorId, 'Order confirmed');
                }
            } catch (InventoryConflictException|ModelNotFoundException $exception) {
                throw new OrderWorkflowException('There is not enough stock to confirm this order.', previous: $exception);
            }

            $this->transitionStatus($order, OrderStatus::Confirmed->value, $actorId, null, [
                'confirmed_by' => $actorId,
                'confirmed_at' => now(),
            ]);

            return $this->freshOrder($order);
        });
    }

    public function decideSpecial(int $orderId, int $actorId, string $decision, ?string $note): Order
    {
        $result = DB::transaction(function () use ($orderId, $actorId, $decision, $note): array {
            $order = $this->lockOrder($orderId);
            $threshold = (int) config('orders.special_approval_threshold');

            if ($order->status !== OrderStatus::Pending->value) {
                throw new OrderWorkflowException('Only pending orders can receive a special approval decision.');
            }

            if ((int) $order->grand_total <= $threshold) {
                throw new OrderWorkflowException('This order does not exceed the special approval threshold.');
            }

            $latestDecision = $order->actions()
                ->whereIn('action', ['approve_special', 'reject_special'])
                ->latest('id')
                ->first(['action', 'created_at']);

            if ($latestDecision !== null && $latestDecision->created_at->greaterThanOrEqualTo($order->updated_at)) {
                throw new OrderWorkflowException('A special approval decision has already been recorded for this order.');
            }

            if ($decision === 'rejected') {
                $refundId = $order->payment_status === 'paid'
                    ? $this->refunds->createPendingForOrder(
                        (int) $order->id,
                        $actorId,
                        $actorId,
                        null,
                        $note ?? 'Special order rejected',
                    )
                    : null;
                $items = $order->items()->orderBy('variant_id')->orderBy('id')->get();

                try {
                    foreach ($items as $item) {
                        $this->inventoryService->release(
                            (int) $item->variant_id,
                            (int) $item->quantity,
                            (int) $order->id,
                            $actorId,
                            $note ?? 'Special order rejected',
                        );
                    }
                } catch (InventoryConflictException|ModelNotFoundException $exception) {
                    throw new OrderWorkflowException('The order reservation could not be released.', previous: $exception);
                }

                $this->transitionStatus($order, OrderStatus::Rejected->value, $actorId, $note, [
                    'cancel_reason' => $note,
                ]);

                if ($order->coupon_code !== null) {
                    $this->couponService->releaseUsage((int) $order->id);
                }
            } else {
                $refundId = null;
            }

            $order->actions()->create([
                'actor_id' => $actorId,
                'action' => $decision === 'approved' ? 'approve_special' : 'reject_special',
                'from_status' => $order->status,
                'to_status' => $order->status,
                'note' => $note,
                'created_at' => now(),
            ]);

            return ['order' => $this->freshOrder($order), 'refund_id' => $refundId];
        });

        if ($result['refund_id'] !== null) {
            $this->refunds->process($result['refund_id']);
        }

        return $result['order'];
    }

    public function reject(int $orderId, int $actorId, string $reason): Order
    {
        $result = DB::transaction(function () use ($orderId, $actorId, $reason): array {
            $order = $this->lockOrder($orderId);
            $this->assertStatus($order, OrderStatus::Pending->value);
            $refundId = $order->payment_status === 'paid'
                ? $this->refunds->createPendingForOrder(
                    (int) $order->id,
                    $actorId,
                    $actorId,
                    null,
                    $reason,
                )
                : null;
            $items = $order->items()->orderBy('variant_id')->orderBy('id')->get();

            try {
                foreach ($items as $item) {
                    $this->inventoryService->release($item->variant_id, $item->quantity, $order->id, $actorId, $reason);
                }
            } catch (InventoryConflictException|ModelNotFoundException $exception) {
                throw new OrderWorkflowException('The order reservation could not be released.', previous: $exception);
            }

            $this->transitionStatus($order, OrderStatus::Rejected->value, $actorId, $reason, [
                'cancel_reason' => $reason,
            ]);

            if ($order->coupon_code !== null) {
                $this->couponService->releaseUsage((int) $order->id);
            }

            return ['order' => $this->freshOrder($order), 'refund_id' => $refundId];
        });

        if ($result['refund_id'] !== null) {
            $this->refunds->process($result['refund_id']);
        }

        return $result['order'];
    }

    public function changeStatus(int $orderId, int $actorId, string $status): Order
    {
        return DB::transaction(function () use ($orderId, $actorId, $status): Order {
            $order = $this->lockOrder($orderId);
            $allowedNext = [
                OrderStatus::Confirmed->value => OrderStatus::Packing->value,
                OrderStatus::Packing->value => OrderStatus::Shipping->value,
                OrderStatus::Shipping->value => OrderStatus::Delivered->value,
                OrderStatus::Delivered->value => OrderStatus::Completed->value,
            ];

            if (($allowedNext[$order->status] ?? null) !== $status) {
                throw new OrderWorkflowException('The requested order status transition is not allowed.');
            }

            $attributes = [];
            if (
                $status === OrderStatus::Delivered->value
                && $order->payment_method === 'cod'
                && $order->payment_status === 'unpaid'
            ) {
                $this->recordCodPayment($order);
                $attributes['payment_status'] = 'paid';
            }

            $this->transitionStatus($order, $status, $actorId, attributes: $attributes);
            if (isset($attributes['payment_status'])) {
                $this->invoices->issue($order);
            }

            return $this->freshOrder($order);
        });
    }

    public function escalate(int $orderId, int $actorId, ?string $note): Order
    {
        return DB::transaction(function () use ($orderId, $actorId, $note): Order {
            $order = $this->lockOrder($orderId);
            $manager = User::query()
                ->role(RoleName::Manager->value)
                ->where('status', UserStatus::Active->value)
                ->orderBy('id')
                ->first();

            if ($manager === null) {
                throw new OrderWorkflowException('No active manager is available to receive this escalation.');
            }

            $order->update(['escalated_to' => $manager->id]);
            $order->actions()->create([
                'actor_id' => $actorId,
                'action' => 'escalate',
                'from_status' => $order->status,
                'to_status' => $order->status,
                'note' => $note,
                'created_at' => now(),
            ]);
            $this->notificationService->notifyUser(
                (int) $manager->id,
                'order_escalation',
                'Đơn hàng cần quản lý xử lý',
                sprintf('Đơn hàng %s được chuyển cấp bởi nhân viên #%d.', $order->order_code, $actorId),
                [
                    'order_id' => $order->id,
                    'order_code' => $order->order_code,
                    'escalated_by' => $actorId,
                    'note' => $note,
                ],
            );

            return $this->freshOrder($order);
        });
    }

    private function lockOrder(int $orderId): Order
    {
        return Order::query()->lockForUpdate()->findOrFail($orderId);
    }

    private function assertStatus(Order $order, string $expected): void
    {
        if ($order->status !== $expected) {
            throw new OrderWorkflowException('This action is not available for the current order status.');
        }
    }

    private function assertSpecialOrderApproved(Order $order): void
    {
        if ((int) $order->grand_total <= (int) config('orders.special_approval_threshold')) {
            return;
        }

        $latestDecision = $order->actions()
            ->whereIn('action', ['approve_special', 'reject_special'])
            ->latest('id')
            ->first(['action', 'created_at']);

        if (
            $latestDecision?->action !== 'approve_special'
            || $latestDecision->created_at->lt($order->updated_at)
        ) {
            throw new OrderWorkflowException('A manager must approve this high-value order before it can be confirmed.');
        }
    }

    private function recordCodPayment(Order $order): void
    {
        $paymentExists = DB::table('payments')
            ->where('order_id', $order->id)
            ->where('method', 'cod')
            ->whereIn('status', ['succeeded', 'partially_refunded', 'refunded'])
            ->exists();

        if ($paymentExists) {
            return;
        }

        DB::table('payments')->insert([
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
    }

    /** @param array<string, mixed> $attributes */
    private function transitionStatus(
        Order $order,
        string $status,
        int $actorId,
        ?string $note = null,
        array $attributes = [],
    ): void {
        $fromStatus = $order->status;
        $order->update(['status' => $status, ...$attributes]);
        $order->statusHistories()->create([
            'from_status' => $fromStatus,
            'to_status' => $status,
            'actor_id' => $actorId,
            'note' => $note,
            'created_at' => now(),
        ]);
        $order->actions()->create([
            'actor_id' => $actorId,
            'action' => match ($status) {
                OrderStatus::Confirmed->value => 'confirm',
                OrderStatus::Rejected->value => 'reject',
                default => 'status_change',
            },
            'from_status' => $fromStatus,
            'to_status' => $status,
            'note' => $note,
            'created_at' => now(),
        ]);

        if ($order->user_id !== null) {
            $order->loadMissing('user');

            OrderStatusChanged::dispatch(
                (int) $order->user_id,
                $order->user?->email ?? '',
                [
                    'id' => $order->id,
                    'code' => $order->order_code,
                    'grand_total' => $order->grand_total,
                ],
                $fromStatus,
                $status,
            );
        }
    }

    private function freshOrder(Order $order): Order
    {
        return $order->fresh(['user:id,full_name,email,phone', 'items'])->loadCount('items');
    }
}
