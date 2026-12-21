<?php

namespace App\Modules\Account\Mail;

use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

class PasswordResetOtpMail extends Mailable
{
    public function __construct(
        public readonly string $fullName,
        public readonly string $otp,
        public readonly int $expiresInMinutes,
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: 'Mã OTP đặt lại mật khẩu MBike');
    }

    public function content(): Content
    {
        return new Content(view: 'emails.password-reset-otp');
    }
}
