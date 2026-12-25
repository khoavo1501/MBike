<?php

namespace App\Modules\Account\Enums;

enum RoleName: string
{
    case Admin = 'admin';
    case Manager = 'manager';
    case Staff = 'staff';
    case Customer = 'customer';

    /**
     * @return list<string>
     */
    public static function internalValues(): array
    {
        return [
            self::Admin->value,
            self::Manager->value,
            self::Staff->value,
        ];
    }

    /**
     * @return list<string>
     */
    public static function allValues(): array
    {
        return array_column(self::cases(), 'value');
    }

    public function prefix(): ?string
    {
        return match ($this) {
            self::Admin => 'ad',
            self::Manager => 'mg',
            self::Staff => 'st',
            self::Customer => null,
        };
    }

    /**
     * Cấp bậc theo thiết kế hệ thống: số nhỏ hơn = cấp cao hơn.
     * Admin (0) > Manager (1) > Staff (2) > Customer (3).
     */
    public function level(): int
    {
        return match ($this) {
            self::Admin => 0,
            self::Manager => 1,
            self::Staff => 2,
            self::Customer => 3,
        };
    }
}
