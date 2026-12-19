<?php

namespace App\Modules\Account\Services;

use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpException;

class InternalAuthService
{
    public const MAX_FAILED_ATTEMPTS = 5;

    public const LOCKOUT_MINUTES = 15;

    public const TOKEN_NAME = 'internal-auth';

    public function __construct(
        private readonly AuditLogService $auditLogService,
    ) {}

    /**
     * @return array{user: User, token: string, token_type: string}
     */
    public function login(
        string $username,
        string $password,
        ?string $ipAddress = null,
        ?string $userAgent = null,
    ): array {
        $normalizedUsername = strtolower(trim($username));

        $user = User::query()
            ->where('username', $normalizedUsername)
            ->first();

        if (! $user) {
            throw ValidationException::withMessages([
                'username' => ['Tên đăng nhập hoặc mật khẩu không chính xác.'],
            ]);
        }

        if (! $user->isInternal()) {
            throw new HttpException(403, 'Tài khoản này không có quyền truy cập cổng nội bộ.');
        }

        if ($user->isLocked()) {
            throw new HttpException(403, 'Tài khoản của bạn đã bị khóa.');
        }

        if ($user->isTemporarilyLocked()) {
            throw new HttpException(429, 'Tài khoản đang tạm khóa do đăng nhập sai nhiều lần. Vui lòng thử lại sau.');
        }

        if ($user->password === null || ! Hash::check($password, $user->password)) {
            $this->recordFailedLoginAttempt($user);

            $this->auditLogService->record(
                actor: $user,
                action: 'internal_login_failed',
                targetType: 'users',
                targetId: $user->id,
                ipAddress: $ipAddress,
                userAgent: $userAgent,
            );

            throw ValidationException::withMessages([
                'username' => ['Tên đăng nhập hoặc mật khẩu không chính xác.'],
            ]);
        }

        $user->forceFill([
            'failed_login_count' => 0,
            'locked_until' => null,
            'last_login_at' => now(),
        ])->save();

        $token = $user->createToken(self::TOKEN_NAME, ['internal'])->plainTextToken;

        $this->auditLogService->record(
            actor: $user,
            action: 'internal_login',
            targetType: 'users',
            targetId: $user->id,
            ipAddress: $ipAddress,
            userAgent: $userAgent,
        );

        return [
            'user' => $user->load(['roles', 'staffProfile']),
            'token' => $token,
            'token_type' => 'Bearer',
        ];
    }

    public function logout(User $user, ?string $ipAddress = null, ?string $userAgent = null): void
    {
        $user->currentAccessToken()?->delete();

        $this->auditLogService->record(
            actor: $user,
            action: 'internal_logout',
            targetType: 'users',
            targetId: $user->id,
            ipAddress: $ipAddress,
            userAgent: $userAgent,
        );
    }

    private function recordFailedLoginAttempt(User $user): void
    {
        $attempts = $user->failed_login_count + 1;

        $attributes = [
            'failed_login_count' => $attempts,
        ];

        if ($attempts >= self::MAX_FAILED_ATTEMPTS) {
            $attributes['locked_until'] = now()->addMinutes(self::LOCKOUT_MINUTES);
        }

        $user->forceFill($attributes)->save();
    }
}
