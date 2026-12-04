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
use Illuminate\Support\Facades\DB;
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

    private const SCHEDULE_DAYS = [3, 9, 15, 21, 27];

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
        $occupied = Payment::query()
            ->where('status', 'paid')
            ->whereNotNull('paid_at')
            ->whereDate('paid_at', '>=', self::START_DATE)
            ->whereDate('paid_at', '<=', self::END_DATE)
            ->selectRaw('DATE(paid_at) as paid_date')
            ->distinct()
            ->pluck('paid_date')
            ->map(fn ($date) => (string) $date)
            ->all();
        $occupied = array_fill_keys($occupied, true);
        $planned = [];

        for ($year = self::START_YEAR; $year <= self::END_YEAR; $year++) {
            for ($month = 1; $month <= self::MONTHS_PER_YEAR; $month++) {
                foreach (self::SCHEDULE_DAYS as $slot => $day) {
                    $date = sprintf('%04d-%02d-%02d', $year, $month, $day);

                    if (isset($occupied[$date])) {
                        continue;
                    }

                    $planned[] = [
                        'date' => $date,
                        'year' => $year,
                        'month' => $month,
                        'slot' => $slot + 1,
                    ];
                    $occupied[$date] = true;
                }
            }
        }

        return $planned;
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
            $lastDay = Carbon::parse(self::END_DATE, StayTime::TIMEZONE);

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

                $service = $services[crc32('service-'.$date) % $services->count()];
                $customer = $customers[crc32('customer-'.$date) % $customers->count()];
                $paidAt = Carbon::createFromFormat(
                    'Y-m-d H:i',
                    $date.' '.sprintf('%02d:%02d', 10 + $plan['slot'], ($plan['slot'] * 7) % 60),
                    StayTime::TIMEZONE,
                );
                $createdAt = $paidAt->copy()->subDays(2 + (crc32('lead-'.$date) % 12));
                $paidDays = 1 + (crc32('stay-'.$date) % 4);
                $preferredCheckIn = StayTime::parseLocal(
                    $paidAt->copy()->addDays(2 + (crc32('checkin-'.$date) % 20))->toDateString(),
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
                    'idempotency_key' => 'presentation-baseline-booking-'.$date,
                    'request_hash' => hash('sha256', 'presentation-revenue|'.$date),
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
                $qrToken = substr(hash('sha256', 'payment-token|'.$date), 0, 40);
                $payment = Payment::create([
                    'booking_id' => $booking->id,
                    'reference' => $paymentReference,
                    'provider' => 'manual',
                    'method' => $this->paymentMethod($plan['slot']),
                    'amount' => $total,
                    'currency' => 'PHP',
                    'status' => 'paid',
                    'idempotency_key' => self::PAYMENT_IDEMPOTENCY_PREFIX.$date,
                    'qr_token_hash' => hash('sha256', $qrToken),
                    'qr_url' => rtrim((string) config('payments.public_url'), '/').'/pay/'.$qrToken,
                    'qr_expires_at' => $createdAt->copy()->addHour(),
                    'paid_at' => $paidAt,
                    'metadata' => [
                        'seed_type' => 'presentation',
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

    private function assertExistingSeedIsComplete(string $reference, string $date): void
    {
        $booking = Booking::query()->where('reference', $reference)->firstOrFail();
        $hasRoom = BookingRoom::query()->where('booking_id', $booking->id)->exists();
        $payment = Payment::query()
            ->where('booking_id', $booking->id)
            ->where('idempotency_key', self::PAYMENT_IDEMPOTENCY_PREFIX.$date)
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
        return 'VC-REV-'.strtoupper(substr(hash('sha256', 'booking|'.$date), 0, 12));
    }

    private function paymentReference(string $date): string
    {
        return 'PAY-'.strtoupper(substr(hash('sha256', 'payment|'.$date), 0, 12));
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
