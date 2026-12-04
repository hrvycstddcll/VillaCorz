<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\BookingRoom;
use App\Models\Payment;
use App\Models\Service;
use App\Models\User;
use Database\Seeders\PresentationRevenueBaselineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PresentationRevenueBaselineSeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_production_seed_command_refuses_to_run_outside_production(): void
    {
        $this->artisan('demo:seed-presentation-baseline --dry-run')
            ->expectsOutput('This command only runs when APP_ENV is production.')
            ->assertExitCode(1);
        $this->artisan('demo:seed-presentation-2026 --dry-run')
            ->expectsOutput('This command only runs when APP_ENV is production.')
            ->assertExitCode(1);

        $this->assertSame(0, Booking::query()->count());
    }

    public function test_it_appends_only_unoccupied_scheduled_dates_and_is_idempotent(): void
    {
        $admin = User::create([
            'firstname' => 'Seed',
            'lastname' => 'Admin',
            'email' => 'presentation-admin@example.test',
            'password' => 'password',
            'role' => 'admin',
        ]);
        User::create([
            'firstname' => 'Maria',
            'lastname' => 'Santos',
            'email' => 'maria.santos@villacorz.test',
            'password' => 'password',
            'role' => 'customer',
        ]);
        Service::create([
            'created_by' => $admin->id,
            'name' => 'Room 1',
            'description' => 'Private room.',
            'price' => 3000,
            'weekend_price' => 3500,
            'status' => 'active',
            'kind' => 'room',
        ]);
        $realBooking = Booking::create([
            'reference' => 'VC-REAL-KEEP',
            'contact_name' => 'Real customer',
            'contact_email' => 'real@example.test',
            'check_in' => '2026-06-10 10:00:00',
            'check_out' => '2026-06-11 08:00:00',
            'nights' => 1,
            'paid_days' => 1,
            'adults' => 1,
            'kids' => 0,
            'subtotal' => 1000,
            'total' => 1000,
            'currency' => 'PHP',
            'status' => 'cancelled',
        ]);
        $occupiedDates = ['2026-10-03', '2026-09-27', '2026-10-27', '2026-11-09'];

        foreach ($occupiedDates as $index => $date) {
            $booking = $index === 0 ? $realBooking : Booking::create([
                'reference' => 'VC-REAL-KEEP-'.$index,
                'contact_name' => 'Existing customer',
                'contact_email' => "existing{$index}@example.test",
                'check_in' => '2026-06-10 10:00:00',
                'check_out' => '2026-06-11 08:00:00',
                'nights' => 1,
                'paid_days' => 1,
                'adults' => 1,
                'kids' => 0,
                'subtotal' => 1000,
                'total' => 1000,
                'currency' => 'PHP',
                'status' => 'cancelled',
            ]);

            Payment::create([
                'booking_id' => $booking->id,
                'reference' => 'PAY-REAL-KEEP-'.$index,
                'provider' => 'manual',
                'method' => 'GCash',
                'amount' => 1000,
                'currency' => 'PHP',
                'status' => 'paid',
                'idempotency_key' => 'real-payment-'.$date,
                'qr_token_hash' => hash('sha256', 'existing-paid-qr-'.$index),
                'qr_url' => 'https://example.test/pay/existing-'.$index,
                'paid_at' => $date.' 12:00:00',
            ]);
        }
        $pendingBooking = Booking::create([
            'reference' => 'VC-PENDING-KEEP',
            'contact_name' => 'Pending customer',
            'contact_email' => 'pending@example.test',
            'check_in' => '2026-10-20 10:00:00',
            'check_out' => '2026-10-21 08:00:00',
            'nights' => 1,
            'paid_days' => 1,
            'adults' => 1,
            'kids' => 0,
            'subtotal' => 1000,
            'total' => 1000,
            'currency' => 'PHP',
            'status' => 'pending_payment',
        ]);
        Payment::create([
            'booking_id' => $pendingBooking->id,
            'reference' => 'PAY-PENDING-KEEP',
            'provider' => 'manual',
            'method' => 'GCash',
            'amount' => 1000,
            'currency' => 'PHP',
            'status' => 'pending',
            'idempotency_key' => 'pending-payment-2026-10-09',
            'qr_token_hash' => hash('sha256', 'existing-pending-qr'),
            'qr_url' => 'https://example.test/pay/pending',
            'qr_expires_at' => '2026-10-01 12:00:00',
        ]);

        $seeder = app(PresentationRevenueBaselineSeeder::class);
        $this->assertCount(116, $seeder->plannedDates());
        $seeder->run();
        $firstBookingCount = Booking::query()
            ->where('idempotency_key', 'like', 'presentation-baseline-booking-%')
            ->count();
        $firstPaymentCount = Payment::query()
            ->where('idempotency_key', 'like', PresentationRevenueBaselineSeeder::PAYMENT_IDEMPOTENCY_PREFIX.'%')
            ->count();
        $seeder->run();

        $payments = Payment::query()
            ->where('idempotency_key', 'like', PresentationRevenueBaselineSeeder::PAYMENT_IDEMPOTENCY_PREFIX.'%')
            ->get();
        $months = $payments->groupBy(fn (Payment $payment) => $payment->paid_at->format('Y-m'));

        $this->assertSame(116, $firstBookingCount);
        $this->assertSame(116, $firstPaymentCount);
        $this->assertCount($firstPaymentCount, $payments);
        $this->assertSame(
            array_merge(
                array_map(fn (int $month) => sprintf('2025-%02d', $month), range(1, 12)),
                array_map(fn (int $month) => sprintf('2026-%02d', $month), range(1, 12)),
            ),
            $months->keys()->sort()->values()->all(),
        );
        $this->assertCount(3, $months->get('2026-10'));
        $this->assertGreaterThan(10, $payments->pluck('amount')->unique()->count());
        $this->assertTrue($payments->every(
            fn (Payment $payment) => $payment->status === 'paid'
                && $payment->provider === 'manual'
                && $payment->metadata['seed_type'] === 'presentation'
                && ! str_contains($payment->booking->contact_name, 'DEMO')
                && ! str_contains($payment->booking->contact_email, 'DEMO')
                && str_starts_with((string) $payment->booking->reference, 'VC-REV-'),
        ));
        $this->assertCount(
            $firstPaymentCount,
            $payments->pluck('paid_at')->map(fn ($paidAt) => $paidAt->toDateString())->unique(),
        );
        $this->assertTrue($payments->contains(
            fn (Payment $payment) => $payment->paid_at->toDateString() === '2025-01-03',
        ));
        $this->assertTrue($payments->contains(
            fn (Payment $payment) => $payment->paid_at->toDateString() === '2026-12-27',
        ));
        foreach ($occupiedDates as $date) {
            $this->assertFalse($payments->contains(
                fn (Payment $payment) => $payment->paid_at->toDateString() === $date,
            ));
        }
        $this->assertTrue($payments->contains(
            fn (Payment $payment) => $payment->paid_at->toDateString() === '2026-10-09',
        ));
        $this->assertSame(
            116,
            BookingRoom::query()
                ->whereIn('booking_id', Booking::query()
                    ->where('idempotency_key', 'like', 'presentation-baseline-booking-%')
                    ->select('id'))
                ->count(),
        );
        $this->assertDatabaseHas('bookings', [
            'id' => $realBooking->id,
            'reference' => 'VC-REAL-KEEP',
            'total' => 1000,
        ]);
        $this->assertDatabaseHas('payments', [
            'reference' => 'PAY-REAL-KEEP-0',
            'paid_at' => '2026-10-03 12:00:00',
        ]);
    }

    public function test_it_fails_when_presentation_seed_prerequisites_are_missing(): void
    {
        $this->expectException(\RuntimeException::class);
        $this->expectExceptionMessage(
            'Presentation seeding requires realistic customers and at least one active room.',
        );

        app(PresentationRevenueBaselineSeeder::class)->run();
    }

    public function test_realistic_variant_plans_only_the_requested_range(): void
    {
        $seeder = app(PresentationRevenueBaselineSeeder::class)
            ->forRange('2025-01-01', '2026-07-31')
            ->withVariant('realistic');

        $planned = $seeder->plannedDates();
        $dates = array_column($planned, 'date');

        $this->assertNotEmpty($dates);
        $this->assertTrue(collect($dates)->every(
            fn (string $date) => $date >= '2025-01-01' && $date <= '2026-07-31',
        ));
        $this->assertFalse(collect($dates)->contains(
            fn (string $date) => str_starts_with($date, '2026-08'),
        ));
        $this->assertGreaterThan(5, count($planned));
    }

    public function test_replacing_baseline_rows_preserves_real_and_post_range_data(): void
    {
        $admin = User::create([
            'firstname' => 'Seed',
            'lastname' => 'Admin',
            'email' => 'presentation-admin@example.test',
            'password' => 'password',
            'role' => 'admin',
        ]);
        User::create([
            'firstname' => 'Maria',
            'lastname' => 'Santos',
            'email' => 'maria.santos@villacorz.test',
            'password' => 'password',
            'role' => 'customer',
        ]);
        Service::create([
            'created_by' => $admin->id,
            'name' => 'Room 1',
            'description' => 'Private room.',
            'price' => 3000,
            'weekend_price' => 3500,
            'status' => 'active',
            'kind' => 'room',
        ]);

        $baselineInRange = Booking::create([
            'reference' => 'VC-BASE-IN-RANGE',
            'contact_name' => 'Baseline In Range',
            'contact_email' => 'baseline-in@example.test',
            'check_in' => '2025-01-03 10:00:00',
            'check_out' => '2025-01-04 08:00:00',
            'nights' => 1,
            'paid_days' => 1,
            'adults' => 1,
            'kids' => 0,
            'subtotal' => 3000,
            'total' => 3000,
            'currency' => 'PHP',
            'status' => 'confirmed',
            'idempotency_key' => PresentationRevenueBaselineSeeder::BOOKING_IDEMPOTENCY_PREFIX.'2025-01-03',
        ]);
        $baselineInRangePayment = Payment::create([
            'booking_id' => $baselineInRange->id,
            'reference' => 'PAY-BASE-IN-RANGE',
            'provider' => 'manual',
            'method' => 'GCash',
            'amount' => 3000,
            'currency' => 'PHP',
            'status' => 'paid',
            'idempotency_key' => PresentationRevenueBaselineSeeder::PAYMENT_IDEMPOTENCY_PREFIX.'2025-01-03',
            'qr_token_hash' => hash('sha256', 'baseline-in-range'),
            'qr_url' => 'https://example.test/pay/baseline-in-range',
            'paid_at' => '2025-01-03 12:00:00',
        ]);
        $baselineAfterRange = Booking::create([
            'reference' => 'VC-BASE-AFTER-RANGE',
            'contact_name' => 'Baseline After Range',
            'contact_email' => 'baseline-after@example.test',
            'check_in' => '2026-08-03 10:00:00',
            'check_out' => '2026-08-04 08:00:00',
            'nights' => 1,
            'paid_days' => 1,
            'adults' => 1,
            'kids' => 0,
            'subtotal' => 3000,
            'total' => 3000,
            'currency' => 'PHP',
            'status' => 'confirmed',
            'idempotency_key' => PresentationRevenueBaselineSeeder::BOOKING_IDEMPOTENCY_PREFIX.'2026-08-03',
        ]);
        $baselineAfterRangePayment = Payment::create([
            'booking_id' => $baselineAfterRange->id,
            'reference' => 'PAY-BASE-AFTER-RANGE',
            'provider' => 'manual',
            'method' => 'GCash',
            'amount' => 3000,
            'currency' => 'PHP',
            'status' => 'paid',
            'idempotency_key' => PresentationRevenueBaselineSeeder::PAYMENT_IDEMPOTENCY_PREFIX.'2026-08-03',
            'qr_token_hash' => hash('sha256', 'baseline-after-range'),
            'qr_url' => 'https://example.test/pay/baseline-after-range',
            'paid_at' => '2026-08-03 12:00:00',
        ]);
        $realBooking = Booking::create([
            'reference' => 'VC-REAL-KEEP',
            'contact_name' => 'Real customer',
            'contact_email' => 'real@example.test',
            'check_in' => '2025-01-10 10:00:00',
            'check_out' => '2025-01-11 08:00:00',
            'nights' => 1,
            'paid_days' => 1,
            'adults' => 1,
            'kids' => 0,
            'subtotal' => 1000,
            'total' => 1000,
            'currency' => 'PHP',
            'status' => 'confirmed',
        ]);
        $realPayment = Payment::create([
            'booking_id' => $realBooking->id,
            'reference' => 'PAY-REAL-KEEP',
            'provider' => 'manual',
            'method' => 'GCash',
            'amount' => 1000,
            'currency' => 'PHP',
            'status' => 'paid',
            'idempotency_key' => 'real-payment-2025-01-10',
            'qr_token_hash' => hash('sha256', 'real-keep'),
            'qr_url' => 'https://example.test/pay/real-keep',
            'paid_at' => '2025-01-10 12:00:00',
        ]);

        $seeder = app(PresentationRevenueBaselineSeeder::class)
            ->forRange('2025-01-01', '2026-07-31')
            ->withVariant('realistic');
        $deleted = $seeder->deleteBaselineInRange();

        $this->assertSame(1, $deleted['bookings']);
        $this->assertSame(1, $deleted['payments']);
        $this->assertDatabaseMissing('bookings', ['id' => $baselineInRange->id]);
        $this->assertDatabaseMissing('payments', ['id' => $baselineInRangePayment->id]);
        $this->assertDatabaseHas('bookings', ['id' => $baselineAfterRange->id]);
        $this->assertDatabaseHas('payments', ['id' => $baselineAfterRangePayment->id]);
        $this->assertDatabaseHas('bookings', ['id' => $realBooking->id]);
        $this->assertDatabaseHas('payments', ['id' => $realPayment->id]);

        $seeder->run();
        $firstCount = Payment::query()
            ->where('idempotency_key', 'like', PresentationRevenueBaselineSeeder::REALISTIC_PAYMENT_IDEMPOTENCY_PREFIX.'%')
            ->count();
        $realisticPayments = Payment::query()
            ->where('idempotency_key', 'like', PresentationRevenueBaselineSeeder::REALISTIC_PAYMENT_IDEMPOTENCY_PREFIX.'%')
            ->get();

        $this->assertGreaterThan(0, $firstCount);
        $this->assertTrue($realisticPayments->every(
            fn (Payment $payment) => $payment->paid_at->toDateString() >= '2025-01-01'
                && $payment->paid_at->toDateString() <= '2026-07-31',
        ));

        $seeder->run();

        $this->assertSame($firstCount, Payment::query()
            ->where('idempotency_key', 'like', PresentationRevenueBaselineSeeder::REALISTIC_PAYMENT_IDEMPOTENCY_PREFIX.'%')
            ->count());
        $this->assertDatabaseHas('bookings', ['id' => $baselineAfterRange->id]);
        $this->assertDatabaseHas('payments', ['id' => $baselineAfterRangePayment->id]);
        $this->assertDatabaseHas('bookings', ['id' => $realBooking->id]);
        $this->assertDatabaseHas('payments', ['id' => $realPayment->id]);
    }
}
