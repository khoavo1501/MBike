<?php

namespace App\Modules\Account\Services;

use App\Models\User;
use App\Modules\Account\Events\AccountActionPerformed;
use App\Modules\Account\Mail\PasswordResetOtpMail;
use App\Modules\Account\Models\PasswordOtp;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class PasswordResetService
{
    public const OTP_TTL_MINUTES = 10;

    public const RESET_TOKEN_TTL_MINUTES = 15;

    public const MAX_ATTEMPTS = 5;

    public const RESEND_COOLDOWN_SECONDS = 60;

    /**
     * Luôn trả về thành công để không lộ email nào tồn tại trong hệ thống.
     */
    public function sendOtp(string $email): void
    {
        $user = $this->findCustomer($email);

        if (! $user) {
            return;
        }

        $latest = PasswordOtp::query()
            ->where('user_id', $user->id)
            ->latest('id')
            ->first();

        if ($latest && $latest->created_at->diffInSeconds(now(), true) < self::RESEND_COOLDOWN_SECONDS) {
            return;
        }

        $otp = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);

        PasswordOtp::query()
            ->where('user_id', $user->id)
            ->whereNull('used_at')
            ->update(['used_at' => now()]);

        PasswordOtp::create([
            'user_id' => $user->id,
            'otp_hash' => Hash::make($otp),
            'attempts' => 0,
            'expires_at' => now()->addMinutes(self::OTP_TTL_MINUTES),
            'created_at' => now(),
        ]);

        Mail::to($user->email)->send(
            new PasswordResetOtpMail($user->full_name, $otp, self::OTP_TTL_MINUTES),
        );

        AccountActionPerformed::dispatch(
            $user,
            'password_reset_requested',
            $user,
            null,
            null,
            request()?->ip(),
            request()?->userAgent(),
        );
    }

    /**
     * @return string reset_token dùng cho bước đặt mật khẩu mới
     */
    public function verifyOtp(string $email, string $otp): string
    {
        $user = $this->findCustomer($email);
        $record = $user ? $this->activeOtp($user) : null;

        if (! $user || ! $record || $record->isExpired()) {
            throw $this->otpError('Mã OTP không hợp lệ hoặc đã hết hạn.');
        }

        if ($record->attempts >= self::MAX_ATTEMPTS) {
            throw $this->otpError('Bạn đã nhập sai quá nhiều lần. Vui lòng yêu cầu mã mới.');
        }

        if (! Hash::check($otp, $record->otp_hash)) {
            $record->increment('attempts');

            throw $this->otpError('Mã OTP không chính xác.');
        }

        $resetToken = Str::random(64);

        $record->forceFill([
            'verified_at' => now(),
            'reset_token_hash' => hash('sha256', $resetToken),
            'expires_at' => now()->addMinutes(self::RESET_TOKEN_TTL_MINUTES),
        ])->save();

        return $resetToken;
    }

    public function resetPassword(string $email, string $resetToken, string $password): void
    {
        $user = $this->findCustomer($email);
        $record = $user ? $this->activeOtp($user) : null;

        if (
            ! $user
            || ! $record
            || $record->verified_at === null
            || $record->isExpired()
            || $record->reset_token_hash === null
            || ! hash_equals($record->reset_token_hash, hash('sha256', $resetToken))
        ) {
            throw ValidationException::withMessages([
                'reset_token' => ['Phiên đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.'],
            ]);
        }

        DB::transaction(function () use ($user, $record, $password): void {
            $user->forceFill([
                'password' => $password,
                'failed_login_count' => 0,
                'locked_until' => null,
                'must_change_password' => false,
            ])->save();

            $record->forceFill(['used_at' => now()])->save();

            $user->tokens()->delete();
        });

        AccountActionPerformed::dispatch(
            $user,
            'password_reset_completed',
            $user,
            null,
            null,
            request()?->ip(),
            request()?->userAgent(),
        );
    }

    private function findCustomer(string $email): ?User
    {
        $user = User::query()->where('email', strtolower(trim($email)))->first();

        if (! $user || $user->isInternal() || $user->isLocked()) {
            return null;
        }

        return $user;
    }

    private function activeOtp(User $user): ?PasswordOtp
    {
        return PasswordOtp::query()
            ->where('user_id', $user->id)
            ->whereNull('used_at')
            ->latest('id')
            ->first();
    }

    private function otpError(string $message): ValidationException
    {
        return ValidationException::withMessages(['otp' => [$message]]);
    }
}
