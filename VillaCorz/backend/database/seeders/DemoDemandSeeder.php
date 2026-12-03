<?php

namespace Database\Seeders;

use App\Models\Booking;
use App\Models\BookingAddOn;
use App\Models\BookingRoom;
use App\Models\Payment;
use App\Models\PaymentEvent;
use App\Models\Service;
use App\Models\User;
use App\Models\Activity;
use App\Support\StayPolicy;
use Database\Seeders\Concerns\AllocatesNonOverlappingStays;
use Database\Seeders\Concerns\SeedsRealisticDemoData;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class DemoDemandSeeder extends Seeder
{
    use AllocatesNonOverlappingStays;
    use SeedsRealisticDemoData;

    public function run(): void
    {
        $customers = User::whereIn('email', collect($this->realisticCustomers())->pluck(2))->orderBy('id')->get();
        $services = Service::where('status', 'active')->where('kind', 'room')->orderBy('id')->get();
        $activities = Activity::where('is_active', true)->orderBy('id')->get();
        if ($customers->isEmpty() || $services->isEmpty()) return;

        $start = now()->subMonths(10)->startOfMonth();
        $end = now()->subDay()->startOfDay();

        DB::transaction(function () use ($customers, $services, $activities, $start, $end) {
            $this->resetDemandBookings();
            $occupied = $this->occupiedStayWindows();
            $cursor = $start->copy();
            $i = 0;
            while ($cursor->lte($end)) {
                $count = $this->bookingsForDate($cursor);
                for ($n = 0; $n < $count; $n++) {
                    $service = $services[($i + $n) % $services->count()];
                    $customer = $customers[($i + $n * 3) % $customers->count()];
                    $paidDays = 1 + (($i + $n) % 3 === 0 ? 1 : 0);
                    $checkIn = $this->allocateStayWindow($service->id, $this->stayCheckIn($cursor->toDateString(), ['14:00', '15:00', '13:00'][$n % 3]), $paidDays, $occupied, $service->kind);
                    $checkOut = StayPolicy::checkOutFor($checkIn, $paidDays);
                    $reference = $this->demoRef('VC-STAY', 'demand-'.$cursor->toDateString().'-'.$n);
                    if (Booking::where('reference', $reference)->exists()) { $i++; continue; }
                    $quote = $this->quoteStay($service, $checkIn, $paidDays, 2);
                    $addonTotal = 0.0; $addon = null; $qty = 2;
                    if ($activities->isNotEmpty() && ($i + $n) % 4 === 0) {
                        $addon = $activities[($i + $n) % $activities->count()];
                        $qty = 2;
                        $addonTotal = round((float) $addon->price * $qty, 2);
                    }
                    $total = round($quote['line_total'] + $addonTotal, 2);
                    $createdAt = $checkIn->copy()->subDays(7 + (($i + $n) % 20))->setTime(9 + (($i + $n) % 8), ($i * 9) % 60);
                    if ($createdAt->gt(now()->subHour())) $createdAt = now()->subHours(2);
                    $paidAt = $createdAt->copy()->addMinutes(15);
                    $method = ['GCash', 'Maya', 'GCash', 'PayPal'][($i + $n) % 4];

                    $booking = Booking::create([
                        'user_id' => $customer->id, 'reference' => $reference,
                        'contact_name' => trim($customer->firstname.' '.$customer->lastname), 'contact_email' => $customer->email, 'contact_phone' => $customer->phone_number,
                        'check_in' => $checkIn, 'check_out' => $checkOut, 'paid_days' => $paidDays, 'nights' => $paidDays, 'adults' => 2, 'kids' => ($i + $n) % 5 === 0 ? 1 : 0,
                        'subtotal' => $total, 'total' => $total, 'currency' => 'PHP', 'status' => 'confirmed', 'payment_method' => $method,
                        'confirmed_at' => $paidAt->copy()->addMinutes(5), 'completed_at' => $checkOut->isPast() ? $checkOut : null,
                        'confirmation_email_sent_at' => $paidAt->copy()->addMinutes(10), 'idempotency_key' => 'seed-demand-'.$reference, 'request_hash' => hash('sha256', $reference),
                    ]);
                    $booking->forceFill(['created_at' => $createdAt, 'updated_at' => $paidAt])->saveQuietly();
                    BookingRoom::create([
                        'booking_id' => $booking->id, 'service_id' => $service->id, 'service_name' => $service->name, 'kind' => $service->kind,
                        'adults' => 2, 'kids' => ($i + $n) % 5 === 0 ? 1 : 0, 'additional_heads' => $quote['additional_heads'],
                        'weekday_price' => $service->price, 'weekend_price' => $service->weekend_price ?? $service->price,
                        'additional_head_weekday_price' => $quote['additional_head_weekday_price'], 'additional_head_weekend_price' => $quote['additional_head_weekend_price'],
                        'additional_head_total' => $quote['additional_head_total'], 'line_total' => $quote['line_total'],
                    ]);
                    if ($addon) {
                        BookingAddOn::create(['booking_id' => $booking->id, 'activity_id' => $addon->id, 'name' => $addon->name, 'image_url' => $addon->image_url, 'unit_price' => $addon->price, 'quantity' => $qty, 'line_total' => $addonTotal]);
                    }
                    $payment = Payment::create([
                        'booking_id' => $booking->id, 'reference' => 'PAY-'.$reference, 'provider' => 'demo', 'method' => $method, 'amount' => $total, 'refunded_amount' => 0, 'currency' => 'PHP', 'status' => 'paid',
                        'idempotency_key' => 'seed-demand-pay-'.$reference, 'qr_token_hash' => hash('sha256', 'qr-'.$reference),
                        'qr_url' => rtrim((string) config('payments.public_url'), '/').'/pay/'.hash('sha256', 'qr-'.$reference), 'qr_expires_at' => $createdAt->copy()->addHour(), 'paid_at' => $paidAt, 'metadata' => ['seed' => 'realistic', 'source' => 'demand'],
                    ]);
                    $payment->forceFill(['created_at' => $createdAt, 'updated_at' => $paidAt])->saveQuietly();
                    foreach ([['booking_created', $createdAt], ['payment_created', $createdAt->copy()->addMinute()], ['qr_issued', $createdAt->copy()->addMinutes(2)], ['payment_paid', $paidAt]] as $e => [$evt, $at]) {
                        PaymentEvent::create(['booking_id' => $booking->id, 'payment_id' => $payment->id, 'event' => $evt, 'actor' => $evt === 'payment_paid' ? 'system' : 'user', 'idempotency_key' => 'seed-demand-evt-'.$payment->id.'-'.$e, 'metadata' => [], 'ip_address' => '127.0.0.1', 'user_agent' => 'DemoSeeder', 'created_at' => $at]);
                    }
                    $i++;
                }
                $cursor->addDay();
            }
        });
    }

    private function bookingsForDate(Carbon $date): int
    {
        $dow = (int) $date->dayOfWeek; // 0 Sun
        $base = in_array($dow, [5, 6, 0], true) ? 2 : 1;
        if (in_array($dow, [1, 2], true)) $base = 0;
        $month = (int) $date->month;
        if (in_array($month, [4, 5, 12], true)) $base++;
        if (in_array($month, [7, 8, 9], true) && $base > 0) $base--;
        if ($date->isSameWeek(now()) || $date->isSameWeek(now()->addWeek())) $base = min(2, $base);
        return max(0, min(2, $base));
    }

    private function resetDemandBookings(): void
    {
        $ids = Booking::query()->where('reference', 'like', 'VC-STAY-%')->where('idempotency_key', 'like', 'seed-demand-%')->pluck('id');
        if ($ids->isEmpty()) return;
        PaymentEvent::whereIn('booking_id', $ids)->delete();
        Payment::whereIn('booking_id', $ids)->delete();
        BookingAddOn::whereIn('booking_id', $ids)->delete();
        BookingRoom::whereIn('booking_id', $ids)->delete();
        Booking::whereIn('id', $ids)->delete();
    }
}
