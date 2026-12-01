<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\BookingRoom;
use App\Models\Payment;
use App\Models\Service;
use App\Models\User;
use Carbon\Carbon;
use Database\Seeders\DemoDemandSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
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

        $this->seed(DemoDemandSeeder::class);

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
