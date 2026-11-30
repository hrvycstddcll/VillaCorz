<?php

namespace Database\Seeders\Concerns;

use App\Models\Booking;
use App\Support\StayPolicy;
use App\Support\StayTime;
use Carbon\CarbonImmutable;

trait AllocatesNonOverlappingStays
{
    /**
     * Windows already held by active bookings, grouped by service id.
     *
     * @return array<int, array<int, array{check_in: CarbonImmutable, blocking_end: CarbonImmutable, kind: string, booking_id: ?int}>>
     */
    protected function occupiedStayWindows(): array
    {
        $windows = [];

        $bookings = Booking::query()
            ->whereIn('status', ['confirmed', 'pending_payment'])
            ->where(function ($query) {
                $query->whereNull('expires_at')
                    ->orWhere('expires_at', '>', now());
            })
            ->with('rooms')
            ->get();

        foreach ($bookings as $booking) {
            $paidDays = (int) ($booking->paid_days ?? $booking->nights ?? 1);

            foreach ($booking->rooms as $room) {
                $this->rememberStayWindow(
                    $windows,
                    (int) $room->service_id,
                    StayTime::toCarbon($booking->check_in),
                    $paidDays,
                    (string) ($room->kind ?? 'room'),
                    (int) $booking->id,
                );
            }
        }

        return $windows;
    }

    /**
     * Move a seeded check-in forward until it no longer overlaps an existing
     * stay on the same service. A private room also respects whole-villa holds.
     *
     * @param  array<int, array<int, array{check_in: CarbonImmutable, blocking_end: CarbonImmutable, kind: string, booking_id: ?int}>>  $windows
     */
    protected function allocateStayWindow(
        int $serviceId,
        mixed $preferredCheckIn,
        int $paidDays,
        array &$windows,
        string $kind = 'room',
        string $direction = 'forward',
    ): CarbonImmutable {
        $checkIn = StayTime::toCarbon($preferredCheckIn);
        $step = $direction === 'backward' ? -1 : 1;

        for ($attempt = 0; $attempt < 400; $attempt++) {
            $blockingEnd = StayPolicy::blockingEndFor($checkIn, $paidDays);
            $free = true;

            foreach (self::relevantWindows($windows, $serviceId, $kind) as $window) {
                if ($checkIn->lt($window['blocking_end']) && $window['check_in']->lt($blockingEnd)) {
                    $free = false;
                    break;
                }
            }

            if ($free) {
                $this->rememberStayWindow($windows, $serviceId, $checkIn, $paidDays, $kind);

                return $checkIn;
            }

            $checkIn = $checkIn->addDays($step);
        }

        return $checkIn;
    }

    /**
     * @param  array<int, array<int, array{check_in: CarbonImmutable, blocking_end: CarbonImmutable, kind: string, booking_id: ?int}>>  $windows
     */
    protected function rememberStayWindow(
        array &$windows,
        int $serviceId,
        CarbonImmutable $checkIn,
        int $paidDays,
        string $kind = 'room',
        ?int $bookingId = null,
    ): void {
        $windows[$serviceId][] = [
            'check_in' => $checkIn->utc(),
            'blocking_end' => StayPolicy::blockingEndFor($checkIn, $paidDays),
            'kind' => $kind,
            'booking_id' => $bookingId,
        ];
    }

    /**
     * @param  array<int, array<int, array{check_in: CarbonImmutable, blocking_end: CarbonImmutable, kind: string, booking_id: ?int}>>  $windows
     * @return array<int, array{check_in: CarbonImmutable, blocking_end: CarbonImmutable, kind: string}>
     */
    private static function relevantWindows(array $windows, int $serviceId, string $kind): array
    {
        $relevant = $windows[$serviceId] ?? [];

        if ($kind === 'room') {
            foreach ($windows as $otherServiceId => $entries) {
                if ($otherServiceId === $serviceId) {
                    continue;
                }

                foreach ($entries as $entry) {
                    if (($entry['kind'] ?? 'room') === 'exclusive') {
                        $relevant[] = $entry;
                    }
                }
            }
        }

        if ($kind === 'exclusive') {
            foreach ($windows as $otherServiceId => $entries) {
                if ($otherServiceId === $serviceId) {
                    continue;
                }

                foreach ($entries as $entry) {
                    if (($entry['kind'] ?? 'room') === 'room') {
                        $relevant[] = $entry;
                    }
                }
            }
        }

        return $relevant;
    }
}
