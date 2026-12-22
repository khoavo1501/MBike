<?php

namespace App\Modules\Notify\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class ComplaintUpdatedMail extends Mailable
{
    use Queueable, SerializesModels;

    /**
     * @param  array<string, mixed>  $complaintData
     */
    public function __construct(
        public readonly array $complaintData,
    ) {}

    public function envelope(): Envelope
    {
        $code = $this->complaintData['code'] ?? '';

        return new Envelope(
            subject: trim("[MBike] Cập nhật khiếu nại {$code}"),
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.complaint-updated',
        );
    }
}
