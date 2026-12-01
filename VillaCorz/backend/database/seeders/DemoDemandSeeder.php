<?php

namespace Database\Seeders;

use App\Models\Booking;
use App\Models\BookingRoom;
use App\Models\Payment;
use App\Models\Service;
use App\Models\User;
use App\Support\StayPolicy;
use App\Support\StayTime;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class DemoDemandSeeder extends Seeder
{
    /**
     * Seed historical demand with weekday, seasonal, holiday, and growth patterns.
     * Safe to run more than once.
     */
    public function run(): void
    {
        DB::transaction(fn () => $this->seedDemandHistory());
    }

    private function seedDemandHistory(): void
    {
        $customers = User::where('email', 'like', '%@demo.villacorz.test')
            ->orderBy('id')
            ->get();

        $services = Service::where('status', 'active')->orderBy('id')->get();
        if ($customers->isEmpty() || $services->isEmpty()) {
            throw new RuntimeException(
                'Demo demand seeding requires at least one demo customer and active service.',
            );
        }

        $this->backdateExistingDemoBookings();
        $this->resetDemandBookings();

        $rooms = $services->where('kind', 'room')->values();
        $pool = $rooms->isNotEmpty() ? $rooms : $services->values();
        $holidays = $this->philippineHolidays();
        $longWeekendDates = $this->longWeekendDateKeys($holidays);

        $start = $this->historyStart();
        $end = $this->revenueEnd();
        $cursor = $start->copy();

        while ($cursor->lte($end)) {
            $date = $cursor->copy();
            $dateKey = $date->toDateString();
            $isAnchorDay = (int) $date->day === 1;
            $count = $this->dailyDemandCount($date, $holidays, $longWeekendDates);
            if ($isAnchorDay || $date->isSameDay($start) || $date->isSameDay($end)) {
                $count = max(1, $count);
            }

            $candidates = [];
            for ($index = 0; $index < $count; $index++) {
                $reference = 'VC-DEMAND-'.$dateKey.'-'.str_pad((string) ($index + 1), 2, '0', STR_PAD_LEFT);

                if (Booking::where('reference', $reference)->exists()) {
                    continue;
                }

                $forceAnchor = $index === 0
                    && ($isAnchorDay || $date->isSameDay($start) || $date->isSameDay($end));
                $service = $forceAnchor
                    ? $pool->sortBy('price')->first()
                    : $pool[crc32($reference) % $pool->count()];
                $remainingDays = $date->diffInDays($end) + 1;
                $paidDays = $forceAnchor
                    ? 1
                    : min(1 + (crc32('paid-days-'.$reference) % 3), max(1, $remainingDays));
                $leadDays = 3 + (crc32('lead-'.$reference) % 46);
                $checkIn = StayTime::parseLocal(
                    $date->toDateString(),
                    StayPolicy::defaultCheckInTime(),
                );
                $checkOut = StayPolicy::checkOutFor($checkIn, $paidDays);
                $hour = 8 + (crc32('hour-'.$reference) % 13);
                $minute = crc32('minute-'.$reference) % 60;
                $createdAt = $forceAnchor
                    ? $date->copy()->setTime($hour, $minute)
                    : $date->copy()->subDays($leadDays)->setTime($hour, $minute);
                if ($createdAt->lt($start)) {
                    $createdAt = $start->copy()->setTime($hour, $minute);
                }
                $customer = $customers[crc32('customer-'.$reference) % $customers->count()];
                $total = $this->bookingTotal($service, $checkIn, $paidDays);

                $candidates[] = [
                    'index' => $index,
                    'reference' => $reference,
                    'service' => $service,
                    'customer' => $customer,
                    'paid_days' => $paidDays,
                    'check_in' => $checkIn,
                    'check_out' => $checkOut,
                    'created_at' => $createdAt,
                    'paid_at' => $createdAt->copy()->addMinutes(10),
                    'total' => $total,
                ];
            }

            $dailyTarget = (float) $pool->avg('price') * 2;
            $bestMask = 0;
            $bestTotal = 0.0;
            $combinationCount = 1 << count($candidates);

            for ($mask = 1; $mask < $combinationCount; $mask++) {
                $candidateTotal = 0.0;
                foreach ($candidates as $candidateIndex => $candidate) {
                    if (($mask & (1 << $candidateIndex)) !== 0) {
                        $candidateTotal += $candidate['total'];
                    }
                }

                if ($candidateTotal <= $dailyTarget && $candidateTotal > $bestTotal) {
                    $bestTotal = $candidateTotal;
                    $bestMask = $mask;
                }
            }

            if ($bestMask === 0 && $candidates !== []) {
                $bestMask = 1;
            }

            foreach ($candidates as $candidateIndex => $candidate) {
                if (($bestMask & (1 << $candidateIndex)) === 0) {
                    continue;
                }

                $reference = $candidate['reference'];
                $service = $candidate['service'];
                $customer = $candidate['customer'];
                $paidDays = $candidate['paid_days'];
                $checkIn = $candidate['check_in'];
                $checkOut = $candidate['check_out'];
                $createdAt = $candidate['created_at'];
                $paidAt = $candidate['paid_at'];
                $total = $candidate['total'];
                $index = $candidate['index'];

                $booking = Booking::create([
                    'user_id' => $customer->id,
                    'reference' => $reference,
                    'contact_name' => trim($customer->firstname.' '.$customer->lastname),
                    'contact_email' => $customer->email,
                    'contact_phone' => null,
                    'check_in' => $checkIn,
                    'check_out' => $checkOut,
                    'paid_days' => $paidDays,
                    'nights' => $paidDays,
                    'adults' => 2,
                    'kids' => 0,
                    'subtotal' => $total,
                    'total' => $total,
                    'currency' => 'PHP',
                    'status' => 'confirmed',
                    'payment_method' => 'GCash',
                    'confirmed_at' => $createdAt->copy()->addMinutes(5),
                    'completed_at' => $checkOut->isPast() ? $checkOut : null,
                    'confirmation_email_sent_at' => $createdAt->copy()->addMinutes(15),
                    'idempotency_key' => 'seed-demand-booking-'.$dateKey.'-'.$index,
                    'request_hash' => hash('sha256', $reference),
                ]);
                $booking->forceFill([
                    'created_at' => $createdAt,
                    'updated_at' => $createdAt,
                ])->saveQuietly();

                BookingRoom::create([
                    'booking_id' => $booking->id,
                    'service_id' => $service->id,
                    'service_name' => $service->name,
                    'kind' => $service->kind,
                    'adults' => 2,
                    'kids' => 0,
                    'weekday_price' => $service->price,
                    'weekend_price' => $service->weekend_price ?? $service->price,
                    'line_total' => $total,
                ]);

                $payment = Payment::create([
                    'booking_id' => $booking->id,
                    'reference' => 'PAY-DEMAND-'.$dateKey.'-'.str_pad((string) ($index + 1), 2, '0', STR_PAD_LEFT),
                    'provider' => 'demo',
                    'method' => 'GCash',
                    'amount' => $total,
                    'currency' => 'PHP',
                    'status' => 'paid',
                    'idempotency_key' => 'seed-demand-payment-'.$dateKey.'-'.$index,
                    'qr_token_hash' => hash('sha256', 'seed-demand-token-'.$dateKey.'-'.$index),
                    'qr_url' => rtrim((string) config('payments.public_url'), '/').'/pay/seed-'.$dateKey.'-'.$index,
                    'qr_expires_at' => $createdAt->copy()->addHour(),
                    'paid_at' => $paidAt,
                ]);
                $payment->forceFill([
                    'created_at' => $createdAt,
                    'updated_at' => $createdAt,
                ])->saveQuietly();
            }

            $cursor->addDay();
        }

        $this->seedAvailabilityBlockers($start, $this->historyEnd(), $services, $customers);
    }

    /**
     * The original demo seeder created its bookings "now", which made all demo
     * demand look like a two-day spike. Move those rows behind their check-in.
     */
    private function backdateExistingDemoBookings(): void
    {
        $bookings = Booking::query()
            ->where('reference', 'like', 'VC-DEMO-%')
            ->with('payments')
            ->get();

        foreach ($bookings as $booking) {
            if ($booking->check_in === null) {
                continue;
            }

            $checkIn = Carbon::parse($booking->check_in);
            $leadDays = 7 + (crc32($booking->reference) % 15);
            $createdAt = $checkIn->copy()->subDays($leadDays)->setTime(10, 0);

            if ($createdAt->isFuture()) {
                continue;
            }

            $paidAt = $createdAt->copy()->addMinutes(10);
            $booking->forceFill([
                'created_at' => $createdAt,
                'updated_at' => $createdAt,
            ])->saveQuietly();

            foreach ($booking->payments as $payment) {
                $payment->forceFill([
                    'created_at' => $createdAt,
                    'updated_at' => $createdAt,
                    'paid_at' => $paidAt,
                ])->saveQuietly();
            }
        }
    }

    private function resetDemandBookings(): void
    {
        $bookingIds = Booking::query()
            ->where('reference', 'like', 'VC-DEMAND-%')
            ->pluck('id');

        if ($bookingIds->isEmpty()) {
            return;
        }

        Payment::query()->whereIn('booking_id', $bookingIds)->delete();
        BookingRoom::query()->whereIn('booking_id', $bookingIds)->delete();
        Booking::query()->whereIn('id', $bookingIds)->delete();
    }

    private function seedAvailabilityBlockers(
        Carbon $start,
        Carbon $end,
        $services,
        $customers,
    ): void {
        $villa = $services->firstWhere('kind', 'exclusive');
        if ($villa === null || $customers->isEmpty()) {
            return;
        }

        $customer = $customers->first();
        $cursor = $start->copy();

        while ($cursor->lte($end)) {
            $date = $cursor->copy();
            $dateKey = $date->toDateString();

            if (! $this->shouldSeedBlocker($date, $end)) {
                $cursor->addDay();

                continue;
            }

            $reference = 'VC-DEMAND-BLOCK-'.$dateKey;
            $paidReference = 'PAY-DEMAND-BLOCK-'.$dateKey;

            if (! Booking::where('reference', $reference)->exists()) {
                $checkIn = StayTime::parseLocal(
                    $dateKey,
                    StayPolicy::defaultCheckInTime(),
                );
                $checkOut = StayPolicy::checkOutFor($checkIn, 1);
                $createdAt = $date->copy()->setTime(9, 0);
                $paidAt = $createdAt->copy()->addMinutes(10);
                $total = $this->bookingTotal($villa, $checkIn, 1);

                $booking = Booking::create([
                    'user_id' => $customer->id,
                    'reference' => $reference,
                    'contact_name' => trim($customer->firstname.' '.$customer->lastname),
                    'contact_email' => $customer->email,
                    'contact_phone' => null,
                    'check_in' => $checkIn,
                    'check_out' => $checkOut,
                    'paid_days' => 1,
                    'nights' => 1,
                    'adults' => 2,
                    'kids' => 0,
                    'subtotal' => $total,
                    'total' => $total,
                    'currency' => 'PHP',
                    'status' => 'confirmed',
                    'payment_method' => 'GCash',
                    'confirmed_at' => $createdAt->copy()->addMinutes(5),
                    'completed_at' => $checkOut->isPast() ? $checkOut : null,
                    'confirmation_email_sent_at' => $createdAt->copy()->addMinutes(15),
                    'idempotency_key' => 'seed-demand-block-booking-'.$dateKey,
                    'request_hash' => hash('sha256', $reference),
                ]);
                $booking->forceFill([
                    'created_at' => $createdAt,
                    'updated_at' => $createdAt,
                ])->saveQuietly();

                BookingRoom::create([
                    'booking_id' => $booking->id,
                    'service_id' => $villa->id,
                    'service_name' => $villa->name,
                    'kind' => $villa->kind,
                    'adults' => 2,
                    'kids' => 0,
                    'weekday_price' => $villa->price,
                    'weekend_price' => $villa->weekend_price ?? $villa->price,
                    'line_total' => $total,
                ]);

                $payment = Payment::create([
                    'booking_id' => $booking->id,
                    'reference' => $paidReference,
                    'provider' => 'demo',
                    'method' => 'GCash',
                    'amount' => $total,
                    'currency' => 'PHP',
                    'status' => 'paid',
                    'idempotency_key' => 'seed-demand-block-payment-'.$dateKey,
                    'qr_token_hash' => hash('sha256', 'seed-demand-block-token-'.$dateKey),
                    'qr_url' => rtrim((string) config('payments.public_url'), '/').'/pay/block-'.$dateKey,
                    'qr_expires_at' => $createdAt->copy()->addHour(),
                    'paid_at' => $paidAt,
                ]);
                $payment->forceFill([
                    'created_at' => $createdAt,
                    'updated_at' => $createdAt,
                ])->saveQuietly();
            }

            $cursor->addDay();
        }
    }

    private function shouldSeedBlocker(Carbon $date, Carbon $end): bool
    {
        if ($date->isSameDay($end)) {
            return true;
        }

        $cadence = $date->month === 12 ? 7 : 45;

        return crc32('villa-block-'.$date->toDateString()) % $cadence === 0;
    }

    private function historyStart(): Carbon
    {
        return Carbon::parse('2025-01-01', StayTime::TIMEZONE)->startOfDay();
    }

    private function historyEnd(): Carbon
    {
        return Carbon::parse('2026-12-31', StayTime::TIMEZONE)->startOfDay();
    }

    /**
     * Generate a deterministic daily booking count from calendar demand signals.
     *
     * @param  array<string, string>  $holidays
     * @param  array<string, true>  $longWeekendDates
     */
    private function dailyDemandCount(
        Carbon $date,
        array $holidays,
        array $longWeekendDates,
    ): int {
        $weekdayBaseline = [
            0 => 1.0,
            1 => 0.55,
            2 => 0.55,
            3 => 0.55,
            4 => 0.55,
            5 => 0.95,
            6 => 1.35,
        ];
        $seasonalFactors = [
            1 => 0.86,
            2 => 0.90,
            3 => 1.0,
            4 => 1.25,
            5 => 1.22,
            6 => 0.90,
            7 => 0.82,
            8 => 0.78,
            9 => 0.75,
            10 => 0.90,
            11 => 1.15,
            12 => 1.35,
        ];
        $dateKey = $date->toDateString();
        $monthOffset = max(0, (($date->year - 2025) * 12) + $date->month - 1);
        $growthFactor = 1 + ($monthOffset * 0.015);
        $expectedCount = ($weekdayBaseline[$date->dayOfWeek] ?? 0.55)
            * $seasonalFactors[$date->month]
            * $growthFactor;

        if (isset($holidays[$dateKey])) {
            $expectedCount += 0.35;
        }
        if (isset($longWeekendDates[$dateKey])) {
            $expectedCount += 0.15;
        }

        $noise = ((crc32('demand-noise-'.$dateKey) % 1000) / 1000 - 0.5) * 0.4;
        $sampledCount = max(0, $expectedCount + $noise);
        $count = (int) floor($sampledCount);
        $roundingValue = (crc32('demand-rounding-'.$dateKey) % 1000) / 1000;
        if ($roundingValue < ($sampledCount - $count)) {
            $count++;
        }

        return min(3, $count);
    }

    private function revenueEnd(): Carbon
    {
        return $this->historyEnd();
    }

    private function bookingTotal(Service $service, mixed $checkIn, int $paidDays): float
    {
        $weekdayPrice = (float) $service->price;
        $weekendPrice = (float) ($service->weekend_price ?? $service->price);
        $total = 0.0;

        foreach (StayPolicy::windows($checkIn, $paidDays) as $window) {
            $total += $window['is_weekend'] ? $weekendPrice : $weekdayPrice;
        }

        return round($total, 2);
    }

    /**
     * @return array<string, string>
     */
    private function philippineHolidays(): array
    {
        $holidays = [];

        foreach ([2025, 2026, 2027] as $year) {
            $holidays["{$year}-01-01"] = "New Year's Day";
            $holidays["{$year}-04-09"] = 'Araw ng Kagitingan';
            $holidays["{$year}-05-01"] = 'Labor Day';
            $holidays["{$year}-06-12"] = 'Independence Day';
            $holidays["{$year}-08-21"] = 'Ninoy Aquino Day';
            $holidays["{$year}-08-31"] = 'National Heroes Day';
            $holidays["{$year}-11-30"] = 'Bonifacio Day';
            $holidays["{$year}-12-25"] = 'Christmas Day';
            $holidays["{$year}-12-30"] = 'Rizal Day';
            $holidays["{$year}-12-31"] = "New Year's Eve";

            $easter = $this->easterDate($year);
            $holidays[$easter->copy()->subDays(3)->toDateString()] = 'Maundy Thursday';
            $holidays[$easter->copy()->subDays(2)->toDateString()] = 'Good Friday';
        }

        return $holidays;
    }

    /**
     * @param  array<string, string>  $holidays
     * @return array<string, true>
     */
    private function longWeekendDateKeys(array $holidays): array
    {
        $dates = [];
        foreach (array_keys($holidays) as $holidayKey) {
            $holiday = Carbon::parse($holidayKey)->startOfDay();
            $weekday = $holiday->dayOfWeekIso;

            if ($weekday === 1) {
                $start = $holiday->copy()->subDays(2);
                $end = $holiday;
            } elseif ($weekday === 2) {
                $start = $holiday->copy()->subDays(3);
                $end = $holiday;
            } elseif ($weekday === 4) {
                $start = $holiday;
                $end = $holiday->copy()->addDays(3);
            } elseif ($weekday === 5) {
                $start = $holiday;
                $end = $holiday->copy()->addDays(2);
            } else {
                continue;
            }

            for ($date = $start->copy(); $date->lte($end); $date->addDay()) {
                $dates[$date->toDateString()] = true;
            }
        }

        return $dates;
    }

    private function easterDate(int $year): Carbon
    {
        $a = $year % 19;
        $b = intdiv($year, 100);
        $c = $year % 100;
        $d = intdiv($b, 4);
        $e = $b % 4;
        $f = intdiv($b + 8, 25);
        $g = intdiv($b - $f + 1, 3);
        $h = (19 * $a + $b - $d - $g + 15) % 30;
        $i = intdiv($c, 4);
        $k = $c % 4;
        $l = (32 + 2 * $e + 2 * $i - $h - $k) % 7;
        $m = intdiv($a + 11 * $h + 22 * $l, 451);
        $month = intdiv($h + $l - 7 * $m + 114, 31);
        $day = (($h + $l - 7 * $m + 114) % 31) + 1;

        return Carbon::createFromDate($year, $month, $day)->startOfDay();
    }
}
