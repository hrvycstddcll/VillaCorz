<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Payment;
use App\Services\RefundService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class AdminRefundController extends Controller
{
    public function store(Request $request, string $reference, RefundService $refunds): JsonResponse
    {
        $validated = $request->validate([
            'amount' => ['required', 'numeric', 'min:0.01'],
            'method' => ['nullable', 'string', 'max:40'],
            'reason' => ['nullable', 'string', 'max:2000'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $payment = Payment::query()
            ->where('reference', $reference)
            ->orWhereHas('booking', fn ($query) => $query->where('reference', $reference))
            ->with('booking')
            ->firstOrFail();

        $result = $refunds->refundPayment($payment, $request->user(), $validated, $request);

        return response()->json([
            'success' => true,
            'data' => [
                'refund' => $this->refundPayload($result['refund']),
                'payment' => $this->paymentPayload($result['payment']),
            ],
        ]);
    }

    public function index(string $reference): JsonResponse
    {
        $payment = Payment::query()
            ->where('reference', $reference)
            ->orWhereHas('booking', fn ($query) => $query->where('reference', $reference))
            ->with(['refunds.creator', 'refunds.processor', 'booking'])
            ->firstOrFail();

        return response()->json([
            'success' => true,
            'data' => [
                'payment' => $this->paymentPayload($payment),
                'refunds' => $payment->refunds->map(fn ($refund) => $this->refundPayload($refund))->values(),
            ],
        ]);
    }

    private function refundPayload($refund): array
    {
        return [
            'id' => $refund->id,
            'reference' => $refund->reference,
            'amount' => (string) $refund->amount,
            'currency' => $refund->currency,
            'status' => $refund->status,
            'method' => $refund->method,
            'reason' => $refund->reason,
            'notes' => $refund->notes,
            'processed_at' => $refund->processed_at?->toIso8601String(),
            'created_by' => $refund->creator ? trim($refund->creator->firstname.' '.$refund->creator->lastname) : null,
            'processed_by' => $refund->processor ? trim($refund->processor->firstname.' '.$refund->processor->lastname) : null,
        ];
    }

    private function paymentPayload(Payment $payment): array
    {
        $payment->loadMissing('booking');

        return [
            'reference' => $payment->reference,
            'booking_reference' => $payment->booking?->reference,
            'status' => $payment->status,
            'amount' => (string) $payment->amount,
            'refunded_amount' => (string) $payment->refunded_amount,
            'refundable_amount' => (string) $payment->refundableAmount(),
            'last_refunded_at' => $payment->last_refunded_at?->toIso8601String(),
            'booking_status' => $payment->booking?->status,
        ];
    }
}
