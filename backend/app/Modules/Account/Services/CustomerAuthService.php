<?php

namespace App\Modules\Account\Services;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Account\Enums\UserStatus;
use App\Modules\Account\Events\AccountActionPerformed;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;
use Spatie\Permission\Models\Role;
use Symfony\Component\HttpKernel\Exception\HttpException;

class CustomerAuthService
{
    public const MAX_FAILED_ATTEMPTS = 5;

    public const LOCKOUT_MINUTES = 15;

    public const TOKEN_NAME = 'customer-auth';

    public function __construct(
        private readonly EmailVerificationService $emailVerificationService,
    ) {}

    /**
     * @param  array{full_name: string, email: string, password: string, phone?: string|null}  $data
     * @return array{user: User, token: string, token_type: string}
     */
    public function register(array $data, ?string $ipAddress = null, ?string $userAgent = null): array
    {
        $email = strtolower(trim($data['email']));

        $user = DB::transaction(function () use ($data, $email): User {
            $user = User::create([
                'full_name' => trim($data['full_name']),
                'email' => $email,
                'phone' => isset($data['phone']) ? trim($data['phone']) : null,
                'password' => $data['password'],
                'status' => UserStatus::Active,
                'last_login_at' => now(),
            ]);

            $customerRole = Role::firstOrCreate([
                'name' => RoleName::Customer->value,
                'guard_name' => 'web',
            ]);

            $user->assignRole($customerRole);

            return $user;
        });

        $this->emailVerificationService->sendCode($user, ignoreErrors: true);

        $token = $user->createToken(self::TOKEN_NAME, ['customer'])->plainTextToken;

        AccountActionPerformed::dispatch(
            $user,
            'customer_register',
            $user,
            null,
            ['email' => $user->email],
            $ipAddress,
            $userAgent,
        );

        return [
            'user' => $user->load(['roles', 'socialAccounts']),
            'token' => $token,
            'token_type' => 'Bearer',
        ];
    }

    /**
     * @return array{user: User, token: string, token_type: string}
     */
    public function login(
        string $email,
        string $password,
        ?string $ipAddress = null,
        ?string $userAgent = null,
    ): array
    {
        $normalizedEmail = strtolower(trim($email));

        $user = User::query()
            ->where('email', $normalizedEmail)
            ->first();

        if (! $user) {
            throw ValidationException::withMessages([
                'email' => ['Email hoặc mật khẩu không chính xác.'],
            ]);
        }

        if ($user->isInternal()) {
            throw new HttpException(403, 'Tài khoản nội bộ vui lòng đăng nhập tại cổng nội bộ.');
        }

        if ($user->isLocked()) {
            throw new HttpException(403, 'Tài khoản của bạn đã bị khóa.');
        }

        if ($user->isTemporarilyLocked()) {
            throw new HttpException(429, 'Tài khoản đang tạm khóa do đăng nhập sai nhiều lần. Vui lòng thử lại sau.');
        }

        if ($user->password === null) {
            throw ValidationException::withMessages([
                'email' => ['Tài khoản này được đăng ký qua mạng xã hội. Vui lòng đăng nhập bằng Google hoặc Facebook.'],
            ]);
        }

        if (! Hash::check($password, $user->password)) {
            $this->recordFailedLoginAttempt($user);

            AccountActionPerformed::dispatch(
                $user,
                'customer_login_failed',
                $user,
                null,
                ['failed_login_count' => $user->failed_login_count],
                $ipAddress,
                $userAgent,
            );

            throw ValidationException::withMessages([
                'email' => ['Email hoặc mật khẩu không chính xác.'],
            ]);
        }

        $user->forceFill([
            'failed_login_count' => 0,
            'locked_until' => null,
            'last_login_at' => now(),
        ])->save();

        $this->emailVerificationService->sendCode($user, ignoreErrors: true);

        $token = $user->createToken(self::TOKEN_NAME, ['customer'])->plainTextToken;

        AccountActionPerformed::dispatch(
            $user,
            'customer_login',
            $user,
            null,
            null,
            $ipAddress,
            $userAgent,
        );

        return [
            'user' => $user->load(['roles', 'socialAccounts']),
            'token' => $token,
            'token_type' => 'Bearer',
        ];
    }

    public function logout(User $user, ?string $ipAddress = null, ?string $userAgent = null): void
    {
        $user->currentAccessToken()?->delete();

        AccountActionPerformed::dispatch(
            $user,
            'customer_logout',
            $user,
            null,
            null,
            $ipAddress,
            $userAgent,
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
