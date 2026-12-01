<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\BookingRoom;
use App\Models\Payment;
use App\Models\Service;
use App\Models\User;
use App\Support\StayTime;
use Database\Seeders\DemoDemandSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use RuntimeException;
use Tests\TestCase;

class DemoDemandSeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_fails_explicitly_when_seed_prerequisites_are_missing(): void
    {
        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage(
            'Demo demand seeding requires at least one demo customer and active service.',
        );

        $this->seed(DemoDemandSeeder::class);
    }

    public function test_seeds_a_varied_full_calendar_year_with_linked_paid_stays(): void
    {
        $this->createDemoCustomerAndService();
        $blocker = Booking::create([
            'reference' => 'VC-DEMAND-BLOCK-KEEP',
            'contact_name' => 'Seed Blocker',
            'contact_email' => 'blocker@example.com',
            'check_in' => '2025-01-01 15:00:00',
            'check_out' => '2025-01-02 13:00:00',
            'nights' => 1,
            'paid_days' => 1,
            'adults' => 1,
            'kids' => 0,
            'subtotal' => 3000,
            'total' => 3000,
            'status' => 'cancelled',
        ]);

        Carbon::setTestNow('2026-01-01 12:00:00');
        try {
            $this->seed(DemoDemandSeeder::class);
            $firstSeedCount = Booking::where('reference', 'like', 'VC-DEMAND-%')->count();
            $this->seed(DemoDemandSeeder::class);
            $this->assertSame(
                $firstSeedCount,
                Booking::where('reference', 'like', 'VC-DEMAND-%')->count(),
                'Running the seeder again should replace only its own records.',
            );
        } finally {
            Carbon::setTestNow();
        }
        $this->assertDatabaseHas('bookings', [
            'id' => $blocker->id,
            'reference' => 'VC-DEMAND-BLOCK-KEEP',
        ]);

        $bookings = Booking::query()
            ->where('reference', 'like', 'VC-DEMAND-2025-%')
            ->get();
        $monthlyBookings = $bookings->groupBy(
            fn (Booking $booking) => substr($booking->reference, 10, 7),
        );
        $referenceDates = $bookings->map(
            fn (Booking $booking) => substr($booking->reference, 10, 10),
        );

        $this->assertSame(
            array_map(fn (int $month) => sprintf('2025-%02d', $month), range(1, 12)),
            $monthlyBookings->keys()->sort()->values()->all(),
        );
        $this->assertSame(
            '2025-01-01',
            $referenceDates->min(),
        );
        $this->assertSame(
            '2025-12-31',
            $referenceDates->max(),
        );

        $paidRooms = BookingRoom::query()
            ->whereIn('booking_id', $bookings->pluck('id'))
            ->count();
        $paidPayments = Payment::query()
            ->whereIn('booking_id', $bookings->pluck('id'))
            ->where('status', 'paid')
            ->count();
        $this->assertSame($bookings->count(), $paidRooms);
        $this->assertSame($bookings->count(), $paidPayments);

        $weekendCount = $bookings->filter(
            fn (Booking $booking) => in_array(
                Carbon::parse($booking->check_in)->dayOfWeek,
                [0, 5, 6],
                true,
            ),
        )->count();
        $weekdayCount = $bookings->count() - $weekendCount;
        $this->assertGreaterThan($weekdayCount / 209, $weekendCount / 156);
        $this->assertGreaterThan(
            $monthlyBookings->get('2025-01')->count(),
            $monthlyBookings->get('2025-12')->count(),
        );
        $this->assertGreaterThan(
            $monthlyBookings->get('2025-09')->count(),
            $monthlyBookings->get('2025-04')->count(),
        );
    }

    public function test_future_scheduled_stays_have_no_future_creation_or_payment_timestamps(): void
    {
        $this->createDemoCustomerAndService();
        $asOf = Carbon::parse('2026-12-02 12:00:00', StayTime::TIMEZONE);
        $this->seedDemoRange('2026-12-01', '2026-12-20', $asOf);

        $booking = Booking::query()
            ->where('reference', 'like', 'VC-DEMAND-2026-12-20-%')
            ->firstOrFail();
        $payment = Payment::query()
            ->where('booking_id', $booking->id)
            ->firstOrFail();
        $createdAt = Carbon::parse(
            $booking->getRawOriginal('created_at'),
            StayTime::TIMEZONE,
        );
        $paidAt = Carbon::parse(
            $payment->getRawOriginal('paid_at'),
            StayTime::TIMEZONE,
        );

        $this->assertTrue($createdAt->lte($asOf));
        $this->assertTrue($paidAt->lte($asOf));

        $bookings = Booking::query()
            ->where('reference', 'like', 'VC-DEMAND-2026-12-%')
            ->get();
        $payments = Payment::query()
            ->whereIn('booking_id', $bookings->pluck('id'))
            ->get()
            ->keyBy('booking_id');

        foreach ($bookings as $seededBooking) {
            $seededCreatedAt = Carbon::parse(
                $seededBooking->getRawOriginal('created_at'),
                StayTime::TIMEZONE,
            );
            $seededPaidAt = Carbon::parse(
                $payments[$seededBooking->id]->getRawOriginal('paid_at'),
                StayTime::TIMEZONE,
            );

            $this->assertTrue($seededCreatedAt->lte($asOf), $seededBooking->reference);
            $this->assertTrue($seededPaidAt->lte($asOf), $seededBooking->reference);
        }
    }

    public function test_seeds_an_interior_day_when_all_rooms_exceed_the_daily_target(): void
    {
        $this->createDemoCustomerAndService(4000);
        $this->seedDemoRange(
            '2026-12-01',
            '2026-12-05',
            Carbon::parse('2026-12-01 12:00:00', StayTime::TIMEZONE),
        );

        $this->assertTrue(
            Booking::query()
                ->where('reference', 'like', 'VC-DEMAND-2026-12-04-%')
                ->exists(),
        );
    }

    private function createDemoCustomerAndService(float $price = 3000): void
    {
        $admin = User::create([
            'firstname' => 'Seed',
            'lastname' => 'Admin',
            'email' => 'seed-admin@example.com',
            'password' => 'password',
            'role' => 'admin',
        ]);
        User::create([
            'firstname' => 'Seed',
            'lastname' => 'Customer',
            'email' => 'seed-customer@demo.villacorz.test',
            'password' => 'password',
            'role' => 'customer',
        ]);
        Service::create([
            'created_by' => $admin->id,
            'name' => 'Seed Room',
            'description' => 'A room for forecast seeding.',
            'price' => $price,
            'status' => 'active',
            'kind' => 'room',
        ]);
    }

    private function seedDemoRange(string $start, string $end, Carbon $asOf): void
    {
        $names = [
            'DEMO_DEMAND_HISTORY_START' => $start,
            'DEMO_DEMAND_HISTORY_END' => $end,
        ];
        $previousValues = [];

        foreach ($names as $name => $value) {
            $previousValues[$name] = [
                'process' => getenv($name),
                'env_exists' => array_key_exists($name, $_ENV),
                'env' => $_ENV[$name] ?? null,
                'server_exists' => array_key_exists($name, $_SERVER),
                'server' => $_SERVER[$name] ?? null,
            ];
            putenv($name.'='.$value);
            $_ENV[$name] = $value;
            $_SERVER[$name] = $value;
        }

        Carbon::setTestNow($asOf);
        try {
            $this->seed(DemoDemandSeeder::class);
        } finally {
            foreach ($previousValues as $name => $state) {
                if ($state['process'] === false) {
                    putenv($name);
                } else {
                    putenv($name.'='.$state['process']);
                }

                if ($state['env_exists']) {
                    $_ENV[$name] = $state['env'];
                } else {
                    unset($_ENV[$name]);
                }

                if ($state['server_exists']) {
                    $_SERVER[$name] = $state['server'];
                } else {
                    unset($_SERVER[$name]);
                }
            }
            Carbon::setTestNow();
        }
    }
}
