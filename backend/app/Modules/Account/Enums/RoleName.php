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
}
