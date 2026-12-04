<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\CancellationRequest;
use App\Models\Payment;
use App\Models\PaymentEvent;
use App\Models\Refund;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class RefundService
{
    /**
     * @return array{refund: Refund, payment: Payment, booking: Booking}
     */
    public function refundPayment(Payment $payment, User $actor, array $data, ?Request $request = null, ?CancellationRequest $cancelRequest = null): array
    {
        $amount = round((float) ($data['amount'] ?? 0), 2);
        $method = isset($data['method']) ? trim((string) $data['method']) : null;
        $reason = isset($data['reason']) ? trim((string) $data['reason']) : null;
        $notes = isset($data['notes']) ? trim((string) $data['notes']) : null;

        return DB::transaction(function () use ($payment, $actor, $amount, $method, $reason, $notes, $request, $cancelRequest, $data) {
            /** @var Payment $lockedPayment */
            $lockedPayment = Payment::query()->with('booking')->lockForUpdate()->findOrFail($payment->id);
            $booking = $lockedPayment->booking;

            if (! $booking) {
                throw ValidationException::withMessages(['payment' => 'Payment booking not found.']);
            }

            if (! in_array($lockedPayment->status, ['paid', 'refund_pending'], true)) {
                throw ValidationException::withMessages(['status' => 'Only paid or refund-pending payments can be refunded.']);
            }

            $remaining = $lockedPayment->refundableAmount();
            if ($amount <= 0) {
                throw ValidationException::withMessages(['amount' => 'Refund amount must be greater than zero.']);
            }
            if ($amount > $remaining) {
                throw ValidationException::withMessages(['amount' => 'Refund amount cannot exceed the remaining refundable amount.']);
            }

            $refund = Refund::create([
                'reference' => Refund::makeReference(),
                'payment_id' => $lockedPayment->id,
                'booking_id' => $booking->id,
                'cancellation_request_id' => $cancelRequest?->id,
                'amount' => $amount,
                'currency' => $lockedPayment->currency ?? 'PHP',
                'status' => 'completed',
                'method' => $method ?: $lockedPayment->method,
                'reason' => $reason,
                'notes' => $notes,
                'metadata' => $data['metadata'] ?? null,
                'processed_at' => now(),
                'created_by' => $actor->id,
                'processed_by' => $actor->id,
            ]);

            $refundedAmount = round($lockedPayment->refundedAmount() + $amount, 2);
            $fullyRefunded = $refundedAmount + 0.0001 >= (float) $lockedPayment->amount;
            $paymentStatus = $fullyRefunded ? 'refunded' : 'refund_pending';

            $lockedPayment->forceFill([
                'refunded_amount' => $fullyRefunded ? (float) $lockedPayment->amount : $refundedAmount,
                'last_refunded_at' => now(),
                'status' => $paymentStatus,
            ])->save();

            if ($fullyRefunded
                && $cancelRequest?->request_type !== CancellationRequest::TYPE_COMPLETED_REFUND) {
                $booking->forceFill(['status' => 'cancelled'])->save();
            }

            if ($cancelRequest) {
                $cancelRequest->forceFill([
                    'refund_status' => $fullyRefunded ? 'refunded' : 'refund_pending',
                    'refund_amount' => $lockedPayment->refunded_amount,
                    'refund_method' => $refund->method,
                    'refund_notes' => $notes ?: $cancelRequest->refund_notes,
                    'refund_processed_at' => now(),
                    'refund_actor_id' => $actor->id,
                ])->save();
            }

            PaymentEvent::record('refund_completed', $lockedPayment, $booking, 'admin', [
                'refund_id' => $refund->id,
                'refund_reference' => $refund->reference,
                'amount' => (string) $refund->amount,
                'total_refunded' => (string) $lockedPayment->refunded_amount,
                'fully_refunded' => $fullyRefunded,
                'cancellation_request_id' => $cancelRequest?->id,
            ], $data['idempotency_key'] ?? null, $request);

            ActivityLogger::record(
                'payment_refunded',
                $actor,
                "Refunded {$refund->amount} {$lockedPayment->currency} for booking {$booking->reference}.",
                Refund::class,
                $refund->id,
                [
                    'booking_reference' => $booking->reference,
                    'payment_reference' => $lockedPayment->reference,
                    'refund_reference' => $refund->reference,
                    'amount' => (string) $refund->amount,
                    'fully_refunded' => $fullyRefunded,
                ],
                $request,
            );

            return [
                'refund' => $refund->fresh(['payment', 'booking', 'creator', 'processor']),
                'payment' => $lockedPayment->fresh('booking'),
                'booking' => $booking->fresh('payment'),
            ];
        }, 3);
    }
}
