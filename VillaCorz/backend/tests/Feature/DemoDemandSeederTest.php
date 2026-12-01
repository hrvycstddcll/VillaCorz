<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\BookingRoom;
use App\Models\Payment;
use App\Models\Service;
use App\Models\User;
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
            'price' => 3000,
            'status' => 'active',
            'kind' => 'room',
        ]);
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
            fn (Booking $booking) => Carbon::parse($booking->check_in)->format('Y-m'),
        );

        $this->assertSame(
            array_map(fn (int $month) => sprintf('2025-%02d', $month), range(1, 12)),
            $monthlyBookings->keys()->sort()->values()->all(),
        );
        $this->assertSame(
            '2025-01-01',
            Carbon::parse($bookings->min('check_in'))->toDateString(),
        );
        $this->assertSame(
            '2025-12-31',
            Carbon::parse($bookings->max('check_in'))->toDateString(),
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
}
