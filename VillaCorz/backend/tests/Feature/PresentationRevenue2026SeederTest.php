<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\BookingRoom;
use App\Models\Payment;
use App\Models\Service;
use App\Models\User;
use Database\Seeders\PresentationRevenue2026Seeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PresentationRevenue2026SeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_production_seed_command_refuses_to_run_outside_production(): void
    {
        $this->artisan('demo:seed-presentation-2026 --dry-run')
            ->expectsOutput('This command only runs when APP_ENV is production.')
            ->assertExitCode(1);

        $this->assertSame(0, Booking::query()->count());
    }

    public function test_it_appends_varied_labeled_2026_transactions_and_is_idempotent(): void
    {
        $admin = User::create([
            'firstname' => 'Seed',
            'lastname' => 'Admin',
            'email' => 'presentation-admin@example.test',
            'password' => 'password',
            'role' => 'admin',
        ]);
        User::create([
            'firstname' => 'Demo',
            'lastname' => 'Guest',
            'email' => 'presentation-guest@demo.villacorz.test',
            'password' => 'password',
            'role' => 'customer',
        ]);
        Service::create([
            'created_by' => $admin->id,
            'name' => 'Presentation Room',
            'description' => 'Test room for demo reports.',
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

        $seeder = app(PresentationRevenue2026Seeder::class);
        $seeder->run();
        $firstBookingCount = Booking::query()
            ->where('reference', 'like', PresentationRevenue2026Seeder::REFERENCE_PREFIX.'2026-%')
            ->count();
        $firstPaymentCount = Payment::query()
            ->where('idempotency_key', 'like', 'presentation-2026-payment-%')
            ->count();
        $seeder->run();

        $bookings = Booking::query()
            ->where('reference', 'like', PresentationRevenue2026Seeder::REFERENCE_PREFIX.'2026-%')
            ->get();
        $payments = Payment::query()
            ->where('idempotency_key', 'like', 'presentation-2026-payment-%')
            ->get();
        $months = $payments->groupBy(fn (Payment $payment) => $payment->paid_at->format('Y-m'));

        $this->assertSame(60, $firstBookingCount);
        $this->assertSame(60, $firstPaymentCount);
        $this->assertCount($firstBookingCount, $bookings);
        $this->assertCount($firstPaymentCount, $payments);
        $this->assertSame(
            array_map(fn (int $month) => sprintf('2026-%02d', $month), range(1, 12)),
            $months->keys()->sort()->values()->all(),
        );
        $this->assertGreaterThan(10, $payments->pluck('amount')->unique()->count());
        $this->assertTrue($payments->every(
            fn (Payment $payment) => $payment->status === 'paid'
                && $payment->provider === 'demo'
                && $payment->metadata['seed_type'] === 'presentation',
        ));
        $this->assertSame(60, BookingRoom::query()->whereIn('booking_id', $bookings->pluck('id'))->count());
        $this->assertDatabaseHas('bookings', [
            'id' => $realBooking->id,
            'reference' => 'VC-REAL-KEEP',
            'total' => 1000,
        ]);
    }

    public function test_it_fails_when_demo_seed_prerequisites_are_missing(): void
    {
        $this->expectException(\RuntimeException::class);
        $this->expectExceptionMessage(
            'Presentation seeding requires demo customers and at least one active room.',
        );

        app(PresentationRevenue2026Seeder::class)->run();
    }
}
