<?php

namespace App\Modules\Account\Services;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use InvalidArgumentException;

class UsernameGeneratorService
{
    /**
     * Tự sinh username theo mẫu <mã chức vụ><3 chữ số> (ad001, mg001, st001...).
     * Bao gồm cả tài khoản đã xóa mềm để không bao giờ tái sử dụng username cũ.
     */
    public function generate(RoleName $role): string
    {
        $prefix = $role->prefix();

        if ($prefix === null) {
            throw new InvalidArgumentException("Vai trò {$role->value} không sử dụng username nội bộ.");
        }

        $existingUsernames = User::withTrashed()
            ->where('username', 'like', $prefix.'%')
            ->pluck('username');

        $maxSequence = 0;

        foreach ($existingUsernames as $username) {
            if (is_string($username) && preg_match('/^'.preg_quote($prefix, '/').'(\d+)$/', $username, $matches) === 1) {
                $sequence = (int) $matches[1];

                if ($sequence > $maxSequence) {
                    $maxSequence = $sequence;
                }
            }
        }

        $nextSequence = $maxSequence + 1;

        return sprintf('%s%03d', $prefix, $nextSequence);
    }
}
