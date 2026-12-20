<?php

namespace Tests\Unit\Modules\Notify;

use App\Modules\Notify\Contracts\MailServiceInterface;
use App\Modules\Notify\Mail\ComplaintUpdatedMail;
use App\Modules\Notify\Mail\OrderConfirmationMail;
use App\Modules\Notify\Mail\OrderStatusChangedMail;
use App\Modules\Notify\Mail\OtpMail;
use App\Modules\Notify\Mail\VerifyEmailMail;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class MailServiceTest extends TestCase
{
    public function test_mail_service_is_bound_in_container(): void
    {
        $service = $this->app->make(MailServiceInterface::class);

        $this->assertInstanceOf(MailServiceInterface::class, $service);
    }

    public function test_sends_otp_mail(): void
    {
        Mail::fake();

        $service = $this->app->make(MailServiceInterface::class);
        $service->sendOtp('customer@example.com', '123456', 'reset_password', 10);

        Mail::assertSent(OtpMail::class, function (OtpMail $mail): bool {
            return $mail->hasTo('customer@example.com')
                && $mail->otpCode === '123456'
                && $mail->expiresInMinutes === 10;
        });
    }

    public function test_sends_email_verification_mail(): void
    {
        Mail::fake();

        $service = $this->app->make(MailServiceInterface::class);
        $service->sendEmailVerification('customer@example.com', 'Nguyen Van A', 'https://mbike.local/verify?token=abc');

        Mail::assertSent(VerifyEmailMail::class, function (VerifyEmailMail $mail): bool {
            return $mail->hasTo('customer@example.com')
                && $mail->userName === 'Nguyen Van A';
        });
    }

    public function test_sends_order_confirmation_and_status_changed_mails(): void
    {
        Mail::fake();

        $service = $this->app->make(MailServiceInterface::class);
        $orderData = [
            'code' => 'ORD-001',
            'customer_name' => 'Nguyen Van A',
            'total' => 5000000,
            'payment_method' => 'COD',
        ];

        $service->sendOrderConfirmation('customer@example.com', $orderData);
        $service->sendOrderStatusChanged('customer@example.com', $orderData, 'pending', 'confirmed');

        Mail::assertSent(OrderConfirmationMail::class);
        Mail::assertSent(OrderStatusChangedMail::class);
    }

    public function test_sends_complaint_updated_mail(): void
    {
        Mail::fake();

        $service = $this->app->make(MailServiceInterface::class);
        $service->sendComplaintUpdated('customer@example.com', [
            'code' => 'CMP-001',
            'subject' => 'Hàng trầy xước',
            'status' => 'resolved',
            'resolution' => 'Đã đổi phụ kiện mới.',
        ]);

        Mail::assertSent(ComplaintUpdatedMail::class);
    }
}
