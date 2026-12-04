<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Activity;
use App\Models\Booking;
use App\Models\CancellationRequest;
use App\Models\Payment;
use App\Models\PaymentEvent;
use App\Models\Service;
use App\Rules\PhoneNumberRule;
use App\Services\ActivityLogger;
use App\Services\CancellationProofStore;
use App\Support\StayPolicy;
use App\Support\StayTime;
use App\Services\BookingAvailability;
use App\Services\PricingService;
use App\Mail\CancellationRequestMail;
use App\Notifications\CustomerBookingNotification;
use Illuminate\Support\Facades\Mail;
use App\Support\PhoneNumber;
use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class BookingController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $status = $request->query('status', 'all');

        $query = Booking::query()
            ->where('user_id', $request->user()->id)
            ->with(['rooms.service.images', 'addOns', 'payment', 'latestCancellationRequest'])
            ->latest();

        if ($status !== 'all' && $status !== null && $status !== '') {
            if ($status === 'booked') {
                $query->where('status', 'confirmed')
                    ->where('check_out', '>=', now());
            } elseif ($status === 'completed') {
                $query->where('status', 'confirmed')
                    ->where('check_out', '<', now());
            } elseif ($status === 'cancelled') {
                $query->where('status', 'cancelled');
            } elseif (in_array($status, ['pending_payment', 'expired', 'confirmed'], true)) {
                $query->where('status', $status);
            }
        }

        $bookings = $query->get();

        foreach ($bookings as $booking) {
            if ($booking->payment?->isExpired()) {
                $booking->payment->markExpired();
                $booking->load(['rooms.service.images', 'addOns', 'payment', 'latestCancellationRequest']);
            }
        }

        return response()->json([
            'success' => true,
            'data' => $bookings->map(fn (Booking $booking) => $this->bookingPayload($booking))->values(),
        ]);
    }

    public function show(Request $request, string $reference): JsonResponse
    {
        $booking = Booking::query()
            ->where('reference', $reference)
            ->with(['rooms.service.images', 'addOns', 'payment', 'latestCancellationRequest'])
            ->firstOrFail();

        $this->authorizeOwner($request, $booking);

        if ($booking->payment?->isExpired()) {
            $booking->payment->markExpired();
            $booking->load(['rooms.service.images', 'addOns', 'payment', 'latestCancellationRequest']);
        }

        return response()->json([
            'success' => true,
            'data' => $this->bookingPayload($booking),
        ]);
    }

    public function store(
        Request $request,
        PricingService $pricing,
        BookingAvailability $availability,
    ): JsonResponse {
        $validated = $request->validate([
            'check_in' => [
                'required',
                'string',
                function (string $attribute, mixed $value, Closure $fail) {
                    if (! is_string($value) || preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/', $value) !== 1) {
                        $fail('The '.$attribute.' must be a valid ISO datetime.');
                    }
                },
            ],
            'paid_days' => ['required', 'integer', 'min:1', 'max:'.StayPolicy::maxPaidDays()],
            'nights' => ['nullable', 'integer', 'min:1', 'max:'.StayPolicy::maxPaidDays()],
            'rooms' => ['required', 'array', 'min:1', 'max:10'],
            'rooms.*.service_id' => ['required', 'integer', 'exists:services,id'],
            'rooms.*.adults' => ['required', 'integer', 'min:1', 'max:60'],
            'rooms.*.kids' => ['nullable', 'integer', 'min:0', 'max:60'],
            'contact_name' => ['required', 'string', 'max:120'],
            'contact_email' => ['required', 'email', 'max:254'],
            'contact_phone' => ['required', 'string', 'max:32', new PhoneNumberRule()],
            'payment_method' => [
                'required',
                'string',
                'max:40',
                Rule::in(config('payments.methods', [])),
            ],
            'add_ons' => ['sometimes', 'array', 'max:20'],
            'add_ons.*.activity_id' => ['required', 'integer', 'exists:activities,id'],
            'add_ons.*.quantity' => ['required', 'integer', 'min:1', 'max:50'],
        ]);

        $paidDays = (int) ($validated['paid_days'] ?? $validated['nights'] ?? 1);
        $checkIn = StayTime::parseApi($validated['check_in']);
        $checkOut = StayPolicy::checkOutFor($checkIn, $paidDays);

        if ($checkIn->lessThan(CarbonImmutable::now('UTC'))) {
            throw ValidationException::withMessages([
                'check_in' => 'Check-in cannot be in the past.',
            ]);
        }

        $contactPhone = PhoneNumber::normalize($validated['contact_phone']);

        $roomsInput = collect($validated['rooms'])
            ->map(fn (array $room) => [
                'service_id' => (int) $room['service_id'],
                'adults' => (int) $room['adults'],
                'kids' => (int) ($room['kids'] ?? 0),
            ])
            ->sortBy('service_id')
            ->values()
            ->all();

        $serviceIds = array_column($roomsInput, 'service_id');

        $addOnInput = collect($validated['add_ons'] ?? [])
            ->map(fn (array $addOn) => [
                'activity_id' => (int) $addOn['activity_id'],
                'quantity' => (int) $addOn['quantity'],
            ])
            ->sortBy('activity_id')
            ->values()
            ->all();

        if (count($serviceIds) !== count(array_unique($serviceIds))) {
            throw ValidationException::withMessages([
                'rooms' => 'The same room cannot be added twice to one booking.',
            ]);
        }

        $idempotencyKey = trim((string) $request->header('Idempotency-Key', ''));

        if ($idempotencyKey === '') {
            $idempotencyKey = (string) Str::uuid();
        }

        if (strlen($idempotencyKey) > 64) {
            throw ValidationException::withMessages([
                'idempotency_key' => 'The idempotency key must be 64 characters or fewer.',
            ]);
        }

        $requestHash = hash('sha256', json_encode([
            'check_in' => $checkIn->toIso8601String(),
            'paid_days' => $paidDays,
            'rooms' => $roomsInput,
            'contact_name' => $validated['contact_name'],
            'contact_email' => $validated['contact_email'],
            'contact_phone' => $contactPhone,
            'payment_method' => $validated['payment_method'],
            'add_ons' => $addOnInput,
        ]));

        $existing = Booking::query()
            ->where('idempotency_key', $idempotencyKey)
            ->first();

        if ($existing) {
            return $this->replayBooking($existing, $requestHash);
        }

        try {
            $booking = DB::transaction(function () use (
                $request,
                $validated,
                $checkIn,
                $checkOut,
                $paidDays,
                $contactPhone,
                $roomsInput,
                $addOnInput,
                $serviceIds,
                $idempotencyKey,
                $requestHash,
                $pricing,
                $availability,
            ) {
                // Lock every service in id order so private-room and whole-villa
                // requests serialise against each other before the availability
                // check. Without a shared lock those two paths could race and
                // create overlapping reservations.
                $lockedServices = Service::query()
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->get();

                $services = $lockedServices
                    ->whereIn('id', $serviceIds)
                    ->keyBy('id');

                if ($services->count() !== count($serviceIds)) {
                    throw ValidationException::withMessages([
                        'rooms' => 'One or more selected rooms could not be found.',
                    ]);
                }

                if ($services->contains(fn (Service $service) => $service->status !== 'active')) {
                    throw ValidationException::withMessages([
                        'rooms' => 'One or more selected rooms are not available.',
                    ]);
                }

                $exclusive = $services->firstWhere('kind', 'exclusive');

                if ($exclusive && $services->count() > 1) {
                    throw ValidationException::withMessages([
                        'rooms' => 'The whole villa cannot be combined with private rooms.',
                    ]);
                }

                $exclusiveServiceId = $lockedServices
                    ->firstWhere('kind', 'exclusive')
                    ?->id;

                $availability->assertAvailable(
                    $serviceIds,
                    $checkIn,
                    $paidDays,
                    $exclusiveServiceId !== null ? (int) $exclusiveServiceId : null,
                );

                $guestsByServiceId = collect($roomsInput)
                    ->mapWithKeys(fn (array $room) => [
                        $room['service_id'] => $room['adults'] + $room['kids'],
                    ])
                    ->all();

                $quote = $pricing->quote(
                    $services->values(),
                    $checkIn,
                    $paidDays,
                    $guestsByServiceId,
                );

                if ($quote['paid_days'] < 1) {
                    throw ValidationException::withMessages([
                        'paid_days' => 'The stay must be at least one paid day.',
                    ]);
                }

                $addOnsById = collect();
                $addOnTotal = 0.0;

                if ($addOnInput !== []) {
                    $addOnIds = array_column($addOnInput, 'activity_id');

                    if (count($addOnIds) !== count(array_unique($addOnIds))) {
                        throw ValidationException::withMessages([
                            'add_ons' => 'The same activity cannot be added twice to one booking.',
                        ]);
                    }

                    $addOnsById = Activity::query()
                        ->whereIn('id', $addOnIds)
                        ->where('is_active', true)
                        ->lockForUpdate()
                        ->get()
                        ->keyBy('id');

                    if ($addOnsById->count() !== count($addOnIds)) {
                        throw ValidationException::withMessages([
                            'add_ons' => 'One or more selected activities are no longer available.',
                        ]);
                    }

                    foreach ($addOnInput as $addOn) {
                        /** @var Activity $activity */
                        $activity = $addOnsById->get($addOn['activity_id']);
                        $addOnTotal += (float) $activity->price * $addOn['quantity'];
                    }

                    $addOnTotal = round($addOnTotal, 2);
                }

                $roomInputsById = collect($roomsInput)->keyBy('service_id');
                $adults = (int) collect($roomsInput)->sum('adults');
                $kids = (int) collect($roomsInput)->sum('kids');

                $booking = Booking::create([
                    'user_id' => $request->user()->id,
                    'reference' => $this->makeBookingReference(),
                    'contact_name' => $validated['contact_name'],
                    'contact_email' => $validated['contact_email'],
                    'contact_phone' => $contactPhone,
                    'check_in' => $checkIn,
                    'check_out' => $checkOut,
                    'nights' => $quote['nights'],
                    'paid_days' => $quote['paid_days'],
                    'adults' => $adults,
                    'kids' => $kids,
                    'subtotal' => round($quote['subtotal'] + $addOnTotal, 2),
                    'total' => round($quote['total'] + $addOnTotal, 2),
                    'currency' => 'PHP',
                    'status' => 'pending_payment',
                    'payment_method' => $validated['payment_method'],
                    'expires_at' => Payment::makeQrExpiry(),
                    'idempotency_key' => $idempotencyKey,
                    'request_hash' => $requestHash,
                ]);

                foreach ($quote['rooms'] as $quotedRoom) {
                    /** @var Service $service */
                    $service = $quotedRoom['service'];
                    $room = $roomInputsById->get($service->id);

                    $booking->rooms()->create([
                        'service_id' => $service->id,
                        'service_name' => $service->name,
                        'kind' => $service->kind,
                        'adults' => (int) ($room['adults'] ?? 1),
                        'kids' => (int) ($room['kids'] ?? 0),
                        'additional_heads' => $quotedRoom['additional_heads'],
                        'weekday_price' => $quotedRoom['weekday_price'],
                        'weekend_price' => $quotedRoom['weekend_price'],
                        'additional_head_weekday_price' => $quotedRoom['additional_head_weekday_price'],
                        'additional_head_weekend_price' => $quotedRoom['additional_head_weekend_price'],
                        'additional_head_total' => $quotedRoom['additional_head_total'],
                        'line_total' => $quotedRoom['line_total'],
                    ]);
                }

                foreach ($addOnInput as $addOn) {
                    /** @var Activity $activity */
                    $activity = $addOnsById->get($addOn['activity_id']);

                    $booking->addOns()->create([
                        'activity_id' => $activity->id,
                        'name' => $activity->name,
                        'image_url' => $activity->image_url,
                        'unit_price' => $activity->price,
                        'quantity' => $addOn['quantity'],
                        'line_total' => round((float) $activity->price * $addOn['quantity'], 2),
                    ]);
                }

                $rawToken = Str::random(48);
                $publicUrl = rtrim((string) config('payments.public_url'), '/');

                $payment = $booking->payments()->create([
                    'reference' => $this->makePaymentReference(),
                    'provider' => 'demo',
                    'method' => $validated['payment_method'],
                    'amount' => round($quote['total'] + $addOnTotal, 2),
                    'currency' => 'PHP',
                    'status' => 'pending',
                    'idempotency_key' => $idempotencyKey,
                    'qr_token_hash' => hash('sha256', $rawToken),
                    'qr_url' => $publicUrl.'/pay/'.$rawToken,
                    'qr_expires_at' => Payment::makeQrExpiry(),
                    'metadata' => [
                        'check_in' => $checkIn->toIso8601String(),
                        'check_out' => $checkOut->toIso8601String(),
                        'paid_days' => $quote['paid_days'],
                    ],
                ]);

                PaymentEvent::record(
                    'booking_created',
                    $payment,
                    $booking,
                    'user',
                    [
                        'reference' => $booking->reference,
                        'total' => (string) $booking->total,
                    ],
                    $idempotencyKey,
                    $request,
                );

                PaymentEvent::record(
                    'payment_created',
                    $payment,
                    $booking,
                    'user',
                    [
                        'reference' => $payment->reference,
                        'method' => $payment->method,
                    ],
                    $idempotencyKey,
                    $request,
                );

                PaymentEvent::record(
                    'qr_issued',
                    $payment,
                    $booking,
                    'system',
                    ['expires_at' => $payment->qr_expires_at?->toIso8601String()],
                    $idempotencyKey,
                    $request,
                );

                return $booking;
            });
        } catch (QueryException $exception) {
            // A concurrent retry can win the unique index race. Return the
            // original booking instead of surfacing a database error.
            if ((string) $exception->getCode() !== '23000') {
                throw $exception;
            }

            $existing = Booking::query()
                ->where('idempotency_key', $idempotencyKey)
                ->first();

            if (! $existing) {
                throw $exception;
            }

            return $this->replayBooking($existing, $requestHash);
        }

        $booking = $booking->fresh(['rooms', 'addOns', 'payment']);

        ActivityLogger::record(
            'booking_created',
            $request->user(),
            "Created booking {$booking->reference}.",
            Booking::class,
            $booking->id,
            [
                'reference' => $booking->reference,
                'total' => (string) $booking->total,
                'rooms' => $booking->rooms->count(),
            ],
            $request,
        );

        $booking->user?->notify(new CustomerBookingNotification(
            title: 'Booking created',
            message: "Your reservation {$booking->reference} is awaiting payment.",
            type: 'booking_created',
            reference: $booking->reference,
        ));

        return response()->json([
            'success' => true,
            'message' => 'Booking created. Scan the QR code to confirm the demo payment.',
            'data' => $this->bookingPayload($booking),
        ], 201);
    }

public function cancel(Request $request, string $reference): JsonResponse
    {
        $booking = Booking::query()
            ->where('reference', $reference)
            ->with(['rooms.service.images', 'addOns', 'payment', 'latestCancellationRequest'])
            ->firstOrFail();

        $this->authorizeOwner($request, $booking);

        if ($booking->isCompleted()) {
            return response()->json([
                'success' => false,
                'message' => 'Completed stays cannot be cancelled directly. Please contact an administrator for refund assistance.',
            ], 422);
        }

        if (! in_array($booking->status, ['pending_payment', 'confirmed'], true)) {
            return response()->json([
                'success' => false,
                'message' => 'This booking can no longer be cancelled.',
            ], 422);
        }

        if ($booking->status === 'confirmed'
            && $booking->check_in !== null
            && $booking->check_in->lt(now()->addDays(7))) {
            return response()->json([
                'success' => false,
                'message' => 'Cancellations are only accepted at least 7 days before check-in. For emergencies, please contact the admin to request a refund.',
            ], 422);
        }

        $booking->forceFill([
            'status' => 'cancelled',
        ])->save();

        if ($booking->payment && in_array($booking->payment->status, ['pending', 'expired'], true)) {
            $booking->payment->forceFill(['status' => 'cancelled'])->save();
        }

        PaymentEvent::record(
            'booking_cancelled',
            $booking->payment,
            $booking,
            'user',
            [
                'reference' => $booking->reference,
                'previous_status' => $booking->getOriginal('status'),
            ],
            null,
            $request,
        );

        ActivityLogger::record(
            'booking_cancelled',
            $request->user(),
            "Cancelled booking {$booking->reference}.",
            Booking::class,
            $booking->id,
            ['reference' => $booking->reference],
            $request,
        );

        $booking->user?->notify(new CustomerBookingNotification(
            title: 'Booking cancelled',
            message: "Reservation {$booking->reference} has been cancelled.",
            type: 'booking_cancelled',
            reference: $booking->reference,
        ));

        return response()->json([
            'success' => true,
            'message' => 'Booking cancelled.',
            'data' => $this->bookingPayload($booking->fresh(['rooms', 'addOns', 'payment'])),
        ]);
    }

    public function requestCancellation(
        Request $request,
        string $reference,
        CancellationProofStore $proofStore,
    ): JsonResponse {
        $booking = Booking::query()
            ->where('reference', $reference)
            ->with(['rooms.service.images', 'addOns', 'payment', 'latestCancellationRequest'])
            ->firstOrFail();

        $this->authorizeOwner($request, $booking);

        if ($booking->isCompleted()) {
            if (! $booking->payment?->isPaid() || ! $booking->payment->isRefundable()) {
                return response()->json([
                    'success' => false,
                    'message' => 'Only completed bookings with a paid, refundable payment can request a refund.',
                ], 422);
            }

            $requestType = CancellationRequest::TYPE_COMPLETED_REFUND;
        } else {
            if ($booking->status !== 'confirmed') {
                return response()->json([
                    'success' => false,
                    'message' => 'Only confirmed bookings can request an emergency cancellation.',
                ], 422);
            }

            if ($booking->check_in === null || $booking->check_in->gte(now()->addDays(7))) {
                return response()->json([
                    'success' => false,
                    'message' => 'You can still cancel this booking directly. Use the cancel button instead.',
                ], 422);
            }

            $requestType = CancellationRequest::TYPE_EMERGENCY_CANCELLATION;
        }

        if ($booking->latestCancellationRequest
            && $booking->latestCancellationRequest->status === 'pending') {
            return response()->json([
                'success' => false,
                'message' => 'A cancellation request for this booking is already pending review.',
            ], 409);
        }

        $validated = $request->validate([
            'reason' => ['required', 'string', 'max:2000'],
            'proof' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp,pdf', 'max:5120'],
        ]);

        $proofPath = null;
        $proofOriginalName = null;
        $proof = null;

        $cancelRequest = DB::transaction(function () use (
            $request,
            $booking,
            $validated,
            $requestType,
            $proofStore,
            &$proofPath,
            &$proofOriginalName,
            &$proof,
        ) {
            if ($request->hasFile('proof')) {
                $proofOriginalName = $request->file('proof')->getClientOriginalName();
            }

            $cancelRequest = $booking->cancellationRequests()->create([
                'user_id' => $request->user()?->id,
                'request_type' => $requestType,
                'reason' => $validated['reason'],
                'status' => 'pending',
            ]);

            if ($request->hasFile('proof')) {
                $proof = $proofStore->store(
                    $request->file('proof'),
                    $cancelRequest,
                    $booking->reference,
                );
                $proofPath = $proof->path;

                $cancelRequest->forceFill(['proof_path' => $proofPath])->save();
            }

            return $cancelRequest;
        });

        $recipient = config('services.cancel_request.recipient');

        if (! is_string($recipient) || trim($recipient) === '') {
            return response()->json([
                'success' => false,
                'message' => 'The cancellation request service is temporarily unavailable. Please try again later.',
            ], 503);
        }

        $mail = new CancellationRequestMail(
            booking: $booking,
            reason: $validated['reason'],
            requestType: $requestType,
            proofPath: $proofPath,
            proofOriginalName: $proofOriginalName,
            proof: $proof,
        );

        try {
            Mail::to($recipient)->send($mail);
        } finally {
            $mail->cleanupProofFile();
        }

        PaymentEvent::record(
            'cancel_requested',
            $booking->payment,
            $booking,
            'user',
            [
                'request_id' => $cancelRequest->id,
                'reason' => $validated['reason'],
                'has_proof' => $proofPath !== null,
            ],
            null,
            $request,
        );

        ActivityLogger::record(
            'booking_cancel_requested',
            $request->user(),
            "Requested emergency cancellation for booking {$booking->reference}.",
            Booking::class,
            $booking->id,
            ['reference' => $booking->reference, 'request_id' => $cancelRequest->id],
            $request,
        );

        $booking->user?->notify(new CustomerBookingNotification(
            title: $requestType === CancellationRequest::TYPE_COMPLETED_REFUND
                ? 'Refund request submitted'
                : 'Cancellation request submitted',
            message: $requestType === CancellationRequest::TYPE_COMPLETED_REFUND
                ? "We received your refund request for {$booking->reference}."
                : "We received your cancellation request for {$booking->reference}.",
            type: $requestType === CancellationRequest::TYPE_COMPLETED_REFUND
                ? 'refund_requested'
                : 'cancellation_requested',
            reference: $booking->reference,
        ));

        return response()->json([
            'success' => true,
            'message' => $requestType === CancellationRequest::TYPE_COMPLETED_REFUND
                ? 'Your refund request has been sent to customer service for review.'
                : 'Your cancellation request has been sent to customer service. We will review it and contact you by email.',
            'data' => [
                'id' => $cancelRequest->id,
                'status' => $cancelRequest->status,
                'request_type' => $cancelRequest->request_type,
                'requested_at' => $cancelRequest->created_at?->toIso8601String(),
            ],
        ]);
    }

    private function replayBooking(Booking $booking, string $requestHash): JsonResponse
    {
            if ($booking->request_hash !== null && ! hash_equals($booking->request_hash, $requestHash)) {
            return response()->json([
                'success' => false,
                'message' => 'This idempotency key was already used with different booking details.',
            ], 409);
        }

        return response()->json([
            'success' => true,
            'message' => 'This booking was already created.',
            'data' => $this->bookingPayload($booking->fresh(['rooms', 'addOns', 'payment'])),
        ]);
    }

    private function authorizeOwner(Request $request, Booking $booking): void
    {
        $user = $request->user();

        if ($user?->role === 'admin') {
            return;
        }

        abort_unless($booking->user_id === $user?->id, 403, 'You cannot view this booking.');
    }

    private function makeBookingReference(): string
    {
        do {
            $reference = 'VC-'.strtoupper(Str::random(8));
        } while (Booking::query()->where('reference', $reference)->exists());

        return $reference;
    }

    private function makePaymentReference(): string
    {
        do {
            $reference = Payment::makeReference();
        } while (Payment::query()->where('reference', $reference)->exists());

        return $reference;
    }

    /**
     * @return array<string, mixed>
     */
    private function bookingPayload(Booking $booking): array
    {
        if ($booking->isCompleted() && $booking->completed_at === null) {
            $booking->forceFill(['completed_at' => now()])->save();
            $booking->completed_at = $booking->completed_at ?? now();
        }

        $payment = $booking->payment;

        $lifecycle = match (true) {
            $booking->status === 'pending_payment' => 'pending',
            $booking->status === 'expired' => 'expired',
            $booking->status === 'cancelled' => 'cancelled',
            $booking->status === 'confirmed' && $booking->check_out->isPast() => 'completed',
            default => 'booked',
        };

        $paidDays = (int) ($booking->paid_days ?? $booking->nights ?? 1);

        return [
            'reference' => $booking->reference,
            'status' => $booking->status,
            'lifecycle' => $lifecycle,
            'completed_at' => $booking->completed_at?->toIso8601String(),
            'check_in' => $booking->check_in?->toIso8601String(),
            'check_out' => $booking->check_out?->toIso8601String(),
            'paid_days' => $paidDays,
            'nights' => $paidDays,
            'adults' => $booking->adults,
            'kids' => $booking->kids,
            'subtotal' => (string) $booking->subtotal,
            'total' => (string) $booking->total,
            'currency' => $booking->currency,
            'payment_method' => $booking->payment_method,
            'cancellation_request' => $booking->latestCancellationRequest ? [
                'id' => $booking->latestCancellationRequest->id,
                'request_type' => $booking->latestCancellationRequest->request_type,
                'status' => $booking->latestCancellationRequest->status,
                'reason' => $booking->latestCancellationRequest->reason,
                'requested_at' => $booking->latestCancellationRequest->created_at?->toIso8601String(),
                'decision_notes' => $booking->latestCancellationRequest->decision_notes,
                'reviewed_at' => $booking->latestCancellationRequest->reviewed_at?->toIso8601String(),
                'refund_status' => $booking->latestCancellationRequest->refund_status,
                'refund_amount' => $booking->latestCancellationRequest->refund_amount !== null
                    ? (string) $booking->latestCancellationRequest->refund_amount
                    : null,
                'refund_method' => $booking->latestCancellationRequest->refund_method,
                'refund_processed_at' => $booking->latestCancellationRequest->refund_processed_at?->toIso8601String(),
            ] : null,
            'confirmed_at' => $booking->confirmed_at?->toIso8601String(),
            'confirmation_email_sent_at' => $booking->confirmation_email_sent_at?->toIso8601String(),
            'contact' => [
                'name' => $booking->contact_name,
                'email' => $booking->contact_email,
                'phone' => $booking->contact_phone,
            ],
            'rooms' => $booking->rooms->map(fn ($room) => [
                'service_id' => $room->service_id,
                'name' => $room->service_name,
                'kind' => $room->kind,
                'adults' => $room->adults,
                'kids' => $room->kids,
                'additional_heads' => $room->additional_heads,
                'weekday_price' => (string) $room->weekday_price,
                'weekend_price' => (string) $room->weekend_price,
                'additional_head_weekday_price' => (string) $room->additional_head_weekday_price,
                'additional_head_weekend_price' => (string) $room->additional_head_weekend_price,
                'additional_head_total' => (string) $room->additional_head_total,
                'line_total' => (string) $room->line_total,
                'description' => $room->service?->description,
                'image_url' => $room->service?->images?->first()?->image_url,
            ])->values(),
            'add_ons' => $booking->addOns->map(fn ($addOn) => [
                'id' => $addOn->id,
                'activity_id' => $addOn->activity_id,
                'name' => $addOn->name,
                'image_url' => $addOn->image_url,
                'unit_price' => (string) $addOn->unit_price,
                'quantity' => $addOn->quantity,
                'line_total' => (string) $addOn->line_total,
            ])->values(),
            'payment' => $payment ? [
                'reference' => $payment->reference,
                'provider' => $payment->provider,
                'method' => $payment->method,
                'amount' => (string) $payment->amount,
                'refunded_amount' => (string) ($payment->refunded_amount ?? 0),
                'refundable_amount' => (string) $payment->refundableAmount(),
                'currency' => $payment->currency,
                'status' => $payment->status,
                'qr_url' => $payment->publicQrUrl(),
                'qr_expires_at' => $payment->qr_expires_at?->toIso8601String(),
                'paid_at' => $payment->paid_at?->toIso8601String(),
                'last_refunded_at' => $payment->last_refunded_at?->toIso8601String(),
                'is_expired' => $payment->isExpired(),
            ] : null,
            'created_at' => $booking->created_at?->toIso8601String(),
        ];
    }
}
