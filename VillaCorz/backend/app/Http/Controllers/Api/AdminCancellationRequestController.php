<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Mail\CancellationRequestDecisionMail;
use App\Models\Booking;
use App\Models\CancellationRequest;
use App\Models\PaymentEvent;
use App\Notifications\CustomerBookingNotification;
use App\Services\ActivityLogger;
use App\Services\RefundService;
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
        $refundApplicable = $payment?->isRefundable() ?? false;
        $paidAmount = $refundApplicable ? $payment->refundableAmount() : 0.0;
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

            if ($cancelRequest->request_type !== CancellationRequest::TYPE_COMPLETED_REFUND) {
                $booking->forceFill(['status' => 'cancelled'])->save();
            }

            if ($payment && $payment->status !== 'cancelled') {
                $payment->forceFill([
                    'status' => $refundApplicable ? 'refund_pending' : 'cancelled',
                ])->save();
            }

            $eventType = $cancelRequest->request_type === CancellationRequest::TYPE_COMPLETED_REFUND
                ? 'refund_request_approved'
                : 'cancel_approved';
            PaymentEvent::record($eventType, $payment, $booking, 'admin', [
                'request_id' => $cancelRequest->id,
                'refund_status' => $cancelRequest->refund_status,
                'refund_amount' => $cancelRequest->refund_amount,
            ], null, $request);

            ActivityLogger::record(
                $eventType,
                $request->user(),
                $cancelRequest->request_type === CancellationRequest::TYPE_COMPLETED_REFUND
                    ? "Approved refund request for completed booking {$booking->reference}."
                    : "Approved cancellation request for booking {$booking->reference}.",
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
        $isRefundRequest = $cancelRequest->request_type === CancellationRequest::TYPE_COMPLETED_REFUND;
        $cancelRequest->user?->notify(new CustomerBookingNotification(
            title: $isRefundRequest ? 'Refund request approved' : 'Cancellation approved',
            message: $cancelRequest->refund_status === 'refund_pending'
                ? ($isRefundRequest
                    ? "Your refund request for {$booking->reference} was approved. A refund is pending."
                    : "Your cancellation for {$booking->reference} was approved. A refund is pending.")
                : ($isRefundRequest
                    ? "Your refund request for {$booking->reference} was approved."
                    : "Your cancellation for {$booking->reference} was approved."),
            type: $isRefundRequest ? 'refund_request_approved' : 'cancellation_approved',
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

            $eventType = $cancelRequest->request_type === CancellationRequest::TYPE_COMPLETED_REFUND
                ? 'refund_request_rejected'
                : 'cancel_rejected';
            PaymentEvent::record($eventType, $booking->payment, $booking, 'admin', [
                'request_id' => $cancelRequest->id,
            ], null, $request);

            ActivityLogger::record(
                $eventType,
                $request->user(),
                $cancelRequest->request_type === CancellationRequest::TYPE_COMPLETED_REFUND
                    ? "Rejected refund request for completed booking {$booking->reference}."
                    : "Rejected cancellation request for booking {$booking->reference}.",
                CancellationRequest::class,
                $cancelRequest->id,
                ['booking_reference' => $booking->reference],
                $request,
            );
        });

        $cancelRequest = $cancelRequest->fresh(['booking.payment', 'user', 'reviewer', 'refundActor', 'proof']);
        $this->notifyGuest($cancelRequest);
        $isRefundRequest = $cancelRequest->request_type === CancellationRequest::TYPE_COMPLETED_REFUND;
        $cancelRequest->user?->notify(new CustomerBookingNotification(
            title: $isRefundRequest ? 'Refund request update' : 'Cancellation update',
            message: $isRefundRequest
                ? "Your refund request for {$booking->reference} was rejected."
                : "Your cancellation request for {$booking->reference} was rejected.",
            type: $isRefundRequest ? 'refund_request_rejected' : 'cancellation_rejected',
            reference: $booking->reference,
        ));

        return response()->json(['success' => true, 'data' => $this->payload($cancelRequest)]);
    }

    public function markRefunded(Request $request, int $id, RefundService $refunds): JsonResponse
    {
        $validated = $request->validate([
            'refund_amount' => ['required', 'numeric', 'min:0.01'],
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

        if (! $payment) {
            throw ValidationException::withMessages(['payment' => 'No payment found for this booking.']);
        }

        $refunds->refundPayment($payment, $request->user(), [
            'amount' => $validated['refund_amount'],
            'method' => $validated['refund_method'] ?? $cancelRequest->refund_method,
            'notes' => $validated['refund_notes'] ?? $cancelRequest->refund_notes,
            'reason' => $cancelRequest->reason,
        ], $request, $cancelRequest);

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

        if ($cancelRequest->request_type === CancellationRequest::TYPE_COMPLETED_REFUND) {
            if (! $booking->isCompleted()) {
                throw ValidationException::withMessages([
                    'status' => 'This refund request is no longer for a completed stay.',
                ]);
            }

            if ($action === 'approve'
                && (! $booking->payment?->isPaid() || ! $booking->payment->isRefundable())) {
                throw ValidationException::withMessages([
                    'refund_status' => 'This payment is no longer eligible for a refund.',
                ]);
            }

            return;
        }

        if ($booking->status === 'cancelled' || $booking->isCompleted()) {
            $bookingState = $booking->isCompleted() ? 'completed' : $booking->status;

            throw ValidationException::withMessages([
                'status' => "Cannot {$action} this request because the booking is already {$bookingState}.",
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
            'request_type' => $cancelRequest->request_type,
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
