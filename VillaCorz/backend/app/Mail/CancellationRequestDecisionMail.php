<?php

namespace App\Mail;

use App\Models\CancellationRequest;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class CancellationRequestDecisionMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(public readonly CancellationRequest $cancelRequest) {}

    public function envelope(): Envelope
    {
        $reference = $this->cancelRequest->booking?->reference ?? 'Booking';
        $status = $this->cancelRequest->status === 'approved' ? 'approved' : 'update';

        return new Envelope(
            subject: "VillaCorz cancellation request {$status} – {$reference}",
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.cancellation-request-decision',
        );
    }
}
