<?php

namespace App\Modules\Account\Services;

use App\Models\User;
use App\Modules\Account\Enums\UserStatus;
use App\Modules\Account\Events\AccountActionPerformed;
use App\Modules\Account\Mail\EmailVerificationOtpMail;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\ValidationException;
use Throwable;

class EmailVerificationService
{
    public const CODE_TTL_MINUTES = 15;

    public const MAX_ATTEMPTS = 5;

    public const RESEND_COOLDOWN_SECONDS = 60;

    public function sendCode(User $user, bool $ignoreErrors = false): void
    {
        if ($user->email === null || $user->email_verified_at !== null || $user->isInternal() || $user->isLocked()) {
            return;
        }

        $cooldownKey = $this->cooldownCacheKey($user->email);

        if (Cache::has($cooldownKey)) {
            return;
        }

        $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);

        Cache::put(
            $this->codeCacheKey($user->email),
            [
                'user_id' => $user->id,
                'code_hash' => Hash::make($code),
                'attempts' => 0,
            ],
            now()->addMinutes(self::CODE_TTL_MINUTES),
        );

        Cache::put($cooldownKey, true, now()->addSeconds(self::RESEND_COOLDOWN_SECONDS));

        try {
            Mail::to($user->email)->send(
                new EmailVerificationOtpMail($user->full_name, $code, self::CODE_TTL_MINUTES),
            );
        } catch (Throwable $exception) {
            if (! $ignoreErrors) {
                throw $exception;
            }

            Log::warning('Failed to send email verification OTP.', [
                'user_id' => $user->id,
                'error' => $exception->getMessage(),
            ]);
        }
    }

    public function resendByEmail(string $email): void
    {
        $user = User::query()
            ->where('email', strtolower(trim($email)))
            ->first();

        if (! $user) {
            return;
        }

        $this->sendCode($user);
    }

    public function verify(string $email, string $code): User
    {
        $normalizedEmail = strtolower(trim($email));

        $user = User::query()
            ->where('email', $normalizedEmail)
            ->first();

        if (! $user || $user->isInternal() || $user->isLocked()) {
            throw ValidationException::withMessages([
                'code' => ['Mã xác thực không hợp lệ hoặc đã hết hạn.'],
            ]);
        }

        if ($user->email_verified_at !== null) {
            return $user;
        }

        $cacheKey = $this->codeCacheKey($normalizedEmail);
        $payload = Cache::get($cacheKey);

        if (! is_array($payload) || ($payload['user_id'] ?? null) !== $user->id) {
            throw ValidationException::withMessages([
                'code' => ['Mã xác thực không hợp lệ hoặc đã hết hạn.'],
            ]);
        }

        if ((int) ($payload['attempts'] ?? 0) >= self::MAX_ATTEMPTS) {
            Cache::forget($cacheKey);

            throw ValidationException::withMessages([
                'code' => ['Bạn đã nhập sai quá nhiều lần. Vui lòng yêu cầu gửi lại mã mới.'],
            ]);
        }

        if (! Hash::check($code, (string) ($payload['code_hash'] ?? ''))) {
            $payload['attempts'] = (int) ($payload['attempts'] ?? 0) + 1;
            Cache::put($cacheKey, $payload, now()->addMinutes(self::CODE_TTL_MINUTES));

            throw ValidationException::withMessages([
                'code' => ['Mã xác thực không chính xác.'],
            ]);
        }

        $updates = ['email_verified_at' => now()];

        if ($user->status === UserStatus::PendingVerification) {
            $updates['status'] = UserStatus::Active;
        }

        $user->forceFill($updates)->save();
        Cache::forget($cacheKey);
        Cache::forget($this->cooldownCacheKey($normalizedEmail));

        AccountActionPerformed::dispatch(
            $user,
            'email_verified',
            $user,
            null,
            ['email' => $user->email],
            request()?->ip(),
            request()?->userAgent(),
        );

        return $user->load(['roles', 'socialAccounts']);
    }

    private function codeCacheKey(string $email): string
    {
        return 'email_verification_code:'.strtolower(trim($email));
    }

    private function cooldownCacheKey(string $email): string
    {
        return 'email_verification_cooldown:'.strtolower(trim($email));
    }
}
