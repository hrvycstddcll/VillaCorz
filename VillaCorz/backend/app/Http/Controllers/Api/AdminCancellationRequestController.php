<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Mail\CancellationRequestDecisionMail;
use App\Models\Booking;
use App\Models\CancellationRequest;
use App\Models\PaymentEvent;
use App\Services\ActivityLogger;
use App\Notifications\CustomerBookingNotification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\ValidationException;

class AdminCancellationRequestController extends Controller
{
    public function approve(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'decision_notes' => ['nullable', 'string', 'max:2000'],
            'refund_amount' => ['nullable', 'numeric', 'min:0'],
            'refund_method' => ['nullable', 'string', 'max:40'],
            'refund_notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $cancelRequest = $this->lockedRequest($id);
        $booking = $cancelRequest->booking;

        $this->assertDecidable($cancelRequest, $booking, 'approve');

        if ($booking->status === 'expired') {
            throw ValidationException::withMessages([
                'status' => 'Expired cancellation requests cannot be approved. Reject to close the request for audit.',
            ]);
        }

        $payment = $booking->payment;
        $paidAmount = $payment && in_array($payment->status, ['paid', 'refund_pending', 'refunded'], true)
            ? (float) $payment->amount
            : 0.0;
        $refundApplicable = $paidAmount > 0;
        $refundAmount = $refundApplicable
            ? (float) ($validated['refund_amount'] ?? $paidAmount)
            : null;

        if ($refundApplicable && $refundAmount > $paidAmount) {
            throw ValidationException::withMessages([
                'refund_amount' => 'Refund amount cannot exceed the paid amount.',
            ]);
        }

        DB::transaction(function () use ($request, $cancelRequest, $booking, $payment, $validated, $refundApplicable, $refundAmount) {
            $cancelRequest->forceFill([
                'status' => 'approved',
                'reviewed_by' => $request->user()->id,
                'reviewed_at' => now(),
                'decision_notes' => $validated['decision_notes'] ?? null,
                'refund_status' => $refundApplicable ? 'refund_pending' : 'not_applicable',
                'refund_amount' => $refundAmount,
                'refund_method' => $refundApplicable ? ($validated['refund_method'] ?? $payment?->method) : null,
                'refund_notes' => $validated['refund_notes'] ?? null,
                'refund_processed_at' => null,
                'refund_actor_id' => null,
            ])->save();

            $booking->forceFill(['status' => 'cancelled'])->save();

            if ($payment && $payment->status !== 'cancelled') {
                $payment->forceFill([
                    'status' => $refundApplicable ? 'refund_pending' : 'cancelled',
                ])->save();
            }

            PaymentEvent::record('cancel_approved', $payment, $booking, 'admin', [
                'request_id' => $cancelRequest->id,
                'refund_status' => $cancelRequest->refund_status,
                'refund_amount' => $cancelRequest->refund_amount,
            ], null, $request);

            ActivityLogger::record(
                'cancellation_approved',
                $request->user(),
                "Approved cancellation request for booking {$booking->reference}.",
                CancellationRequest::class,
                $cancelRequest->id,
                [
                    'booking_reference' => $booking->reference,
                    'refund_status' => $cancelRequest->refund_status,
                    'refund_amount' => $cancelRequest->refund_amount,
                ],
                $request,
            );
        });

        $cancelRequest = $cancelRequest->fresh(['booking.payment', 'user', 'reviewer', 'refundActor', 'proof']);
        $this->notifyGuest($cancelRequest);
        $cancelRequest->user?->notify(new CustomerBookingNotification(
            title: 'Cancellation approved',
            message: $cancelRequest->refund_status === 'refund_pending'
                ? "Your cancellation for {$booking->reference} was approved. A refund is pending."
                : "Your cancellation for {$booking->reference} was approved.",
            type: 'cancellation_approved',
            reference: $booking->reference,
        ));

        return response()->json(['success' => true, 'data' => $this->payload($cancelRequest)]);
    }

    public function reject(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'decision_notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $cancelRequest = $this->lockedRequest($id);
        $booking = $cancelRequest->booking;
        $this->assertDecidable($cancelRequest, $booking, 'reject');

        DB::transaction(function () use ($request, $cancelRequest, $booking, $validated) {
            $cancelRequest->forceFill([
                'status' => 'rejected',
                'reviewed_by' => $request->user()->id,
                'reviewed_at' => now(),
                'decision_notes' => $validated['decision_notes'] ?? null,
                'refund_status' => $cancelRequest->refund_status ?? 'not_applicable',
            ])->save();

            PaymentEvent::record('cancel_rejected', $booking->payment, $booking, 'admin', [
                'request_id' => $cancelRequest->id,
            ], null, $request);

            ActivityLogger::record(
                'cancellation_rejected',
                $request->user(),
                "Rejected cancellation request for booking {$booking->reference}.",
                CancellationRequest::class,
                $cancelRequest->id,
                ['booking_reference' => $booking->reference],
                $request,
            );
        });

        $cancelRequest = $cancelRequest->fresh(['booking.payment', 'user', 'reviewer', 'refundActor', 'proof']);
        $this->notifyGuest($cancelRequest);
        $cancelRequest->user?->notify(new CustomerBookingNotification(
            title: 'Cancellation update',
            message: "Your cancellation request for {$booking->reference} was rejected.",
            type: 'cancellation_rejected',
            reference: $booking->reference,
        ));

        return response()->json(['success' => true, 'data' => $this->payload($cancelRequest)]);
    }

    public function markRefunded(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'refund_amount' => ['required', 'numeric', 'min:0'],
            'refund_method' => ['nullable', 'string', 'max:40'],
            'refund_notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $cancelRequest = $this->lockedRequest($id);
        $booking = $cancelRequest->booking;
        $payment = $booking->payment;

        if ($cancelRequest->status !== 'approved' || $cancelRequest->refund_status !== 'refund_pending') {
            throw ValidationException::withMessages([
                'refund_status' => 'Only approved requests with pending refunds can be marked refunded.',
            ]);
        }

        $paidAmount = $payment ? (float) $payment->amount : 0.0;
        if ((float) $validated['refund_amount'] > $paidAmount) {
            throw ValidationException::withMessages([
                'refund_amount' => 'Refund amount cannot exceed the paid amount.',
            ]);
        }

        DB::transaction(function () use ($request, $cancelRequest, $booking, $payment, $validated) {
            $cancelRequest->forceFill([
                'refund_status' => 'refunded',
                'refund_amount' => $validated['refund_amount'],
                'refund_method' => $validated['refund_method'] ?? $cancelRequest->refund_method ?? $payment?->method,
                'refund_notes' => $validated['refund_notes'] ?? $cancelRequest->refund_notes,
                'refund_processed_at' => now(),
                'refund_actor_id' => $request->user()->id,
            ])->save();

            if ($payment) {
                $payment->forceFill(['status' => 'refunded'])->save();
            }

            PaymentEvent::record('refund_marked', $payment, $booking, 'admin', [
                'request_id' => $cancelRequest->id,
                'refund_amount' => $cancelRequest->refund_amount,
                'refund_method' => $cancelRequest->refund_method,
            ], null, $request);

            ActivityLogger::record(
                'cancellation_refunded',
                $request->user(),
                "Marked refund for booking {$booking->reference}.",
                CancellationRequest::class,
                $cancelRequest->id,
                [
                    'booking_reference' => $booking->reference,
                    'refund_amount' => $cancelRequest->refund_amount,
                ],
                $request,
            );
        });

        $cancelRequest = $cancelRequest->fresh(['booking.payment', 'user', 'reviewer', 'refundActor', 'proof']);
        $this->notifyGuest($cancelRequest);
        $cancelRequest->user?->notify(new CustomerBookingNotification(
            title: 'Refund completed',
            message: "The refund for reservation {$booking->reference} has been marked as completed.",
            type: 'refund_completed',
            reference: $booking->reference,
        ));

        return response()->json(['success' => true, 'data' => $this->payload($cancelRequest)]);
    }

    public function proof(int $id)
    {
        $cancelRequest = CancellationRequest::query()->with('proof')->findOrFail($id);
        $proof = $cancelRequest->proof;

        abort_unless($proof, 404, 'No proof file was uploaded for this request.');

        $filename = $proof->original_name ?: basename($proof->path);
        $mime = $proof->mime ?: 'application/octet-stream';

        return response($proof->contents, 200, [
            'Content-Type' => $mime,
            'Content-Disposition' => 'inline; filename="'.addslashes($filename).'"',
        ]);
    }

    private function lockedRequest(int $id): CancellationRequest
    {
        return DB::transaction(function () use ($id) {
            return CancellationRequest::query()
                ->with(['booking.payment', 'booking.rooms', 'proof', 'user', 'reviewer', 'refundActor'])
                ->lockForUpdate()
                ->findOrFail($id);
        }, 3);
    }

    private function assertDecidable(CancellationRequest $cancelRequest, Booking $booking, string $action): void
    {
        if ($cancelRequest->status !== 'pending') {
            throw ValidationException::withMessages([
                'status' => 'This cancellation request has already been reviewed.',
            ]);
        }

        if (in_array($booking->status, ['cancelled', 'completed'], true)) {
            throw ValidationException::withMessages([
                'status' => "Cannot {$action} this request because the booking is already {$booking->status}.",
            ]);
        }
    }

    private function notifyGuest(CancellationRequest $cancelRequest): void
    {
        $booking = $cancelRequest->booking;
        $email = $booking?->contact_email;
        if (! is_string($email) || trim($email) === '') {
            return;
        }

        try {
            Mail::to($email, $booking->contact_name)->send(new CancellationRequestDecisionMail($cancelRequest));
        } catch (\Throwable $exception) {
            report($exception);
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function payload(CancellationRequest $cancelRequest): array
    {
        $booking = $cancelRequest->booking;
        $payment = $booking?->payment;

        return [
            'id' => $cancelRequest->id,
            'status' => $cancelRequest->status,
            'reason' => $cancelRequest->reason,
            'decision_notes' => $cancelRequest->decision_notes,
            'requested_at' => $cancelRequest->created_at?->toIso8601String(),
            'reviewed_at' => $cancelRequest->reviewed_at?->toIso8601String(),
            'reviewed_by' => $cancelRequest->reviewer ? trim($cancelRequest->reviewer->firstname.' '.$cancelRequest->reviewer->lastname) : null,
            'refund_status' => $cancelRequest->refund_status,
            'refund_amount' => $cancelRequest->refund_amount !== null ? (string) $cancelRequest->refund_amount : null,
            'refund_method' => $cancelRequest->refund_method,
            'refund_notes' => $cancelRequest->refund_notes,
            'refund_processed_at' => $cancelRequest->refund_processed_at?->toIso8601String(),
            'refund_actor' => $cancelRequest->refundActor ? trim($cancelRequest->refundActor->firstname.' '.$cancelRequest->refundActor->lastname) : null,
            'has_proof' => $cancelRequest->proof !== null,
            'booking_reference' => $booking?->reference,
            'booking_status' => $booking?->status,
            'payment_status' => $payment?->status,
            'payment_amount' => $payment ? (string) $payment->amount : null,
        ];
    }
}
