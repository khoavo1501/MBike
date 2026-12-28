<?php

namespace App\Modules\Notify\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class OrderConfirmationMail extends Mailable
{
    use Queueable, SerializesModels;

    /**
     * @param  array<string, mixed>  $orderData
     */
    public function __construct(
        public readonly array $orderData,
    ) {}

    public function envelope(): Envelope
    {
        $code = $this->orderData['code'] ?? '';

        return new Envelope(
            subject: trim("[MBike] Xác nhận đơn hàng {$code}"),
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.order-confirmation',
        );
    }
}
