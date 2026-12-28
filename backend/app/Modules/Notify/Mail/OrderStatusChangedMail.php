<?php

namespace App\Modules\Notify\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class OrderStatusChangedMail extends Mailable
{
    use Queueable, SerializesModels;

    /**
     * @param  array<string, mixed>  $orderData
     */
    public function __construct(
        public readonly array $orderData,
        public readonly string $fromStatus,
        public readonly string $toStatus,
    ) {}

    public function envelope(): Envelope
    {
        $code = $this->orderData['code'] ?? '';

        return new Envelope(
            subject: trim("[MBike] Cập nhật trạng thái đơn hàng {$code}"),
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.order-status-changed',
        );
    }
}
