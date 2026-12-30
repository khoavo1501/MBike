<?php

namespace App\Modules\Order\Services;

use App\Modules\Order\Models\Order;
use App\Support\Enums\OrderStatus;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

class OrderStateMachine
{
    /**
     * @var array<string, list<string>>
     */
    private const TRANSITIONS = [
        'pending' => ['confirmed', 'rejected', 'cancelled'],
        'confirmed' => ['packing'],
        'packing' => ['shipping'],
        'shipping' => ['delivered'],
        'delivered' => ['completed'],
        'completed' => [],
        'rejected' => [],
        'cancelled' => [],
        'returned' => [],
    ];

    public function canTransition(OrderStatus $from, OrderStatus $to): bool
    {
        return in_array($to->value, self::TRANSITIONS[$from->value] ?? [], true);
    }

    public function assertCanTransition(Order $order, OrderStatus $to): void
    {
        $from = OrderStatus::tryFrom((string) $order->status);
        if ($from === null || ! $this->canTransition($from, $to)) {
            throw new ConflictHttpException('Đơn hàng không thể chuyển từ trạng thái hiện tại sang trạng thái được yêu cầu.');
        }
    }

    public function assertCustomerCanEdit(Order $order): void
    {
        if ($order->status !== OrderStatus::Pending->value) {
            throw new ConflictHttpException('Chỉ có thể sửa đơn hàng khi đơn đang chờ xác nhận.');
        }
    }
}
