<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Payment;
use App\Services\PaymentConfirmationService;
use App\Support\PaymentAccessToken;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PaymentController extends Controller
{
    public function status(Request $request, string $reference): JsonResponse
    {
        $payment = $this->findPaymentByAnyReference($reference);
        $this->authorizeOwner($request, $payment);

        if ($payment->isExpired()) {
            $payment->markExpired();
            $payment->load('booking.rooms');
        }

        return response()->json([
            'success' => true,
            'data' => $this->statusPayload($payment),
        ]);
    }

    public function publicStatus(Request $request, string $reference): JsonResponse
    {
        $payment = $this->findPaymentByAnyReference($reference);
        $token = $request->query('access_token');

        abort_unless(PaymentAccessToken::validForPayment($payment, is_string($token) ? $token : null), 403, 'Invalid or expired payment link.');

        if ($payment->isExpired()) {
            $payment->markExpired();
        }

        $payment->loadMissing(['booking.rooms', 'booking.addOns']);

        return response()->json([
            'success' => true,
            'data' => $this->publicPayload($payment),
        ]);
    }

    public function confirm(
        Request $request,
        string $reference,
        PaymentConfirmationService $confirmation,
    ): JsonResponse {
        $payment = $this->findPaymentByAnyReference($reference);
        $this->authorizeOwner($request, $payment);

        $result = $confirmation->confirm(
            $payment,
            'spa',
            $payment->idempotency_key,
            $request,
        );

        return response()->json([
            'success' => true,
            'data' => [
                ...$this->statusPayload($result['payment']),
                'conflict' => $result['conflict'],
                'expired' => $result['expired'],
                'already_paid' => $result['already_paid'],
                'message' => $result['message'],
            ],
        ]);
    }

    private function findPayment(string $reference): Payment
    {
        return Payment::query()
            ->where('reference', $reference)
            ->with('booking.rooms')
            ->firstOrFail();
    }

    private function findPaymentByAnyReference(string $reference): Payment
    {
        return Payment::query()
            ->where('reference', $reference)
            ->orWhereHas('booking', fn ($query) => $query->where('reference', $reference))
            ->with('booking.rooms')
            ->firstOrFail();
    }

    private function authorizeOwner(Request $request, Payment $payment): void
    {
        $user = $request->user();
        $booking = $payment->booking;

        if ($user?->role === 'admin') {
            return;
        }

        abort_unless($booking?->user_id === $user?->id, 403, 'You cannot view this payment.');
    }

    /**
     * @return array<string, mixed>
     */
    private function statusPayload(Payment $payment): array
    {
        return [
            'reference' => $payment->reference,
            'booking_reference' => $payment->booking?->reference,
            'status' => $payment->status,
            'booking_status' => $payment->booking?->status,
            'amount' => (string) $payment->amount,
            'refunded_amount' => (string) ($payment->refunded_amount ?? 0),
            'refundable_amount' => (string) $payment->refundableAmount(),
            'currency' => $payment->currency,
            'method' => $payment->method,
            'qr_url' => $payment->publicQrUrl(),
            'qr_expires_at' => $payment->qr_expires_at?->toIso8601String(),
            'paid_at' => $payment->paid_at?->toIso8601String(),
            'last_refunded_at' => $payment->last_refunded_at?->toIso8601String(),
            'is_expired' => $payment->isExpired(),
            'is_cancelled' => $payment->status === 'cancelled',
            'email_sent' => $payment->booking?->confirmation_email_sent_at !== null,
        ];
    }

    /**
     * Limited payload for the QR return flow. Requires a valid access token.
     *
     * @return array<string, mixed>
     */
    private function publicPayload(Payment $payment): array
    {
        $booking = $payment->booking;

        return [
            'reference' => $payment->reference,
            'booking_reference' => $booking?->reference,
            'status' => $payment->status,
            'booking_status' => $booking?->status,
            'amount' => (string) $payment->amount,
            'refunded_amount' => (string) ($payment->refunded_amount ?? 0),
            'refundable_amount' => (string) $payment->refundableAmount(),
            'currency' => $payment->currency,
            'method' => $payment->method,
            'qr_url' => $payment->publicQrUrl(),
            'qr_expires_at' => $payment->qr_expires_at?->toIso8601String(),
            'paid_at' => $payment->paid_at?->toIso8601String(),
            'last_refunded_at' => $payment->last_refunded_at?->toIso8601String(),
            'is_expired' => $payment->isExpired(),
            'is_cancelled' => $payment->status === 'cancelled',
            'email_sent' => $booking?->confirmation_email_sent_at !== null,
            'booking' => $booking ? [
                'reference' => $booking->reference,
                'status' => $booking->status,
                'check_in' => $booking->check_in?->toIso8601String(),
                'check_out' => $booking->check_out?->toIso8601String(),
                'paid_days' => (int) ($booking->paid_days ?? $booking->nights ?? 1),
                'nights' => (int) ($booking->paid_days ?? $booking->nights ?? 1),
                'total' => (string) $booking->total,
                'contact' => [
                    'name' => $booking->contact_name,
                    'email' => $booking->contact_email,
                    'phone' => $booking->contact_phone,
                ],
                'rooms' => $booking->rooms->map(fn ($room) => [
                    'name' => $room->service_name,
                    'adults' => $room->adults,
                    'kids' => $room->kids,
                    'additional_heads' => $room->additional_heads,
                    'additional_head_total' => (string) $room->additional_head_total,
                    'line_total' => (string) $room->line_total,
                ])->values(),
                'add_ons' => $booking->addOns->map(fn ($addOn) => [
                    'name' => $addOn->name,
                    'unit_price' => (string) $addOn->unit_price,
                    'quantity' => $addOn->quantity,
                    'line_total' => (string) $addOn->line_total,
                ])->values(),
            ] : null,
        ];
    }
}
