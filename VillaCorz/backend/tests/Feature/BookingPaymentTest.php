<?php

namespace Tests\Feature;

use App\Mail\ReservationConfirmed;
use App\Models\Activity;
use App\Models\Booking;
use App\Models\Payment;
use App\Models\PaymentEvent;
use App\Models\Service;
use App\Models\User;
use App\Services\PricingService;
use App\Support\StayPolicy;
use App\Support\StayTime;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\URL;
use Tests\TestCase;

class BookingPaymentTest extends TestCase
{
    use RefreshDatabase;

    public function test_weekend_paid_days_use_the_weekend_price(): void
    {
        $service = $this->makeRoomService([
            'price' => 1000,
            'weekend_price' => 1500,
        ]);

        $quote = app(PricingService::class)->quote(
            collect([$service]),
            StayTime::parseLocal('2026-11-13', '10:00'), // Friday
            3,
        );

        // Friday, Saturday and Sunday all bill at the weekend rate.
        $this->assertSame(3, $quote['paid_days']);
        $this->assertSame(3, $quote['nights']);
        $this->assertSame(4500.0, $quote['total']);
    }

    public function test_weekday_paid_days_use_the_weekday_price(): void
    {
        $service = $this->makeRoomService([
            'price' => 1000,
            'weekend_price' => 1500,
        ]);

        $quote = app(PricingService::class)->quote(
            collect([$service]),
            StayTime::parseLocal('2026-11-16', '10:00'), // Monday
            2,
        );

        $this->assertSame(2, $quote['paid_days']);
        $this->assertSame(2000.0, $quote['total']);
    }

    public function test_weekend_boundary_only_charges_weekend_paid_days(): void
    {
        $service = $this->makeRoomService([
            'price' => 1000,
            'weekend_price' => 1500,
        ]);

        $quote = app(PricingService::class)->quote(
            collect([$service]),
            StayTime::parseLocal('2026-11-12', '10:00'), // Thursday
            4,
        );

        // Thursday is weekday, then Friday/Saturday/Sunday are weekend.
        $this->assertSame(4, $quote['paid_days']);
        $this->assertSame(5500.0, $quote['total']);
    }

    public function test_one_paid_day_charges_one_full_day(): void
    {
        $service = $this->makeRoomService([
            'price' => 1000,
            'weekend_price' => 1500,
        ]);

        $quote = app(PricingService::class)->quote(
            collect([$service]),
            StayTime::parseLocal('2026-11-16', '10:00'),
            1,
        );

        $this->assertSame(1, $quote['paid_days']);
        $this->assertSame(1000.0, $quote['total']);
    }

    public function test_discounts_are_applied_before_nightly_totals(): void
    {
        $service = $this->makeRoomService([
            'price' => 2000,
            'weekend_price' => 2500,
            'weekday_discount_type' => 'percent',
            'weekday_discount_value' => 10,
            'weekend_discount_type' => 'fixed',
            'weekend_discount_value' => 500,
        ]);

        $quote = app(PricingService::class)->quote(
            collect([$service]),
            StayTime::parseLocal('2026-11-16', '10:00'), // Monday
            2,
        );

        // 2000 less 10% = 1800 per weekday paid day.
        $this->assertSame(3600.0, $quote['total']);
    }

    public function test_additional_heads_are_charged_per_weekday_paid_day(): void
    {
        $service = $this->makeRoomService([
            'price' => 1000,
            'weekend_price' => 1500,
            'pax' => 2,
        ]);

        $quote = app(PricingService::class)->quote(
            collect([$service]),
            StayTime::parseLocal('2026-11-16', '10:00'), // Monday
            2,
            [$service->id => 3],
        );

        $this->assertSame(2, $quote['paid_days']);
        $this->assertSame(1, $quote['rooms'][0]['additional_heads']);
        $this->assertSame(100.0, $quote['rooms'][0]['additional_head_total']);
        $this->assertSame(2100.0, $quote['total']);
    }

    public function test_additional_heads_are_charged_per_weekend_paid_day(): void
    {
        $service = $this->makeRoomService([
            'price' => 1000,
            'weekend_price' => 1500,
            'pax' => 2,
        ]);

        $quote = app(PricingService::class)->quote(
            collect([$service]),
            StayTime::parseLocal('2026-11-13', '10:00'), // Friday
            2,
            [$service->id => 4],
        );

        $this->assertSame(2, $quote['paid_days']);
        $this->assertSame(2, $quote['rooms'][0]['additional_heads']);
        $this->assertSame(400.0, $quote['rooms'][0]['additional_head_total']);
        $this->assertSame(3400.0, $quote['total']);
    }

    public function test_additional_head_rates_follow_mixed_weekday_and_weekend_paid_days(): void
    {
        $service = $this->makeRoomService([
            'price' => 1000,
            'weekend_price' => 1500,
            'pax' => 2,
        ]);

        $quote = app(PricingService::class)->quote(
            collect([$service]),
            StayTime::parseLocal('2026-11-12', '10:00'), // Thursday
            4,
            [$service->id => 3],
        );

        $this->assertSame(4, $quote['paid_days']);
        $this->assertSame(350.0, $quote['rooms'][0]['additional_head_total']);
        $this->assertSame(5850.0, $quote['total']);
    }

    public function test_no_additional_head_fee_at_or_below_pax(): void
    {
        $service = $this->makeRoomService([
            'price' => 1000,
            'weekend_price' => 1500,
            'pax' => 4,
        ]);

        $quote = app(PricingService::class)->quote(
            collect([$service]),
            StayTime::parseLocal('2026-11-16', '10:00'),
            2,
            [$service->id => 4],
        );

        $this->assertSame(0, $quote['rooms'][0]['additional_heads']);
        $this->assertSame(0.0, $quote['rooms'][0]['additional_head_total']);
        $this->assertSame(2000.0, $quote['total']);
    }

    public function test_no_additional_head_fee_when_pax_is_not_set(): void
    {
        $service = $this->makeRoomService([
            'price' => 1000,
            'weekend_price' => 1500,
            'pax' => null,
        ]);

        $quote = app(PricingService::class)->quote(
            collect([$service]),
            StayTime::parseLocal('2026-11-16', '10:00'),
            2,
            [$service->id => 6],
        );

        $this->assertSame(0, $quote['rooms'][0]['additional_heads']);
        $this->assertSame(0.0, $quote['rooms'][0]['additional_head_total']);
        $this->assertSame(2000.0, $quote['total']);
    }

    public function test_discounts_do_not_apply_to_additional_head_fees(): void
    {
        $service = $this->makeRoomService([
            'price' => 1000,
            'weekend_price' => 1500,
            'weekday_discount_type' => 'fixed',
            'weekday_discount_value' => 100,
            'pax' => 2,
        ]);

        $quote = app(PricingService::class)->quote(
            collect([$service]),
            StayTime::parseLocal('2026-11-16', '10:00'),
            2,
            [$service->id => 3],
        );

        // Two weekday paid days: (1000 - 100) + 50 per day.
        $this->assertSame(100.0, $quote['rooms'][0]['additional_head_total']);
        $this->assertSame(1900.0, $quote['total']);
    }

    public function test_booking_above_pax_charges_and_snapshots_additional_heads(): void
    {
        $user = User::factory()->create();
        $service = $this->makeRoomService([
            'price' => 1000,
            'weekend_price' => 1500,
            'pax' => 2,
        ]);

        $checkIn = StayTime::parseLocal(now()->next('Monday')->toDateString(), '10:00');

        $response = $this->actingAs($user)
            ->postJson('/api/bookings', $this->bookingPayload($service, [
                'check_in' => $checkIn->toIso8601String(),
                'paid_days' => 2,
                'rooms' => [
                    [
                        'service_id' => $service->id,
                        'adults' => 3,
                        'kids' => 0,
                    ],
                ],
            ]), [
                'Idempotency-Key' => 'booking-key-additional-heads',
            ]);

        $response
            ->assertCreated()
            ->assertJsonPath('data.total', '2100.00')
            ->assertJsonPath('data.paid_days', 2)
            ->assertJsonPath('data.rooms.0.additional_heads', 1)
            ->assertJsonPath('data.rooms.0.additional_head_total', '100.00');

        $booking = Booking::query()
            ->where('idempotency_key', 'booking-key-additional-heads')
            ->firstOrFail();
        $room = $booking->rooms()->firstOrFail();

        $this->assertSame('2100.00', $booking->total);
        $this->assertSame(1, $room->additional_heads);
        $this->assertSame('50.00', $room->additional_head_weekday_price);
        $this->assertSame('100.00', $room->additional_head_total);
        $this->assertSame('2100.00', $room->line_total);
        $this->assertSame($booking->total, $booking->payment?->amount);
    }

    public function test_pht_date_time_is_stored_as_an_utc_instant(): void
    {
        $user = User::factory()->create();
        $service = $this->makeRoomService();
        $checkInDate = now()
            ->setTimezone(StayTime::TIMEZONE)
            ->addDays(2)
            ->toDateString();
        $checkIn = StayTime::parseLocal($checkInDate, '22:30');
        $checkOut = StayTime::parseLocal(
            Carbon::parse($checkInDate)->addDays(2)->toDateString(),
            '20:30',
        );

        $this->actingAs($user)
            ->postJson('/api/bookings', $this->bookingPayload($service, [
                'check_in' => $checkIn->toIso8601String(),
                'paid_days' => 2,
            ]), ['Idempotency-Key' => 'booking-key-pht-instant'])
            ->assertCreated();

        $this->assertDatabaseHas('bookings', [
            'idempotency_key' => 'booking-key-pht-instant',
            'check_in' => $checkIn->toDateTimeString(),
            'check_out' => $checkOut->toDateTimeString(),
            'paid_days' => 2,
        ]);
    }

    public function test_same_idempotency_key_with_different_paid_days_is_rejected(): void
    {
        $user = User::factory()->create();
        $service = $this->makeRoomService();
        $date = now()->setTimezone(StayTime::TIMEZONE)->addDays(12)->toDateString();

        $this->actingAs($user)->postJson(
            '/api/bookings',
            $this->bookingPayload($service, [
                'check_in' => StayTime::parseLocal($date, '10:00')->toIso8601String(),
                'paid_days' => 1,
            ]),
            ['Idempotency-Key' => 'time-sensitive-key'],
        )->assertCreated();

        $this->actingAs($user)->postJson(
            '/api/bookings',
            $this->bookingPayload($service, [
                'check_in' => StayTime::parseLocal($date, '10:00')->toIso8601String(),
                'paid_days' => 2,
            ]),
            ['Idempotency-Key' => 'time-sensitive-key'],
        )->assertStatus(409);

        $this->assertSame(1, Booking::query()->count());
    }

    public function test_a_guest_can_create_a_booking_with_a_pending_payment(): void
    {
        $user = User::factory()->create();
        $service = $this->makeRoomService(['price' => 2000, 'pax' => 4]);

        $response = $this->actingAs($user)
            ->postJson('/api/bookings', $this->bookingPayload($service), [
                'Idempotency-Key' => 'booking-key-1',
            ]);

        $response
            ->assertCreated()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.status', 'pending_payment')
            ->assertJsonPath('data.contact.email', 'guest@example.com')
            ->assertJsonPath('data.rooms.0.name', $service->name)
            ->assertJsonPath('data.payment.status', 'pending');

        $booking = Booking::query()->where('idempotency_key', 'booking-key-1')->firstOrFail();
        $payment = $booking->payment;

        $this->assertNotNull($payment);
        $this->assertSame('pending', $payment->status);
        $this->assertSame($booking->total, $payment->amount);
        $this->assertSame('+639000000000', $booking->contact_phone);
        $this->assertStringContainsString('/pay/', $payment->qr_url);
        $this->assertNull($booking->confirmed_at);

        $this->assertDatabaseHas('payment_events', [
            'booking_id' => $booking->id,
            'event' => 'booking_created',
        ]);
        $this->assertDatabaseHas('payment_events', [
            'payment_id' => $payment->id,
            'event' => 'payment_created',
        ]);
        $this->assertDatabaseHas('payment_events', [
            'payment_id' => $payment->id,
            'event' => 'qr_issued',
        ]);
    }

    public function test_the_same_idempotency_key_creates_only_one_booking(): void
    {
        $user = User::factory()->create();
        $service = $this->makeRoomService();
        $payload = $this->bookingPayload($service);

        $first = $this->actingAs($user)->postJson('/api/bookings', $payload, [
            'Idempotency-Key' => 'retry-key',
        ]);

        $second = $this->actingAs($user)->postJson('/api/bookings', [
            ...$payload,
            // Same number, different spelling: normalization must keep the
            // idempotency hash identical.
            'contact_phone' => '0900 000 0000',
        ], [
            'Idempotency-Key' => 'retry-key',
        ]);

        $first->assertCreated();
        $second->assertOk();

        $this->assertSame(
            $first->json('data.reference'),
            $second->json('data.reference'),
        );
        $this->assertSame(1, Booking::query()->count());
        $this->assertSame(1, Payment::query()->count());
    }

    public function test_reusing_an_idempotency_key_with_different_details_is_rejected(): void
    {
        $user = User::factory()->create();
        $service = $this->makeRoomService();

        $this->actingAs($user)->postJson(
            '/api/bookings',
            $this->bookingPayload($service),
            ['Idempotency-Key' => 'conflict-key'],
        )->assertCreated();

        $this->actingAs($user)->postJson(
            '/api/bookings',
            $this->bookingPayload($service, ['contact_name' => 'Someone Else']),
            ['Idempotency-Key' => 'conflict-key'],
        )->assertStatus(409);

        $this->assertSame(1, Booking::query()->count());
    }

    public function test_confirming_twice_marks_paid_and_emails_only_once(): void
    {
        Mail::fake();

        $user = User::factory()->create();
        $payment = $this->createBooking($user);
        $token = $this->phoneToken($payment);

        $this->assertSame(
            ['booking_created'],
            $user->notifications()->get()->pluck('data.type')->all(),
        );

        $this->post("/pay/{$token}", [
            'idempotency_key' => $payment->idempotency_key,
        ])->assertRedirect(route('pay.show', ['token' => $token]));

        $this->post("/pay/{$token}", [
            'idempotency_key' => $payment->idempotency_key,
        ])->assertRedirect(route('pay.show', ['token' => $token]));

        $payment->refresh();
        $booking = $payment->booking;

        $this->assertSame('paid', $payment->status);
        $this->assertNotNull($payment->paid_at);
        $this->assertSame('confirmed', $booking->status);
        $this->assertNotNull($booking->confirmed_at);
        $this->assertNotNull($booking->confirmation_email_sent_at);

        $this->assertSame(
            1,
            PaymentEvent::query()->where('event', 'payment_paid')->count(),
        );
        $this->assertSame(
            1,
            PaymentEvent::query()->where('event', 'confirm_duplicate')->count(),
        );
        $this->assertSame(
            1,
            PaymentEvent::query()->where('event', 'email_sent')->count(),
        );

        Mail::assertSent(ReservationConfirmed::class, 1);
        Mail::assertSent(
            ReservationConfirmed::class,
            fn (ReservationConfirmed $mail) => $mail->hasTo('guest@example.com')
                && $mail->booking->reference === $booking->reference,
        );

        $notificationTypes = $user->notifications()->get()->pluck('data.type')->all();
        $this->assertSame(
            1,
            count(array_filter(
                $notificationTypes,
                fn (string $type) => $type === 'payment_confirmed',
            )),
        );
    }

    public function test_an_expired_qr_cannot_be_confirmed(): void
    {
        Mail::fake();

        $user = User::factory()->create();
        $payment = $this->createBooking($user);

        $payment->forceFill(['qr_expires_at' => now()->subMinute()])->save();
        $token = $this->phoneToken($payment);

        $this->post("/pay/{$token}", [
            'idempotency_key' => $payment->idempotency_key,
        ])->assertRedirect(route('pay.show', ['token' => $token]));

        $payment->refresh();

        $this->assertSame('expired', $payment->status);
        $this->assertSame('expired', $payment->booking->status);
        $this->assertNull($payment->paid_at);
        Mail::assertNothingSent();
    }

    public function test_qr_url_tracks_the_configured_public_origin(): void
    {
        $user = User::factory()->create();
        $payment = $this->createBooking($user);
        $path = parse_url($payment->qr_url, PHP_URL_PATH);

        // Simulate switching from localhost to a LAN address before the demo.
        config(['payments.public_url' => 'http://192.168.18.25:8000']);

        $this->actingAs($user)
            ->getJson("/api/bookings/{$payment->booking->reference}")
            ->assertOk()
            ->assertJsonPath(
                'data.payment.qr_url',
                'http://192.168.18.25:8000'.$path,
            );
    }

    public function test_the_phone_payment_form_uses_https_when_https_is_forced(): void
    {
        $user = User::factory()->create();
        $payment = $this->createBooking($user);

        $token = 'demo-https-token-'.uniqid();
        $payment->forceFill(['qr_token_hash' => hash('sha256', $token)])->save();

        URL::forceScheme('https');

        try {
            $this->get("/pay/{$token}")
                ->assertOk()
                ->assertSee('action="/pay/', false)
                ->assertDontSee('action="http://', false);
        } finally {
            URL::forceScheme(null);
        }
    }

    public function test_the_phone_payment_page_can_confirm_the_payment(): void
    {
        Mail::fake();

        $user = User::factory()->create();
        $payment = $this->createBooking($user);

        $token = 'demo-phone-token-'.uniqid();
        $payment->forceFill(['qr_token_hash' => hash('sha256', $token)])->save();

        $this->get("/pay/{$token}")
            ->assertOk()
            ->assertSee($payment->booking->reference)
            ->assertSee('Close tab')
            ->assertSee('class="confirm-bar"', false)
            ->assertSee('Confirm demo payment');

        $this->post("/pay/{$token}", [
            'idempotency_key' => $payment->idempotency_key,
        ])->assertRedirect(route('pay.show', ['token' => $token]));

        $payment->refresh();

        $this->assertSame('paid', $payment->status);
        $this->assertSame('confirmed', $payment->booking->status);
        Mail::assertSent(ReservationConfirmed::class, 1);

        $this->get("/pay/{$token}")
            ->assertOk()
            ->assertSee('Reservation confirmed')
            ->assertSee('Close tab')
            ->assertDontSee('class="confirm-bar"', false)
            ->assertDontSee('Confirm demo payment');
    }

    public function test_the_status_endpoint_reports_the_confirmed_payment(): void
    {
        Mail::fake();

        $user = User::factory()->create();
        $payment = $this->createBooking($user);

        $this->actingAs($user)
            ->getJson("/api/payments/{$payment->reference}/status")
            ->assertOk()
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.email_sent', false);

        $this->confirmOnPhone($payment);

        $this->actingAs($user)
            ->getJson("/api/payments/{$payment->reference}/status")
            ->assertOk()
            ->assertJsonPath('data.status', 'paid')
            ->assertJsonPath('data.booking_status', 'confirmed')
            ->assertJsonPath('data.email_sent', true);
    }

    public function test_the_spa_can_confirm_a_payment(): void
    {
        Mail::fake();

        $user = User::factory()->create();
        $payment = $this->createBooking($user);

        $this->actingAs($user)
            ->postJson("/api/payments/{$payment->reference}/confirm")
            ->assertOk()
            ->assertJsonPath('data.status', 'paid')
            ->assertJsonPath('data.booking_status', 'confirmed')
            ->assertJsonPath('data.conflict', false)
            ->assertJsonPath('data.already_paid', false)
            ->assertJsonPath('data.email_sent', true);

        $payment->refresh();

        $this->assertSame('paid', $payment->status);
        $this->assertSame('confirmed', $payment->booking->status);
        Mail::assertSent(ReservationConfirmed::class, 1);
    }

    public function test_spa_payment_confirmation_is_idempotent(): void
    {
        Mail::fake();

        $user = User::factory()->create();
        $payment = $this->createBooking($user);

        $this->actingAs($user)
            ->postJson("/api/payments/{$payment->reference}/confirm")
            ->assertOk()
            ->assertJsonPath('data.already_paid', false);

        $this->actingAs($user)
            ->postJson("/api/payments/{$payment->reference}/confirm")
            ->assertOk()
            ->assertJsonPath('data.status', 'paid')
            ->assertJsonPath('data.already_paid', true);

        $this->assertSame(
            1,
            PaymentEvent::query()->where('event', 'payment_paid')->count(),
        );
        Mail::assertSent(ReservationConfirmed::class, 1);
    }

    public function test_only_the_payment_owner_can_confirm_from_the_spa(): void
    {
        $owner = User::factory()->create();
        $otherUser = User::factory()->create();
        $payment = $this->createBooking($owner);

        $this->actingAs($otherUser)
            ->postJson("/api/payments/{$payment->reference}/confirm")
            ->assertForbidden();

        $this->assertSame('pending', $payment->fresh()->status);
    }

    public function test_an_expired_payment_cannot_be_confirmed_from_the_spa(): void
    {
        Mail::fake();

        $user = User::factory()->create();
        $payment = $this->createBooking($user);
        $payment->forceFill(['qr_expires_at' => now()->subMinute()])->save();

        $this->actingAs($user)
            ->postJson("/api/payments/{$payment->reference}/confirm")
            ->assertOk()
            ->assertJsonPath('data.status', 'expired')
            ->assertJsonPath('data.expired', true)
            ->assertJsonPath('data.email_sent', false);

        $payment->refresh();

        $this->assertNull($payment->paid_at);
        $this->assertSame('expired', $payment->booking->status);
        Mail::assertNothingSent();
    }

    public function test_back_to_back_bookings_are_allowed_without_a_buffer(): void
    {
        Mail::fake();

        $user = User::factory()->create();
        $service = $this->makeRoomService();
        $date = now()->setTimezone(StayTime::TIMEZONE)->addDays(10)->toDateString();
        $nextDate = now()->setTimezone(StayTime::TIMEZONE)->addDays(11)->toDateString();

        $this->actingAs($user)
            ->postJson('/api/bookings', $this->bookingPayload($service, [
                'check_in' => StayTime::parseLocal($date, '10:00')->toIso8601String(),
                'paid_days' => 1,
            ]), ['Idempotency-Key' => 'adjacent-a'])
            ->assertCreated();

        $first = Booking::query()->where('idempotency_key', 'adjacent-a')->firstOrFail();
        $this->confirmOnPhone($first->payment);

        $this->actingAs($user)
            ->postJson('/api/bookings', $this->bookingPayload($service, [
                'check_in' => StayTime::parseLocal($nextDate, '10:00')->toIso8601String(),
                'paid_days' => 1,
            ]), ['Idempotency-Key' => 'adjacent-b'])
            ->assertCreated();

        $second = Booking::query()->where('idempotency_key', 'adjacent-b')->firstOrFail();
        $this->confirmOnPhone($second->payment);

        $this->assertSame('confirmed', $first->fresh()->status);
        $this->assertSame('confirmed', $second->fresh()->status);
    }

    public function test_partially_overlapping_booking_is_rejected_at_creation(): void
    {
        Mail::fake();

        $user = User::factory()->create();
        $service = $this->makeRoomService();
        $date = now()->setTimezone(StayTime::TIMEZONE)->addDays(11)->toDateString();

        $this->actingAs($user)
            ->postJson('/api/bookings', $this->bookingPayload($service, [
                'check_in' => StayTime::parseLocal($date, '10:00')->toIso8601String(),
                'paid_days' => 1,
            ]), ['Idempotency-Key' => 'overlap-a'])
            ->assertCreated();

        $this->confirmOnPhone(
            Booking::query()->where('idempotency_key', 'overlap-a')->firstOrFail()->payment,
        );

        $this->actingAs($user)
            ->postJson('/api/bookings', $this->bookingPayload($service, [
                'check_in' => StayTime::parseLocal($date, '12:00')->toIso8601String(),
                'paid_days' => 1,
            ]), ['Idempotency-Key' => 'overlap-b'])
            ->assertStatus(422)
            ->assertJsonValidationErrors('rooms');

        $this->assertSame(1, Booking::query()->count());
    }

    public function test_partially_overlapping_booking_is_cancelled_on_confirmation(): void
    {
        Mail::fake();

        $firstUser = User::factory()->create();
        $secondUser = User::factory()->create();
        $service = $this->makeRoomService();
        $date = now()->setTimezone(StayTime::TIMEZONE)->addDays(13)->toDateString();

        $this->actingAs($firstUser)
            ->postJson('/api/bookings', $this->bookingPayload($service, [
                'check_in' => StayTime::parseLocal($date, '10:00')->toIso8601String(),
                'paid_days' => 1,
            ]), ['Idempotency-Key' => 'race-overlap-a'])
            ->assertCreated();

        $first = Booking::query()->where('idempotency_key', 'race-overlap-a')->firstOrFail();

        // Simulate a stale race where a second hold was issued before the new
        // active-pending hold rule took effect. The confirmation must still
        // detect and cancel it.
        $second = $this->seedConflictingPendingBooking(
            $secondUser,
            $service,
            StayTime::parseLocal($date, '12:00')->toIso8601String(),
            1,
        );

        $this->confirmOnPhone($first->payment);

        $this->assertSame('cancelled', $first->fresh()->status);
        $this->assertSame('cancelled', $first->payment->fresh()->status);
        $this->assertSame('pending_payment', $second->fresh()->status);

        // Once the stale overlapping hold is released, the remaining guest can
        // pay and confirm normally.
        $this->confirmOnPhone($second->payment);
        $this->assertSame('confirmed', $second->fresh()->status);
    }

    public function test_an_active_pending_whole_villa_booking_rejects_a_room_booking(): void
    {
        $user = User::factory()->create();
        $villa = $this->makeVillaService();
        $room = $this->makeRoomService();
        $date = now()->setTimezone(StayTime::TIMEZONE)->addDays(20)->toDateString();
        $checkIn = StayTime::parseLocal($date, '10:00')->toIso8601String();

        $this->actingAs($user)
            ->postJson('/api/bookings', $this->bookingPayload($villa, [
                'check_in' => $checkIn,
                'paid_days' => 1,
            ]), ['Idempotency-Key' => 'pending-villa-a'])
            ->assertCreated();

        $this->actingAs($user)
            ->postJson('/api/bookings', $this->bookingPayload($room, [
                'check_in' => $checkIn,
                'paid_days' => 1,
            ]), ['Idempotency-Key' => 'pending-villa-b'])
            ->assertStatus(422)
            ->assertJsonValidationErrors('rooms');

        $this->assertSame(1, Booking::query()->count());
    }

    public function test_an_expired_pending_whole_villa_booking_does_not_reject_a_room_booking(): void
    {
        $user = User::factory()->create();
        $villa = $this->makeVillaService();
        $room = $this->makeRoomService();
        $date = now()->setTimezone(StayTime::TIMEZONE)->addDays(21)->toDateString();
        $checkIn = StayTime::parseLocal($date, '10:00')->toIso8601String();

        $this->actingAs($user)
            ->postJson('/api/bookings', $this->bookingPayload($villa, [
                'check_in' => $checkIn,
                'paid_days' => 1,
            ]), ['Idempotency-Key' => 'expired-villa-a'])
            ->assertCreated();

        Booking::query()
            ->where('idempotency_key', 'expired-villa-a')
            ->firstOrFail()
            ->forceFill(['expires_at' => now()->subHour()])
            ->save();

        $this->actingAs($user)
            ->postJson('/api/bookings', $this->bookingPayload($room, [
                'check_in' => $checkIn,
                'paid_days' => 1,
            ]), ['Idempotency-Key' => 'expired-villa-b'])
            ->assertCreated();

        $this->assertSame(2, Booking::query()->count());
    }

    public function test_an_active_pending_room_booking_rejects_a_whole_villa_booking(): void
    {
        $user = User::factory()->create();
        $villa = $this->makeVillaService();
        $room = $this->makeRoomService();
        $date = now()->setTimezone(StayTime::TIMEZONE)->addDays(22)->toDateString();
        $checkIn = StayTime::parseLocal($date, '10:00')->toIso8601String();

        $this->actingAs($user)
            ->postJson('/api/bookings', $this->bookingPayload($room, [
                'check_in' => $checkIn,
                'paid_days' => 1,
            ]), ['Idempotency-Key' => 'pending-room-a'])
            ->assertCreated();

        $this->actingAs($user)
            ->postJson('/api/bookings', $this->bookingPayload($villa, [
                'check_in' => $checkIn,
                'paid_days' => 1,
            ]), ['Idempotency-Key' => 'pending-room-b'])
            ->assertStatus(422)
            ->assertJsonValidationErrors('rooms');

        $this->assertSame(1, Booking::query()->count());
    }

    public function test_confirming_the_whole_villa_cancels_a_conflicting_room_booking(): void
    {
        Mail::fake();

        $user = User::factory()->create();
        $villa = $this->makeVillaService();
        $room = $this->makeRoomService();
        $date = now()->setTimezone(StayTime::TIMEZONE)->addDays(23)->toDateString();
        $checkIn = StayTime::parseLocal($date, '10:00')->toIso8601String();

        $this->actingAs($user)
            ->postJson('/api/bookings', $this->bookingPayload($room, [
                'check_in' => $checkIn,
                'paid_days' => 1,
            ]), ['Idempotency-Key' => 'villa-priority-room'])
            ->assertCreated();

        $roomBooking = Booking::query()
            ->where('idempotency_key', 'villa-priority-room')
            ->firstOrFail();
        $roomBooking->forceFill(['expires_at' => now()->subHour()])->save();

        $this->actingAs($user)
            ->postJson('/api/bookings', $this->bookingPayload($villa, [
                'check_in' => $checkIn,
                'paid_days' => 1,
            ]), ['Idempotency-Key' => 'villa-priority-villa'])
            ->assertCreated();

        $villaBooking = Booking::query()
            ->where('idempotency_key', 'villa-priority-villa')
            ->firstOrFail();
        $roomBooking->forceFill(['expires_at' => now()->addHour()])->save();

        $this->confirmOnPhone($villaBooking->payment);

        $this->assertSame('confirmed', $villaBooking->fresh()->status);
        $this->assertSame('cancelled', $roomBooking->fresh()->status);
        $this->assertSame('cancelled', $roomBooking->payment->fresh()->status);
        $this->assertDatabaseHas('payment_events', [
            'payment_id' => $roomBooking->payment->id,
            'event' => 'payment_conflict',
        ]);
    }

    public function test_confirming_a_room_cancels_the_room_when_a_whole_villa_holds_the_dates(): void
    {
        Mail::fake();

        $user = User::factory()->create();
        $villa = $this->makeVillaService();
        $room = $this->makeRoomService();
        $date = now()->setTimezone(StayTime::TIMEZONE)->addDays(24)->toDateString();
        $checkIn = StayTime::parseLocal($date, '10:00')->toIso8601String();

        $this->actingAs($user)
            ->postJson('/api/bookings', $this->bookingPayload($room, [
                'check_in' => $checkIn,
                'paid_days' => 1,
            ]), ['Idempotency-Key' => 'villa-priority-room-b'])
            ->assertCreated();

        $roomBooking = Booking::query()
            ->where('idempotency_key', 'villa-priority-room-b')
            ->firstOrFail();
        $roomBooking->forceFill(['expires_at' => now()->subHour()])->save();

        $this->actingAs($user)
            ->postJson('/api/bookings', $this->bookingPayload($villa, [
                'check_in' => $checkIn,
                'paid_days' => 1,
            ]), ['Idempotency-Key' => 'villa-priority-villa-b'])
            ->assertCreated();

        $villaBooking = Booking::query()
            ->where('idempotency_key', 'villa-priority-villa-b')
            ->firstOrFail();
        $roomBooking->forceFill(['expires_at' => now()->addHour()])->save();

        $this->confirmOnPhone($roomBooking->payment);

        $this->assertSame('pending_payment', $villaBooking->fresh()->status);
        $this->assertSame('cancelled', $roomBooking->fresh()->status);
        $this->assertSame('cancelled', $roomBooking->payment->fresh()->status);
    }

    public function test_an_active_pending_payment_holds_the_dates_until_it_expires(): void
    {
        $firstUser = User::factory()->create();
        $secondUser = User::factory()->create();
        $service = $this->makeRoomService();
        $checkIn = now()->addDays(9)->startOfDay();

        $payload = $this->bookingPayload($service, [
            'check_in' => StayTime::parseLocal($checkIn->toDateString(), '10:00')->toIso8601String(),
            'paid_days' => 2,
        ]);

        $this->actingAs($firstUser)
            ->postJson('/api/bookings', $payload, ['Idempotency-Key' => 'hold-a'])
            ->assertCreated();

        $this->actingAs($secondUser)
            ->postJson('/api/bookings', $payload, ['Idempotency-Key' => 'hold-b'])
            ->assertStatus(422)
            ->assertJsonValidationErrors('rooms');

        $this->assertSame(1, Booking::query()->count());

        Booking::query()
            ->where('idempotency_key', 'hold-a')
            ->firstOrFail()
            ->forceFill(['expires_at' => now()->subHour()])
            ->save();

        $this->actingAs($secondUser)
            ->postJson('/api/bookings', $payload, ['Idempotency-Key' => 'hold-b'])
            ->assertCreated();

        $this->assertSame(2, Booking::query()->count());
        $this->assertSame(
            2,
            Booking::query()->where('status', 'pending_payment')->count(),
        );
    }

    public function test_confirmation_is_blocked_by_a_stale_overlapping_pending_booking(): void
    {
        Mail::fake();

        $firstUser = User::factory()->create();
        $secondUser = User::factory()->create();
        $service = $this->makeRoomService();
        $checkIn = now()->addDays(14)->startOfDay();

        $payload = $this->bookingPayload($service, [
            'check_in' => StayTime::parseLocal($checkIn->toDateString(), '10:00')->toIso8601String(),
            'paid_days' => 2,
        ]);

        $this->actingAs($firstUser)
            ->postJson('/api/bookings', $payload, ['Idempotency-Key' => 'race-a'])
            ->assertCreated();

        $firstBooking = Booking::query()->where('idempotency_key', 'race-a')->firstOrFail();
        $secondBooking = $this->seedConflictingPendingBooking(
            $secondUser,
            $service,
            $payload['check_in'],
            2,
        );

        $this->confirmOnPhone($firstBooking->payment);

        $firstBooking->refresh();
        $firstPayment = $firstBooking->payment->fresh();

        $this->assertSame('cancelled', $firstBooking->status);
        $this->assertSame('cancelled', $firstPayment->status);
        $this->assertNull($firstPayment->paid_at);
        $this->assertNull($firstBooking->confirmation_email_sent_at);
        $this->assertSame('pending_payment', $secondBooking->fresh()->status);

        $this->assertDatabaseHas('payment_events', [
            'payment_id' => $firstPayment->id,
            'event' => 'payment_conflict',
        ]);

        Mail::assertNothingSent();

        $token = $this->phoneToken($firstBooking->payment);
        $this->get("/pay/{$token}")
            ->assertOk()
            ->assertSee('Reservation unavailable');

        $this->confirmOnPhone($secondBooking->payment);
        $this->assertSame('confirmed', $secondBooking->fresh()->status);

        Mail::assertSent(ReservationConfirmed::class, 1);
        Mail::assertSent(
            ReservationConfirmed::class,
            fn (ReservationConfirmed $mail) => $mail->booking->reference === $secondBooking->reference,
        );
    }

    public function test_another_guest_cannot_read_the_payment_status(): void
    {
        $owner = User::factory()->create();
        $stranger = User::factory()->create();
        $payment = $this->createBooking($owner);

        $this->actingAs($stranger)
            ->getJson("/api/payments/{$payment->reference}/status")
            ->assertForbidden();
    }

    public function test_a_paid_confirmed_booking_can_be_cancelled_directly_before_the_seven_day_window(): void
    {
        Mail::fake();

        $owner = User::factory()->create();
        $stranger = User::factory()->create();
        $admin = User::factory()->create(['role' => 'admin']);
        $service = $this->makeRoomService();
        $checkIn = now()->addDays(20)->startOfDay();

        $payload = $this->bookingPayload($service, [
            'check_in' => StayTime::parseLocal($checkIn->toDateString(), '10:00')->toIso8601String(),
            'paid_days' => 2,
        ]);

        $this->actingAs($owner)
            ->postJson('/api/bookings', $payload, ['Idempotency-Key' => 'cancel-a'])
            ->assertCreated();

        $booking = Booking::query()->where('idempotency_key', 'cancel-a')->firstOrFail();
        $this->confirmOnPhone($booking->payment);

        $this->assertSame('confirmed', $booking->fresh()->status);

        $this->actingAs($stranger)
            ->postJson("/api/bookings/{$booking->reference}/cancel")
            ->assertForbidden();

        $this->actingAs($owner)
            ->postJson("/api/bookings/{$booking->reference}/cancel")
            ->assertOk();

        $booking->refresh();
        $this->assertSame('cancelled', $booking->status);
        $this->assertSame('paid', $booking->payment->fresh()->status);

        $this->actingAs($admin)
            ->postJson("/api/payments/{$booking->payment->reference}/refunds", [
                'amount' => (float) $booking->payment->amount,
                'reason' => 'Customer requested cancellation',
            ])
            ->assertOk();

        $booking->refresh();
        $this->assertSame('cancelled', $booking->status);
        $this->assertSame('refunded', $booking->payment->fresh()->status);

        $this->actingAs($owner)
            ->postJson("/api/bookings/{$booking->reference}/cancel")
            ->assertStatus(422);

        $this->actingAs($stranger)
            ->postJson('/api/bookings', $payload, ['Idempotency-Key' => 'cancel-b'])
            ->assertCreated();

        $pendingCheckIn = now()->addDays(14)->startOfDay();
        $pendingPayload = $this->bookingPayload($service, [
            'check_in' => StayTime::parseLocal($pendingCheckIn->toDateString(), '10:00')->toIso8601String(),
            'paid_days' => 2,
        ]);
        $this->actingAs($owner)
            ->postJson('/api/bookings', $pendingPayload, ['Idempotency-Key' => 'edge-a'])
            ->assertCreated();
        $pendingBooking = Booking::query()->where('idempotency_key', 'edge-a')->firstOrFail();
        $this->actingAs($owner)
            ->postJson("/api/bookings/{$pendingBooking->reference}/cancel")
            ->assertOk();

        $this->actingAs($owner)
            ->getJson('/api/bookings?status=booked')
            ->assertOk()
            ->assertJsonMissing(['reference' => $pendingBooking->reference]);
    }

    public function test_a_confirmed_booking_inside_seven_days_must_use_the_emergency_request(): void
    {
        Mail::fake();
        config()->set('services.cancel_request.recipient', 'admin@example.com');

        $owner = User::factory()->create();
        $service = $this->makeRoomService();
        $checkIn = now()->addDays(3)->startOfDay();
        $payload = $this->bookingPayload($service, [
            'check_in' => StayTime::parseLocal($checkIn->toDateString(), '10:00')->toIso8601String(),
            'paid_days' => 2,
        ]);

        $this->actingAs($owner)
            ->postJson('/api/bookings', $payload, ['Idempotency-Key' => 'emergency-cancel'])
            ->assertCreated();

        $booking = Booking::query()->where('idempotency_key', 'emergency-cancel')->firstOrFail();
        $this->confirmOnPhone($booking->payment);

        $this->actingAs($owner)
            ->postJson("/api/bookings/{$booking->reference}/cancel")
            ->assertStatus(422);

        $this->actingAs($owner)
            ->postJson("/api/bookings/{$booking->reference}/cancel-request", [
                'reason' => 'Emergency within the cancellation window.',
            ])
            ->assertOk()
            ->assertJsonPath('data.request_type', 'emergency_cancellation');

        $this->assertSame('confirmed', $booking->fresh()->status);
    }

    public function test_a_completed_paid_booking_can_request_a_refund_without_changing_its_status(): void
    {
        Mail::fake();
        config()->set('services.cancel_request.recipient', 'admin@example.com');

        $owner = User::factory()->create();
        $checkOut = now()->subDays(3)->startOfDay();

        $booking = Booking::create([
            'user_id' => $owner->id,
            'reference' => 'VC-COMPLETED-1',
            'contact_name' => 'Completed Guest',
            'contact_email' => 'completed@example.com',
            'check_in' => $checkOut->copy()->subDays(2),
            'check_out' => $checkOut,
            'nights' => 2,
            'paid_days' => 2,
            'adults' => 2,
            'kids' => 0,
            'subtotal' => 3000,
            'total' => 3000,
            'currency' => 'PHP',
            'status' => 'confirmed',
            'payment_method' => 'GCash',
            'confirmed_at' => $checkOut->copy()->subDays(10),
            'completed_at' => $checkOut,
        ]);
        Payment::create([
            'booking_id' => $booking->id,
            'reference' => 'PAY-COMPLETED-REFUND-1',
            'provider' => 'demo',
            'method' => 'GCash',
            'amount' => 3000,
            'currency' => 'PHP',
            'status' => 'paid',
            'qr_token_hash' => hash('sha256', 'completed-refund-token'),
            'qr_url' => 'https://example.test/pay/completed-refund',
            'qr_expires_at' => now()->addHour(),
            'paid_at' => now()->subDays(10),
        ]);

        $this->actingAs($owner)
            ->postJson("/api/bookings/{$booking->reference}/cancel-request", [
                'reason' => 'I want a refund after my stay.',
            ])
            ->assertOk()
            ->assertJsonPath('data.request_type', 'completed_refund');

        $this->assertDatabaseHas('cancellation_requests', [
            'booking_id' => $booking->id,
            'request_type' => 'completed_refund',
            'status' => 'pending',
        ]);

        $this->actingAs($owner)
            ->postJson("/api/bookings/{$booking->reference}/cancel")
            ->assertStatus(422);

        $this->assertSame('confirmed', $booking->fresh()->status);
        $this->assertTrue($booking->fresh()->isCompleted());
    }

    public function test_public_payment_status_requires_valid_access_token(): void
    {
        $user = User::factory()->create();
        $payment = $this->createBooking($user);
        $token = \App\Support\PaymentAccessToken::make($payment->fresh('booking'));

        $this->getJson("/api/payments/{$payment->booking->reference}/public-status?access_token={$token}")
            ->assertOk()
            ->assertJsonPath('data.booking_reference', $payment->booking->reference)
            ->assertJsonPath('data.booking.contact.email', 'guest@example.com');

        $this->getJson("/api/payments/{$payment->booking->reference}/public-status?access_token=bad-token")
            ->assertForbidden();
    }

    public function test_public_payment_status_includes_itemized_room_and_activity_charges(): void
    {
        $user = User::factory()->create();
        $service = $this->makeRoomService([
            'price' => 1000,
            'weekend_price' => 1500,
            'pax' => 2,
            'additional_head_weekday_price' => 100,
            'additional_head_weekend_price' => 200,
        ]);
        $activity = Activity::query()->create([
            'name' => 'Kayak ride',
            'price' => 300,
            'is_active' => true,
        ]);
        $checkIn = StayTime::parseLocal(
            now()->next('Monday')->toDateString(),
            '10:00',
        );

        $this->actingAs($user)
            ->postJson('/api/bookings', $this->bookingPayload($service, [
                'check_in' => $checkIn->toIso8601String(),
                'paid_days' => 2,
                'rooms' => [
                    [
                        'service_id' => $service->id,
                        'adults' => 3,
                        'kids' => 0,
                    ],
                ],
                'add_ons' => [
                    ['activity_id' => $activity->id, 'quantity' => 2],
                ],
            ]), ['Idempotency-Key' => 'itemized-payment'])
            ->assertCreated();

        $booking = Booking::query()
            ->where('idempotency_key', 'itemized-payment')
            ->firstOrFail();
        $payment = $booking->payment;
        $token = \App\Support\PaymentAccessToken::make($payment->fresh('booking'));

        $this->getJson(
            "/api/payments/{$booking->reference}/public-status?access_token={$token}",
        )
            ->assertOk()
            ->assertJsonPath('data.booking.rooms.0.additional_heads', 1)
            ->assertJsonPath('data.booking.rooms.0.additional_head_total', '200.00')
            ->assertJsonPath('data.booking.rooms.0.line_total', '2200.00')
            ->assertJsonPath('data.booking.add_ons.0.name', 'Kayak ride')
            ->assertJsonPath('data.booking.add_ons.0.quantity', 2)
            ->assertJsonPath('data.booking.add_ons.0.unit_price', '300.00')
            ->assertJsonPath('data.booking.add_ons.0.line_total', '600.00');
    }

    public function test_booking_rejects_payment_methods_that_are_no_longer_offered(): void
    {
        $user = User::factory()->create();
        $service = $this->makeRoomService();

        $this->actingAs($user)
            ->postJson('/api/bookings', $this->bookingPayload($service, [
                'payment_method' => 'BDO',
            ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('payment_method');
    }

    public function test_demo_payment_return_url_gets_access_token(): void
    {
        $user = User::factory()->create();
        $payment = $this->createBooking($user);
        $token = $this->phoneToken($payment);
        $returnUrl = (string) config('app.frontend_url').'/payment/'.$payment->booking->reference;

        $response = $this->get("/pay/{$token}?return_url=".urlencode($returnUrl));
        $response->assertOk();
        $response->assertSee('access_token=', false);
    }

    public function test_local_demo_payment_rehosts_loopback_return_url_to_the_private_payment_host(): void
    {
        $this->app['env'] = 'local';
        config([
            'app.env' => 'local',
            'app.frontend_url' => 'http://localhost:5173',
            'payments.public_url' => 'http://192.168.18.25:8000',
        ]);

        $user = User::factory()->create();
        $payment = $this->createBooking($user);
        $token = $this->phoneToken($payment);
        $returnUrl = 'http://localhost:5173/payment/'.$payment->booking->reference;

        $this->get("/pay/{$token}?return_url=".urlencode($returnUrl))
            ->assertOk()
            ->assertSee(
                'href="http://192.168.18.25:5173/payment/'.$payment->booking->reference.'?access_token=',
                false,
            );

        $response = $this->post(
            "/pay/{$token}?return_url=".urlencode($returnUrl),
            ['idempotency_key' => $payment->idempotency_key],
        );

        $response->assertRedirect();
        $this->assertStringStartsWith(
            'http://192.168.18.25:5173/payment/'.$payment->booking->reference.'?access_token=',
            (string) $response->headers->get('Location'),
        );
    }

    public function test_demo_payment_rejects_private_return_hosts_outside_local_environment(): void
    {
        config([
            'app.env' => 'testing',
            'app.frontend_url' => 'http://localhost:5173',
            'payments.public_url' => 'http://192.168.18.25:8000',
        ]);

        $user = User::factory()->create();
        $payment = $this->createBooking($user);
        $token = $this->phoneToken($payment);
        $returnUrl = 'http://192.168.18.25:5173/payment/'.$payment->booking->reference;

        $this->get("/pay/{$token}?return_url=".urlencode($returnUrl))
            ->assertOk()
            ->assertSee(
                'href="http://localhost:5173',
                false,
            )
            ->assertDontSee('href="http://192.168.18.25:5173', false);
    }

    private function createBooking(User $user, ?Service $service = null): Payment
    {
        $service ??= $this->makeRoomService();
        $key = 'booking-'.uniqid();

        $response = $this->actingAs($user)->postJson(
            '/api/bookings',
            $this->bookingPayload($service),
            ['Idempotency-Key' => $key],
        );

        $response->assertCreated();

        return Booking::query()
            ->where('reference', $response->json('data.reference'))
            ->firstOrFail()
            ->payment;
    }

    /**
     * Give a payment a known phone token so tests can open the QR page.
     */
    private function phoneToken(Payment $payment): string
    {
        $token = 'phone-'.uniqid();

        $payment->forceFill(['qr_token_hash' => hash('sha256', $token)])->save();

        return $token;
    }

    private function confirmOnPhone(Payment $payment): void
    {
        $token = $this->phoneToken($payment);

        $this->post("/pay/{$token}", [
            'idempotency_key' => $payment->idempotency_key,
        ])->assertRedirect(route('pay.show', ['token' => $token]));
    }

    /**
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    private function bookingPayload(Service $service, array $overrides = []): array
    {
        $checkInDate = now()
            ->setTimezone(StayTime::TIMEZONE)
            ->addDays(5)
            ->toDateString();
        $checkIn = StayTime::parseLocal($checkInDate, '10:00');

        $payload = array_merge([
            'check_in' => $checkIn->toIso8601String(),
            'paid_days' => 3,
            'rooms' => [
                [
                    'service_id' => $service->id,
                    'adults' => 2,
                    'kids' => 0,
                ],
            ],
            'contact_name' => 'Test Guest',
            'contact_email' => 'guest@example.com',
            'contact_phone' => '+63 900 000 0000',
            'payment_method' => 'GCash',
        ], $overrides);

        if (array_key_exists('check_out', $payload) && ! array_key_exists('paid_days', $overrides)) {
            $payload['paid_days'] = \App\Support\StayPolicy::paidDaysFor($payload['check_in'], $payload['check_out']);
        }
        unset($payload['check_out']);

        return $payload;
    }

    /**
     * Seed an overlapping pending hold directly, bypassing creation-time
     * availability checks. Used to exercise the final confirmation guard for
     * bookings that were created before the hold rule existed.
     */
    private function seedConflictingPendingBooking(
        User $user,
        Service $service,
        string $checkIn,
        int $paidDays,
    ): Booking {
        $key = 'stale-'.uniqid();
        $checkOut = StayPolicy::checkOutFor($checkIn, $paidDays)->toIso8601String();

        $booking = Booking::create([
            'user_id' => $user->id,
            'reference' => 'VC-STALE-'.strtoupper(substr($key, -8)),
            'contact_name' => 'Stale Guest',
            'contact_email' => 'stale@example.com',
            'contact_phone' => '+63 900 000 0001',
            'check_in' => $checkIn,
            'check_out' => $checkOut,
            'nights' => $paidDays - 1,
            'paid_days' => $paidDays,
            'adults' => 2,
            'kids' => 0,
            'subtotal' => $service->price * $paidDays,
            'total' => $service->price * $paidDays,
            'currency' => 'PHP',
            'status' => 'pending_payment',
            'payment_method' => 'GCash',
            'expires_at' => now()->addHour(),
            'idempotency_key' => $key,
            'request_hash' => hash('sha256', $key),
        ]);

        $booking->rooms()->create([
            'service_id' => $service->id,
            'service_name' => $service->name,
            'kind' => $service->kind,
            'adults' => 2,
            'kids' => 0,
            'additional_heads' => 0,
            'weekday_price' => $service->price,
            'weekend_price' => $service->weekend_price ?? $service->price,
            'additional_head_weekday_price' => 0,
            'additional_head_weekend_price' => 0,
            'additional_head_total' => 0,
            'line_total' => $service->price * $paidDays,
        ]);

        $booking->payments()->create([
            'reference' => Payment::makeReference(),
            'provider' => 'demo',
            'method' => 'GCash',
            'amount' => $service->price * $paidDays,
            'currency' => 'PHP',
            'status' => 'pending',
            'idempotency_key' => $key,
            'qr_token_hash' => hash('sha256', $key),
            'qr_url' => '/pay/'.$key,
            'qr_expires_at' => now()->addHour(),
            'metadata' => [
                'check_in' => $checkIn,
                'check_out' => $checkOut,
                'paid_days' => $paidDays,
            ],
        ]);

        return $booking;
    }

    /**
     * @param  array<string, mixed>  $overrides
     */
    private function makeRoomService(array $overrides = []): Service
    {
        return Service::create(array_merge([
            'name' => 'Ocean Room',
            'description' => 'A room with an ocean view.',
            'kind' => 'room',
            'price' => 1500,
            'weekend_price' => 1800,
            'additional_head_weekday_price' => 50,
            'additional_head_weekend_price' => 100,
            'pax' => 4,
            'status' => 'active',
        ], $overrides));
    }

    private function makeVillaService(array $overrides = []): Service
    {
        return Service::create(array_merge([
            'name' => 'The Whole Villa',
            'description' => 'Entire property.',
            'kind' => 'exclusive',
            'price' => 15000,
            'weekend_price' => 18000,
            'pax' => 12,
            'status' => 'active',
        ], $overrides));
    }
}
