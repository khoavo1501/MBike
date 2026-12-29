<?php

namespace App\Support\Enums;

enum OrderStatus: string
{
    case Pending = 'pending';
    case Confirmed = 'confirmed';
    case Packing = 'packing';
    case Shipping = 'shipping';
    case Delivered = 'delivered';
    case Completed = 'completed';
    case Rejected = 'rejected';
    case Cancelled = 'cancelled';
    case Returned = 'returned';

    /**
     * @return list<string>
     */
    public static function revenueStatuses(): array
    {
        return [
            self::Delivered->value,
            self::Completed->value,
        ];
    }

    /**
     * @return list<string>
     */
    public static function excludedFromRevenueStatuses(): array
    {
        return [
            self::Rejected->value,
            self::Cancelled->value,
            self::Returned->value,
        ];
    }
}
