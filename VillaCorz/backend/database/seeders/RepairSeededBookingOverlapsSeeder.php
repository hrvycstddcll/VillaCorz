<?php

namespace Database\Seeders;

use App\Models\Booking;
use App\Support\StayPolicy;
use App\Support\StayTime;
use Database\Seeders\Concerns\AllocatesNonOverlappingStays;
use Illuminate\Database\Seeder;

/**
 * One-off repair for demo data created before active holds were enforced.
 *
 * Only seeded references are moved. Customer-created bookings and their
 * payments are never modified, and review links follow the booking id.
 */
class RepairSeededBookingOverlapsSeeder extends Seeder
{
    use AllocatesNonOverlappingStays;

    private const PREFIXES = [
        'VC-REVIEW-%',
        'VC-DEMO-%',
        'VC-DEMAND-%',
    ];

    public function run(): void
    {
        $seeded = Booking::query()
            ->whereIn('status', ['confirmed', 'pending_payment'])
            ->where(function ($query) {
                foreach (self::PREFIXES as $prefix) {
                    $query->orWhere('reference', 'like', $prefix);
                }
            })
            ->with(['rooms', 'payments'])
            ->orderBy('id')
            ->get();

        if ($seeded->isEmpty()) {
            $this->command?->info('No seeded overlapping bookings to repair.');

            return;
        }

        $occupied = $this->occupiedStayWindows();
        $seededIds = $seeded->pluck('id')->all();

        // Keep genuine customer holds in place, but let the seeded bookings be
        // re-allocated rather than blocking themselves.
        foreach ($occupied as $serviceId => $windows) {
            $occupied[$serviceId] = array_values(array_filter(
                $windows,
                fn (array $window) => ! in_array($window['booking_id'], $seededIds, true),
            ));
        }

        $moved = 0;

        foreach ($seeded as $booking) {
            $room = $booking->rooms->first();

            if (! $room || $booking->check_in === null) {
                continue;
            }

            $paidDays = (int) ($booking->paid_days ?? $booking->nights ?? 1);
            $originalCheckIn = StayTime::toCarbon($booking->check_in);
            $checkIn = $this->allocateStayWindow(
                (int) $room->service_id,
                $originalCheckIn,
                $paidDays,
                $occupied,
                (string) ($room->kind ?? 'room'),
                $originalCheckIn->isPast() ? 'backward' : 'forward',
            );

            if (! $checkIn->equalTo($originalCheckIn)) {
                $checkOut = StayPolicy::checkOutFor($checkIn, $paidDays);

                $booking->forceFill([
                    'check_in' => $checkIn,
                    'check_out' => $checkOut,
                    'completed_at' => $checkOut->isPast() ? $checkOut : null,
                ])->saveQuietly();

                foreach ($booking->payments as $payment) {
                    $metadata = $payment->metadata ?? [];
                    $metadata['check_in'] = $checkIn->toIso8601String();
                    $metadata['check_out'] = $checkOut->toIso8601String();

                    $payment->forceFill(['metadata' => $metadata])->saveQuietly();
                }

                $moved++;
            }
        }

        $this->command?->info("Repaired {$moved} seeded booking overlap(s).");
    }
}
