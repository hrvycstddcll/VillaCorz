<?php

namespace Database\Seeders;

use App\Models\Booking;
use App\Models\BookingRoom;
use App\Models\Payment;
use App\Models\Service;
use App\Models\User;
use App\Support\StayPolicy;
use App\Support\StayTime;
use Database\Seeders\Concerns\AllocatesNonOverlappingStays;
use Database\Seeders\Concerns\SeedsRealisticDemoData;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;
use RuntimeException;

class PresentationRevenueBaselineSeeder extends Seeder
{
    use AllocatesNonOverlappingStays;
    use SeedsRealisticDemoData;

    public const TRANSACTIONS_PER_MONTH = 5;

    public const START_YEAR = 2025;

    public const END_YEAR = 2026;

    public const MONTHS_PER_YEAR = 12;

    public const START_DATE = '2025-01-01';

    public const END_DATE = '2026-12-31';

    public const PAYMENT_IDEMPOTENCY_PREFIX = 'presentation-baseline-payment-';

    public const BOOKING_IDEMPOTENCY_PREFIX = 'presentation-baseline-booking-';

    public const REALISTIC_PAYMENT_IDEMPOTENCY_PREFIX = 'presentation-realistic-payment-';

    public const REALISTIC_BOOKING_IDEMPOTENCY_PREFIX = 'presentation-realistic-booking-';

    public const BOOKING_REFERENCE_PREFIX = 'VC-REV-';

    public const PAYMENT_REFERENCE_PREFIX = 'PAY-';

    public const REALISTIC_BOOKING_REFERENCE_PREFIX = 'VC-DEF-';

    public const REALISTIC_PAYMENT_REFERENCE_PREFIX = 'PAY-DEF-';

    private const SCHEDULE_DAYS = [3, 9, 15, 21, 27];

    private const REALISTIC_MONTHLY_TRANSACTIONS = [
        1 => 7,
        2 => 8,
        3 => 9,
        4 => 11,
        5 => 12,
        6 => 10,
        7 => 11,
        8 => 9,
        9 => 8,
        10 => 9,
        11 => 10,
        12 => 13,
    ];

    private string $startDate = self::START_DATE;

    private string $endDate = self::END_DATE;

    private string $variant = 'baseline';

    public function forRange(string $startDate, string $endDate): self
    {
        $start = $this->parseDate($startDate);
        $end = $this->parseDate($endDate);

        if ($start->gt($end)) {
            throw new InvalidArgumentException('The start date must be before or equal to the end date.');
        }

        $this->startDate = $start->toDateString();
        $this->endDate = $end->toDateString();

        return $this;
    }

    public function withVariant(string $variant): self
    {
        if (! in_array($variant, ['baseline', 'realistic'], true)) {
            throw new InvalidArgumentException('Unsupported presentation revenue variant.');
        }

        $this->variant = $variant;

        return $this;
    }

    public function startDate(): string
    {
        return $this->startDate;
    }

    public function endDate(): string
    {
        return $this->endDate;
    }

    public function variantName(): string
    {
        return $this->variant;
    }

    public function paymentIdempotencyPrefix(): string
    {
        return $this->variant === 'realistic'
            ? self::REALISTIC_PAYMENT_IDEMPOTENCY_PREFIX
            : self::PAYMENT_IDEMPOTENCY_PREFIX;
    }

    public function bookingIdempotencyPrefix(): string
    {
        return $this->variant === 'realistic'
            ? self::REALISTIC_BOOKING_IDEMPOTENCY_PREFIX
            : self::BOOKING_IDEMPOTENCY_PREFIX;
    }

    public function bookingReferencePrefix(): string
    {
        return $this->variant === 'realistic'
            ? self::REALISTIC_BOOKING_REFERENCE_PREFIX
            : self::BOOKING_REFERENCE_PREFIX;
    }

    public function paymentReferencePrefix(): string
    {
        return $this->variant === 'realistic'
            ? self::REALISTIC_PAYMENT_REFERENCE_PREFIX
            : self::PAYMENT_REFERENCE_PREFIX;
    }

    /**
     * @return list<string>
     */
    public function customerEmails(): array
    {
        return array_column($this->realisticCustomers(), 2);
    }

    /**
     * @return list<array{date: string, year: int, month: int, slot: int}>
     */
    public function plannedDates(): array
    {
        $occupied = $this->paidDatesInRange();
        $planned = [];

        foreach ($this->monthsInRange() as [$year, $month]) {
            $limit = $this->transactionsForMonth($year, $month);
            $slot = 0;

            foreach (array_slice($this->candidateDays($year, $month), 0, $limit) as $day) {
                $date = sprintf('%04d-%02d-%02d', $year, $month, $day);

                if ($date < $this->startDate || $date > $this->endDate) {
                    continue;
                }

                if (isset($occupied[$date])) {
                    continue;
                }

                $slot++;
                $planned[] = [
                    'date' => $date,
                    'year' => $year,
                    'month' => $month,
                    'slot' => $slot,
                ];
            }
        }

        return $planned;
    }

    /**
     * @return array{bookings: int, payments: int}
     */
    public function baselineRowsInRange(): array
    {
        $bookingIds = $this->baselineBookingIdsInRange();

        return [
            'bookings' => $bookingIds->count(),
            'payments' => Payment::query()
                ->whereIn('booking_id', $bookingIds)
                ->where('idempotency_key', 'like', self::PAYMENT_IDEMPOTENCY_PREFIX.'%')
                ->count(),
        ];
    }

    /**
     * @return array{bookings: int, payments: int}
     */
    public function deleteBaselineInRange(): array
    {
        $counts = $this->baselineRowsInRange();
        $bookingIds = $this->baselineBookingIdsInRange();

        if ($bookingIds->isNotEmpty()) {
            Booking::query()->whereIn('id', $bookingIds)->delete();
        }

        Payment::query()
            ->where('idempotency_key', 'like', self::PAYMENT_IDEMPOTENCY_PREFIX.'%')
            ->whereDate('paid_at', '>=', $this->startDate)
            ->whereDate('paid_at', '<=', $this->endDate)
            ->delete();

        return $counts;
    }

    public function run(): void
    {
        $customers = User::query()
            ->where('role', 'customer')
            ->whereIn('email', $this->customerEmails())
            ->orderBy('id')
            ->get();
        $services = Service::query()
            ->where('kind', 'room')
            ->where('status', 'active')
            ->orderBy('id')
            ->get();

        if ($customers->isEmpty() || $services->isEmpty()) {
            throw new RuntimeException(
                'Presentation seeding requires realistic customers and at least one active room.',
            );
        }

        DB::transaction(function () use ($customers, $services): void {
            $occupied = $this->occupiedStayWindows();
            $lastDay = Carbon::parse($this->endDate, StayTime::TIMEZONE);

            foreach ($this->plannedDates() as $plan) {
                $date = $plan['date'];

                if (Payment::query()
                    ->where('status', 'paid')
                    ->whereDate('paid_at', $date)
                    ->exists()) {
                    continue;
                }

                $reference = $this->bookingReference($date);

                if (Booking::query()->where('reference', $reference)->exists()) {
                    $this->assertExistingSeedIsComplete($reference, $date);

                    continue;
                }

                $service = $services[crc32($this->hashSalt().'service-'.$date) % $services->count()];
                $customer = $customers[crc32($this->hashSalt().'customer-'.$date) % $customers->count()];
                $paidHour = $this->variant === 'realistic'
                    ? 9 + (($plan['slot'] - 1) % 10)
                    : 10 + $plan['slot'];
                $paidAt = Carbon::createFromFormat(
                    'Y-m-d H:i',
                    $date.' '.sprintf('%02d:%02d', $paidHour, ($plan['slot'] * 7) % 60),
                    StayTime::TIMEZONE,
                );
                $createdAt = $paidAt->copy()->subDays(2 + (crc32($this->hashSalt().'lead-'.$date) % 12));
                $paidDays = 1 + (crc32($this->hashSalt().'stay-'.$date) % ($this->variant === 'realistic' ? 5 : 4));
                $preferredCheckIn = StayTime::parseLocal(
                    $paidAt->copy()->addDays(2 + (crc32($this->hashSalt().'checkin-'.$date) % 20))->toDateString(),
                    StayPolicy::defaultCheckInTime(),
                );
                $checkIn = $this->allocateStayWindow(
                    (int) $service->id,
                    $preferredCheckIn,
                    $paidDays,
                    $occupied,
                    (string) $service->kind,
                );
                $checkOut = StayPolicy::checkOutFor($checkIn, $paidDays);
                $total = $this->bookingTotal($service, $checkIn, $paidDays);
                $booking = Booking::create([
                    'user_id' => $customer->id,
                    'reference' => $reference,
                    'contact_name' => trim($customer->firstname.' '.$customer->lastname),
                    'contact_email' => $customer->email,
                    'contact_phone' => $customer->phone_number,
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
                    'payment_method' => $this->paymentMethod($plan['slot']),
                    'confirmed_at' => $createdAt->copy()->addMinutes(5),
                    'completed_at' => $checkOut->lte($lastDay) ? $checkOut : null,
                    'confirmation_email_sent_at' => $createdAt->copy()->addMinutes(15),
                    'idempotency_key' => $this->bookingIdempotencyPrefix().$date,
                    'request_hash' => hash('sha256', $this->hashSalt().'presentation-revenue|'.$date),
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

                $paymentReference = $this->paymentReference($date);
                $qrToken = substr(hash('sha256', $this->hashSalt().'payment-token|'.$date), 0, 40);
                $payment = Payment::create([
                    'booking_id' => $booking->id,
                    'reference' => $paymentReference,
                    'provider' => 'manual',
                    'method' => $this->paymentMethod($plan['slot']),
                    'amount' => $total,
                    'currency' => 'PHP',
                    'status' => 'paid',
                    'idempotency_key' => $this->paymentIdempotencyPrefix().$date,
                    'qr_token_hash' => hash('sha256', $qrToken),
                    'qr_url' => rtrim((string) config('payments.public_url'), '/').'/pay/'.$qrToken,
                    'qr_expires_at' => $createdAt->copy()->addHour(),
                    'paid_at' => $paidAt,
                    'metadata' => [
                        'seed_type' => 'presentation',
                        'seed_variant' => $this->variant,
                        'seed_date' => $date,
                        'seed_year' => $plan['year'],
                    ],
                ]);
                $payment->forceFill([
                    'created_at' => $createdAt,
                    'updated_at' => $paidAt,
                ])->saveQuietly();
            }
        });
    }

    /**
     * @return array<string, true>
     */
    private function paidDatesInRange(): array
    {
        $occupied = Payment::query()
            ->where('status', 'paid')
            ->whereNotNull('paid_at')
            ->whereDate('paid_at', '>=', $this->startDate)
            ->whereDate('paid_at', '<=', $this->endDate)
            ->selectRaw('DATE(paid_at) as paid_date')
            ->distinct()
            ->pluck('paid_date')
            ->map(fn ($date) => (string) $date)
            ->all();

        return array_fill_keys($occupied, true);
    }

    /**
     * @return list<array{0: int, 1: int}>
     */
    private function monthsInRange(): array
    {
        $cursor = Carbon::parse($this->startDate, StayTime::TIMEZONE)->startOfMonth();
        $end = Carbon::parse($this->endDate, StayTime::TIMEZONE)->startOfMonth();
        $months = [];

        while ($cursor->lte($end)) {
            $months[] = [(int) $cursor->year, (int) $cursor->month];
            $cursor->addMonth();
        }

        return $months;
    }

    /**
     * @return list<int>
     */
    private function candidateDays(int $year, int $month): array
    {
        if ($this->variant === 'baseline') {
            return self::SCHEDULE_DAYS;
        }

        $days = range(1, Carbon::create($year, $month, 1, 0, 0, 0, StayTime::TIMEZONE)->daysInMonth);

        usort($days, function (int $left, int $right) use ($year, $month): int {
            $leftHash = crc32('realistic-day|'.$year.'-'.$month.'|'.$left);
            $rightHash = crc32('realistic-day|'.$year.'-'.$month.'|'.$right);

            return $leftHash === $rightHash ? $left <=> $right : $leftHash <=> $rightHash;
        });

        return $days;
    }

    private function transactionsForMonth(int $year, int $month): int
    {
        if ($this->variant === 'baseline') {
            return self::TRANSACTIONS_PER_MONTH;
        }

        $base = self::REALISTIC_MONTHLY_TRANSACTIONS[$month] ?? 8;

        return $base + max(0, $year - self::START_YEAR);
    }

    private function hashSalt(): string
    {
        return $this->variant === 'realistic' ? 'realistic-v1|' : '';
    }

    private function parseDate(string $date): Carbon
    {
        $parsed = Carbon::createFromFormat('!Y-m-d', $date, StayTime::TIMEZONE);

        if (! $parsed instanceof Carbon || $parsed->format('Y-m-d') !== $date) {
            throw new InvalidArgumentException('Dates must use the Y-m-d format.');
        }

        return $parsed;
    }

    /**
     * @return Collection<int, int>
     */
    private function baselineBookingIdsInRange(): Collection
    {
        $bookingIds = Booking::query()
            ->where('idempotency_key', 'like', self::BOOKING_IDEMPOTENCY_PREFIX.'%')
            ->get(['id', 'idempotency_key'])
            ->filter(function (Booking $booking): bool {
                $date = substr((string) $booking->idempotency_key, strlen(self::BOOKING_IDEMPOTENCY_PREFIX));

                return $this->isDateInRange($date);
            })
            ->pluck('id');

        $paymentBookingIds = Payment::query()
            ->where('idempotency_key', 'like', self::PAYMENT_IDEMPOTENCY_PREFIX.'%')
            ->whereNotNull('paid_at')
            ->whereDate('paid_at', '>=', $this->startDate)
            ->whereDate('paid_at', '<=', $this->endDate)
            ->pluck('booking_id');

        return $bookingIds
            ->merge($paymentBookingIds)
            ->filter()
            ->unique()
            ->values();
    }

    private function isDateInRange(string $date): bool
    {
        return preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) === 1
            && $date >= $this->startDate
            && $date <= $this->endDate;
    }

    private function assertExistingSeedIsComplete(string $reference, string $date): void
    {
        $booking = Booking::query()->where('reference', $reference)->firstOrFail();
        $hasRoom = BookingRoom::query()->where('booking_id', $booking->id)->exists();
        $payment = Payment::query()
            ->where('booking_id', $booking->id)
            ->where('idempotency_key', $this->paymentIdempotencyPrefix().$date)
            ->where('status', 'paid')
            ->first();

        if (! $hasRoom || $payment?->paid_at?->toDateString() !== $date) {
            throw new RuntimeException(
                "Existing presentation record {$reference} is incomplete or inconsistent; no data was changed.",
            );
        }
    }

    private function bookingReference(string $date): string
    {
        return $this->bookingReferencePrefix().strtoupper(substr(hash('sha256', $this->hashSalt().'booking|'.$date), 0, 12));
    }

    private function paymentReference(string $date): string
    {
        return $this->paymentReferencePrefix().strtoupper(substr(hash('sha256', $this->hashSalt().'payment|'.$date), 0, 12));
    }

    private function paymentMethod(int $slot): string
    {
        $methods = ['GCash', 'Maya', 'PayPal'];

        return $methods[($slot - 1) % count($methods)];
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
}
