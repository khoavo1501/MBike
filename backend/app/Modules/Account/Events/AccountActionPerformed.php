<?php

namespace App\Modules\Account\Events;

use App\Models\User;
use Illuminate\Foundation\Events\Dispatchable;

/**
 * Sự kiện cho mọi thao tác quản trị tài khoản cần ghi audit log
 * (tạo nhân viên, đặt lại mật khẩu, khóa/mở khóa, xóa, sửa khách hàng...).
 */
class AccountActionPerformed
{
    use Dispatchable;

    /**
     * @param  array<string, mixed>|null  $oldValues
     * @param  array<string, mixed>|null  $newValues
     */
    public function __construct(
        public readonly ?User $actor,
        public readonly string $action,
        public readonly ?User $target = null,
        public readonly ?array $oldValues = null,
        public readonly ?array $newValues = null,
        public readonly ?string $ipAddress = null,
        public readonly ?string $userAgent = null,
    ) {}
}
