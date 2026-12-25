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

    public function changePassword(
        User $user,
        string $currentPassword,
        string $newPassword,
        ?string $ipAddress = null,
        ?string $userAgent = null,
    ): void {
        if ($user->password === null || ! Hash::check($currentPassword, $user->password)) {
            throw ValidationException::withMessages([
                'current_password' => ['Mật khẩu hiện tại không chính xác.'],
            ]);
        }

        $user->forceFill([
            'password' => $newPassword,
            'must_change_password' => false,
            'failed_login_count' => 0,
            'locked_until' => null,
        ])->save();

        $currentTokenId = $user->currentAccessToken()?->id;

        if ($currentTokenId !== null) {
            $user->tokens()->where('id', '!=', $currentTokenId)->delete();
        }

        $this->auditLogService->record(
            actor: $user,
            action: 'internal_change_password',
            targetType: 'users',
            targetId: $user->id,
            ipAddress: $ipAddress,
            userAgent: $userAgent,
        );
    }

    /**
     * @param  array{full_name: string, phone?: string|null}  $data
     */
    public function updateProfile(
        User $user,
        array $data,
        ?string $ipAddress = null,
        ?string $userAgent = null,
    ): User {
        $oldValues = [
            'full_name' => $user->full_name,
            'phone' => $user->phone,
        ];

        $user->forceFill([
            'full_name' => $data['full_name'],
            'phone' => $data['phone'] ?? null,
        ])->save();

        $this->auditLogService->record(
            actor: $user,
            action: 'internal_update_profile',
            targetType: 'users',
            targetId: $user->id,
            oldValues: $oldValues,
            newValues: [
                'full_name' => $user->full_name,
                'phone' => $user->phone,
            ],
            ipAddress: $ipAddress,
            userAgent: $userAgent,
        );

        return $user->load(['roles', 'staffProfile']);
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
