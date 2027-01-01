<?php

namespace App\Modules\Notify\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Attachment;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class PosBillMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public readonly string $invoiceNo,
        public readonly string $pdfPath,
        public readonly array $orderDetails = [],
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: "[MBike] Bill bán hàng {$this->invoiceNo}");
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.pos-bill',
            with: [
                'invoiceNo' => $this->invoiceNo,
                'orderDetails' => $this->orderDetails,
            ],
        );
    }

    /** @return array<int, Attachment> */
    public function attachments(): array
    {
        return [
            Attachment::fromStorageDisk('local', $this->pdfPath)
                ->as($this->invoiceNo.'.pdf')
                ->withMime('application/pdf'),
        ];
    }
}
