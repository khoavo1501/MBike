<?php

namespace Tests\Feature\Account;

use App\Models\User;
use App\Modules\Account\Enums\RoleName;
use App\Modules\Account\Mail\PasswordResetOtpMail;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class PasswordResetTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RoleSeeder::class);
        Mail::fake();
    }

    private function customer(): User
    {
        $user = User::factory()->create([
            'email' => 'reset@example.com',
            'password' => 'OldPass123!',
        ]);
        $user->assignRole(RoleName::Customer->value);

        return $user;
    }

    private function captureOtp(): string
    {
        $otp = null;

        Mail::assertSent(PasswordResetOtpMail::class, function (PasswordResetOtpMail $mail) use (&$otp) {
            $otp = $mail->otp;

            return true;
        });

        return (string) $otp;
    }

    public function test_full_reset_flow(): void
    {
        $this->customer();

        $this->postJson('/api/v1/auth/forgot-password', ['email' => 'reset@example.com'])->assertOk();
        $otp = $this->captureOtp();

        $token = $this->postJson('/api/v1/auth/verify-otp', [
            'email' => 'reset@example.com',
            'otp' => $otp,
        ])->assertOk()->json('data.reset_token');

        $this->postJson('/api/v1/auth/reset-password', [
            'email' => 'reset@example.com',
            'reset_token' => $token,
            'password' => 'NewPass123!',
            'password_confirmation' => 'NewPass123!',
        ])->assertOk();

        $this->postJson('/api/v1/auth/login', [
            'email' => 'reset@example.com',
            'password' => 'NewPass123!',
        ])->assertOk();
    }

    public function test_unknown_email_returns_ok_without_sending_mail(): void
    {
        $this->postJson('/api/v1/auth/forgot-password', ['email' => 'nobody@example.com'])->assertOk();

        Mail::assertNothingSent();
    }

    public function test_wrong_otp_is_rejected(): void
    {
        $this->customer();
        $this->postJson('/api/v1/auth/forgot-password', ['email' => 'reset@example.com'])->assertOk();

        $this->postJson('/api/v1/auth/verify-otp', [
            'email' => 'reset@example.com',
            'otp' => $this->captureOtp() === '000000' ? '111111' : '000000',
        ])->assertUnprocessable()->assertJsonValidationErrors(['otp']);
    }

    public function test_reset_requires_verified_token(): void
    {
        $this->customer();
        $this->postJson('/api/v1/auth/forgot-password', ['email' => 'reset@example.com'])->assertOk();

        $this->postJson('/api/v1/auth/reset-password', [
            'email' => 'reset@example.com',
            'reset_token' => 'fake',
            'password' => 'NewPass123!',
            'password_confirmation' => 'NewPass123!',
        ])->assertUnprocessable()->assertJsonValidationErrors(['reset_token']);
    }
}
