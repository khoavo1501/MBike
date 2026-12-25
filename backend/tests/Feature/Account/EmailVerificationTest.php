<?php

namespace Tests\Feature\Account;

use App\Modules\Account\Mail\EmailVerificationOtpMail;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class EmailVerificationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RoleSeeder::class);
        Mail::fake();
    }

    public function test_register_sends_verification_code_and_customer_can_verify_email(): void
    {
        $this->postJson('/api/v1/auth/register', [
            'full_name' => 'Verify User',
            'email' => 'verify@example.com',
            'password' => 'Secret123!',
            'password_confirmation' => 'Secret123!',
        ])->assertCreated();

        $code = null;

        Mail::assertSent(EmailVerificationOtpMail::class, function (EmailVerificationOtpMail $mail) use (&$code) {
            $code = $mail->code;

            return true;
        });

        $this->assertNotNull($code);

        $this->postJson('/api/v1/auth/verify-email', [
            'email' => 'verify@example.com',
            'code' => $code,
        ])->assertOk()
            ->assertJsonPath('data.email', 'verify@example.com');

        $this->assertDatabaseMissing('users', [
            'email' => 'verify@example.com',
            'email_verified_at' => null,
        ]);
    }

    public function test_wrong_verification_code_is_rejected(): void
    {
        $this->postJson('/api/v1/auth/register', [
            'full_name' => 'Wrong Code User',
            'email' => 'wrongcode@example.com',
            'password' => 'Secret123!',
            'password_confirmation' => 'Secret123!',
        ])->assertCreated();

        $code = null;

        Mail::assertSent(EmailVerificationOtpMail::class, function (EmailVerificationOtpMail $mail) use (&$code) {
            $code = $mail->code;

            return true;
        });

        $wrongCode = $code === '000000' ? '111111' : '000000';

        $this->postJson('/api/v1/auth/verify-email', [
            'email' => 'wrongcode@example.com',
            'code' => $wrongCode,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['code']);
    }

    public function test_resend_verification_returns_ok_for_unknown_email_without_sending_mail(): void
    {
        $this->postJson('/api/v1/auth/resend-verification', [
            'email' => 'missing@example.com',
        ])->assertOk();

        Mail::assertNothingSent();
    }
}
