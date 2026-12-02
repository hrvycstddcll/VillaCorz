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
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class PresentationRevenue2026Seeder extends Seeder
{
    use AllocatesNonOverlappingStays;

    public const REFERENCE_PREFIX = 'VC-PRES26-';

    public const TRANSACTIONS_PER_MONTH = 5;

    public function run(): void
    {
        $customers = User::query()
            ->where('role', 'customer')
            ->where('email', 'like', '%@demo.villacorz.test')
            ->orderBy('id')
            ->get();
        $services = Service::query()
            ->where('kind', 'room')
            ->where('status', 'active')
            ->orderBy('id')
            ->get();

        if ($customers->isEmpty() || $services->isEmpty()) {
            throw new RuntimeException(
                'Presentation seeding requires demo customers and at least one active room.',
            );
        }

        DB::transaction(function () use ($customers, $services): void {
            $occupied = $this->occupiedStayWindows();
            $lastDay = Carbon::parse('2026-12-31', StayTime::TIMEZONE);

            for ($month = 1; $month <= 12; $month++) {
                for ($slot = 1; $slot <= self::TRANSACTIONS_PER_MONTH; $slot++) {
                    $reference = sprintf('%s2026-%02d-%02d-%02d', self::REFERENCE_PREFIX, $month, $slot, $slot);

                    if (Booking::query()->where('reference', $reference)->exists()) {
                        $this->assertExistingSeedIsComplete($reference);

                        continue;
                    }

                    $service = $services[crc32('service-'.$reference) % $services->count()];
                    $customer = $customers[crc32('customer-'.$reference) % $customers->count()];
                    $day = min(3 + (($slot - 1) * 6), (int) Carbon::create(2026, $month, 1)->daysInMonth);
                    $paidAt = Carbon::create(2026, $month, $day, 10 + $slot, $slot * 7, 0, StayTime::TIMEZONE);
                    $createdAt = $paidAt->copy()->subDays(2 + (crc32('lead-'.$reference) % 12));
                    $paidDays = 1 + (crc32('stay-'.$reference) % 4);
                    $preferredCheckIn = StayTime::parseLocal(
                        $paidAt->copy()->addDays(2 + (crc32('checkin-'.$reference) % 20))->toDateString(),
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
                        'contact_name' => '[DEMO] '.trim($customer->firstname.' '.$customer->lastname),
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
                        'completed_at' => $checkOut->lte($lastDay) ? $checkOut : null,
                        'confirmation_email_sent_at' => $createdAt->copy()->addMinutes(15),
                        'idempotency_key' => 'presentation-2026-booking-'.$month.'-'.$slot,
                        'request_hash' => hash('sha256', $reference),
                    ]);
                    $booking->forceFill([
                        'created_at' => $createdAt,
                        'updated_at' => $createdAt,
                    ])->saveQuietly();

                    BookingRoom::create([
                        'booking_id' => $booking->id,
                        'service_id' => $service->id,
                        'service_name' => '[DEMO] '.$service->name,
                        'kind' => $service->kind,
                        'adults' => 2,
                        'kids' => 0,
                        'weekday_price' => $service->price,
                        'weekend_price' => $service->weekend_price ?? $service->price,
                        'line_total' => $total,
                    ]);

                    $paymentReference = 'PAY-PRES26-'.sprintf('%02d-%02d', $month, $slot);
                    $payment = Payment::create([
                        'booking_id' => $booking->id,
                        'reference' => $paymentReference,
                        'provider' => 'demo',
                        'method' => 'GCash',
                        'amount' => $total,
                        'currency' => 'PHP',
                        'status' => 'paid',
                        'idempotency_key' => 'presentation-2026-payment-'.$month.'-'.$slot,
                        'qr_token_hash' => hash('sha256', 'presentation-2026-'.$reference),
                        'qr_url' => rtrim((string) config('payments.public_url'), '/').'/pay/presentation-2026-'.$reference,
                        'qr_expires_at' => $createdAt->copy()->addHour(),
                        'paid_at' => $paidAt,
                        'metadata' => [
                            'seed_type' => 'presentation',
                            'seed_year' => 2026,
                        ],
                    ]);
                    $payment->forceFill([
                        'created_at' => $createdAt,
                        'updated_at' => $paidAt,
                    ])->saveQuietly();
                }
            }
        });
    }

    private function assertExistingSeedIsComplete(string $reference): void
    {
        $booking = Booking::query()->where('reference', $reference)->firstOrFail();
        $hasRoom = BookingRoom::query()->where('booking_id', $booking->id)->exists();
        $hasPayment = Payment::query()
            ->where('booking_id', $booking->id)
            ->where('idempotency_key', 'like', 'presentation-2026-payment-%')
            ->exists();

        if (! $hasRoom || ! $hasPayment) {
            throw new RuntimeException(
                "Existing presentation record {$reference} is incomplete; no data was changed.",
            );
        }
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
