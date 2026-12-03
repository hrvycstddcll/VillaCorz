<?php

namespace Database\Seeders;

use App\Models\Activity;
use App\Models\Booking;
use App\Models\BookingAddOn;
use App\Models\BookingRoom;
use App\Models\Payment;
use App\Models\PaymentEvent;
use App\Models\Service;
use App\Models\User;
use App\Support\StayPolicy;
use Database\Seeders\Concerns\AllocatesNonOverlappingStays;
use Database\Seeders\Concerns\SeedsRealisticDemoData;
use Illuminate\Database\Seeder;

class DemoCustomerSeeder extends Seeder
{
    use AllocatesNonOverlappingStays;
    use SeedsRealisticDemoData;

    public function run(): void
    {
        $customers = $this->seedCustomers();
        $services = Service::where('status', 'active')->orderBy('id')->get();
        $rooms = $services->where('kind', 'room')->values();
        $villa = $services->firstWhere('kind', 'exclusive');
        $activities = Activity::where('is_active', true)->orderBy('id')->get();
        if ($rooms->isEmpty()) return;

        $occupied = $this->occupiedStayWindows();
        $this->seedHistoricalStays($customers, $rooms, $villa, $activities, $occupied);
        $this->seedUpcomingStays($customers, $rooms, $villa, $activities, $occupied);
        $this->seedHaydeeStay($rooms->first(), $activities);
    }

    private function seedCustomers(): array
    {
        $result = [];
        foreach ($this->realisticCustomers() as [$first, $last, $email, $phone]) {
            $user = User::updateOrCreate(['email' => $email], [
                'firstname' => $first, 'lastname' => $last, 'password' => bcrypt('password'), 'role' => 'customer',
                'email_verified_at' => now()->subDays(120), 'phone_number' => $phone,
            ]);
            $result[] = $user;
        }
        return $result;
    }

    private function seedHistoricalStays(array $customers, $rooms, $villa, $activities, array &$occupied): void
    {
        $plans = [];
        foreach ($customers as $i => $customer) {
            $service = $rooms[$i % $rooms->count()];
            $plans[] = ['customer' => $customer, 'service' => $service, 'daysAgo' => 45 + ($i * 6), 'paidDays' => ($i % 3) + 1, 'adults' => 2 + ($i % 3), 'kids' => $i % 2, 'addon' => $i % 2 === 0 && $activities->isNotEmpty()];
            if ($i < 4) {
                $plans[] = ['customer' => $customer, 'service' => $rooms[($i + 2) % $rooms->count()], 'daysAgo' => 20 + ($i * 4), 'paidDays' => 1 + ($i % 2), 'adults' => 2, 'kids' => 0, 'addon' => false];
            }
        }
        if ($villa) {
            foreach (array_slice($customers, 0, 4) as $i => $customer) {
                $plans[] = ['customer' => $customer, 'service' => $villa, 'daysAgo' => 30 + ($i * 10), 'paidDays' => 2, 'adults' => 12 + ($i * 2), 'kids' => 2, 'addon' => $activities->isNotEmpty()];
            }
        }

        foreach ($plans as $idx => $plan) {
            $service = $plan['service'];
            $paidDays = $plan['paidDays'];
            $checkIn = $this->allocateStayWindow($service->id, $this->stayCheckIn(now()->subDays($plan['daysAgo'])->toDateString(), '14:00'), $paidDays, $occupied, $service->kind, 'backward');
            $checkOut = StayPolicy::checkOutFor($checkIn, $paidDays);
            $this->createConfirmedBooking($plan['customer'], $service, $checkIn, $checkOut, $paidDays, $plan['adults'], $plan['kids'], $plan['addon'] ? $activities : collect(), $idx, true);
        }
    }

    private function seedUpcomingStays(array $customers, $rooms, $villa, $activities, array &$occupied): void
    {
        foreach (array_slice($customers, 0, 5) as $i => $customer) {
            $service = $i === 4 && $villa ? $villa : $rooms[$i % $rooms->count()];
            $paidDays = $i % 2 === 0 ? 2 : 1;
            $checkIn = $this->allocateStayWindow($service->id, $this->stayCheckIn(now()->addDays(7 + ($i * 5))->toDateString(), '14:00'), $paidDays, $occupied, $service->kind);
            $checkOut = StayPolicy::checkOutFor($checkIn, $paidDays);
            $adults = $service->kind === 'exclusive' ? 10 : 2;
            $this->createConfirmedBooking($customer, $service, $checkIn, $checkOut, $paidDays, $adults, 0, $i === 1 ? $activities : collect(), 100 + $i, false);
        }
    }

    private function seedHaydeeStay($room, $activities): void
    {
        if (!$room) return;
        $haydee = User::where('email', 'dacillohaydee@gmail.com')->first();
        if (!$haydee) return;
        $ref = $this->demoRef('VC-STAY', 'haydee-'.$room->id);
        if (Booking::where('reference', $ref)->exists()) return;
        $paidDays = 2;
        $checkIn = $this->stayCheckIn(now()->subDays(6)->toDateString(), '14:00');
        $checkOut = StayPolicy::checkOutFor($checkIn, $paidDays);
        $this->createConfirmedBooking($haydee, $room, $checkIn, $checkOut, $paidDays, 2, 0, collect(), 999, true, $ref);
    }

    private function createConfirmedBooking(User $customer, Service $service, $checkIn, $checkOut, int $paidDays, int $adults, int $kids, $activities, int $idx, bool $completed, ?string $forceRef = null): void
    {
        $quote = $this->quoteStay($service, $checkIn, $paidDays, $adults + $kids);
        $addonTotal = 0.0;
        $addonRows = [];
        if ($activities->isNotEmpty() && $idx % 3 !== 2) {
            $addon = $activities[$idx % $activities->count()];
            $qty = $service->kind === 'exclusive' ? 4 : 2;
            $line = round((float) $addon->price * $qty, 2);
            $addonTotal = $line;
            $addonRows[] = ['activity_id' => $addon->id, 'name' => $addon->name, 'image_url' => $addon->image_url, 'unit_price' => $addon->price, 'quantity' => $qty, 'line_total' => $line];
        }
        $total = round($quote['line_total'] + $addonTotal, 2);
        $reference = $forceRef ?? $this->demoRef('VC-STAY', $customer->id.'-'.$service->id.'-'.$checkIn->format('Ymd').'-'.$idx);
        if (Booking::where('reference', $reference)->exists()) return;

        $createdAt = $checkIn->subDays(14)->setTime(10, 15);
        $paidAt = $createdAt->copy()->addMinutes(20);
        $confirmedAt = $paidAt->copy()->addMinutes(5);
        $completedAt = $completed ? $checkOut : ($checkOut->isPast() ? $checkOut : null);
        $method = ['GCash', 'Maya', 'GCash', 'PayPal'][$idx % 4];

        $booking = Booking::create([
            'user_id' => $customer->id, 'reference' => $reference,
            'contact_name' => trim($customer->firstname.' '.$customer->lastname), 'contact_email' => $customer->email, 'contact_phone' => $customer->phone_number,
            'check_in' => $checkIn, 'check_out' => $checkOut, 'paid_days' => $paidDays, 'nights' => $paidDays,
            'adults' => $adults, 'kids' => $kids, 'subtotal' => $total, 'total' => $total, 'currency' => 'PHP',
            'status' => 'confirmed', 'payment_method' => $method,
            'confirmed_at' => $confirmedAt, 'completed_at' => $completedAt,
            'confirmation_email_sent_at' => $confirmedAt->copy()->addMinutes(10),
            'idempotency_key' => 'seed-stay-'.$reference, 'request_hash' => hash('sha256', $reference),
        ]);
        $booking->forceFill(['created_at' => $createdAt, 'updated_at' => $confirmedAt])->saveQuietly();

        BookingRoom::create([
            'booking_id' => $booking->id, 'service_id' => $service->id, 'service_name' => $service->name, 'kind' => $service->kind,
            'adults' => $adults, 'kids' => $kids, 'additional_heads' => $quote['additional_heads'],
            'weekday_price' => $service->price, 'weekend_price' => $service->weekend_price ?? $service->price,
            'additional_head_weekday_price' => $quote['additional_head_weekday_price'], 'additional_head_weekend_price' => $quote['additional_head_weekend_price'],
            'additional_head_total' => $quote['additional_head_total'], 'line_total' => $quote['line_total'],
        ]);
        foreach ($addonRows as $row) {
            BookingAddOn::create(array_merge(['booking_id' => $booking->id], $row));
        }

        $payment = Payment::create([
            'booking_id' => $booking->id, 'reference' => 'PAY-'.$reference, 'provider' => 'demo', 'method' => $method,
            'amount' => $total, 'refunded_amount' => 0, 'currency' => 'PHP', 'status' => 'paid',
            'idempotency_key' => 'seed-pay-'.$reference, 'qr_token_hash' => hash('sha256', 'qr-'.$reference),
            'qr_url' => rtrim((string) config('payments.public_url'), '/').'/pay/'.hash('sha256', 'qr-'.$reference),
            'qr_expires_at' => $createdAt->copy()->addHour(), 'paid_at' => $paidAt,
            'metadata' => ['seed' => 'realistic'],
        ]);
        $payment->forceFill(['created_at' => $createdAt, 'updated_at' => $paidAt])->saveQuietly();

        foreach ([
            ['booking_created', 'user', $createdAt, ['reference' => $reference]],
            ['payment_created', 'user', $createdAt->copy()->addMinute(), ['method' => $method]],
            ['qr_issued', 'system', $createdAt->copy()->addMinutes(2), []],
            ['payment_paid', 'system', $paidAt, ['amount' => (string) $total]],
        ] as $i => [$event, $actor, $at, $meta]) {
            PaymentEvent::create([
                'booking_id' => $booking->id, 'payment_id' => $payment->id, 'event' => $event, 'actor' => $actor,
                'idempotency_key' => 'seed-evt-'.$payment->id.'-'.$i, 'metadata' => $meta, 'ip_address' => '127.0.0.1', 'user_agent' => 'DemoSeeder', 'created_at' => $at,
            ]);
        }
    }
}
