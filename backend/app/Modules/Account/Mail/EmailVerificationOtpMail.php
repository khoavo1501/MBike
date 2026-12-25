<?php

namespace App\Modules\Account\Mail;

use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

class EmailVerificationOtpMail extends Mailable
{
    public function __construct(
        public readonly string $fullName,
        public readonly string $code,
        public readonly int $expiresInMinutes,
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: 'Mã xác thực email tài khoản MBike');
    }

    public function content(): Content
    {
        return new Content(view: 'emails.email-verification-otp');
    }
}
