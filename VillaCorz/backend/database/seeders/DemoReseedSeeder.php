<?php

namespace Database\Seeders;

use App\Models\Activity;
use App\Models\ActivityLog;
use App\Models\Booking;
use App\Models\BookingAddOn;
use App\Models\BookingRoom;
use App\Models\CancellationProof;
use App\Models\CancellationRequest;
use App\Models\ContactSubmission;
use App\Models\PageView;
use App\Models\Payment;
use App\Models\PaymentEvent;
use App\Models\Refund;
use App\Models\ScheduledReportExport;
use App\Models\Service;
use App\Models\ServiceReview;
use App\Models\ServiceReviewImage;
use App\Models\User;
use App\Models\UserPhoneNumber;
use App\Support\StayPolicy;
use Database\Seeders\Concerns\AllocatesNonOverlappingStays;
use Database\Seeders\Concerns\SeedsRealisticDemoData;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Storage;

class DemoReseedSeeder extends Seeder
{
    use AllocatesNonOverlappingStays;
    use SeedsRealisticDemoData;

    public function run(): void
    {
        $this->resetData();
        $this->call(DemoCustomerSeeder::class);
        $this->call(DemoReviewSeeder::class);
        $this->call(DemoDemandSeeder::class);
        $this->call(DemoAnalyticsSeeder::class);
        $this->seedOperationalData();
    }

    protected function resetData(): void
    {
        if (app()->environment('production')) {
            $this->resetDemoNamespacedDataOnly();
            return;
        }

        ScheduledReportExport::query()->delete();
        Refund::query()->delete();
        CancellationProof::query()->delete();
        CancellationRequest::query()->delete();
        PaymentEvent::query()->delete();
        Payment::query()->delete();
        BookingAddOn::query()->delete();
        BookingRoom::query()->delete();
        Booking::query()->delete();
        ActivityLog::query()->delete();
        ContactSubmission::query()->delete();
        PageView::query()->delete();
        UserPhoneNumber::query()->delete();
        ServiceReviewImage::query()->delete();
        ServiceReview::query()->delete();
    }

    protected function resetDemoNamespacedDataOnly(): void
    {
        $demoBookingIds = Booking::query()->where(function ($q) {
            $q->where('reference', 'like', 'VC-STAY-%')
              ->orWhere('reference', 'like', 'VC-REV-%')
              ->orWhere('reference', 'like', 'VC-CXL-%')
              ->orWhere('reference', 'like', 'VC-HOLD-%')
              ->orWhere('reference', 'like', 'VC-PRES26-%')
              ->orWhere('reference', 'like', 'VC-DEMO-%')
              ->orWhere('reference', 'like', 'VC-REVIEW-%')
              ->orWhere('reference', 'like', 'VC-DEMAND-%')
              ->orWhere('contact_name', 'like', '[DEMO]%')
              ->orWhere('idempotency_key', 'like', 'seed-%');
        })->pluck('id');

        $demoPaymentIds = Payment::query()->whereIn('booking_id', $demoBookingIds)
            ->orWhere('idempotency_key', 'like', 'seed-%')
            ->pluck('id');

        Refund::query()->whereIn('payment_id', $demoPaymentIds)->orWhereIn('booking_id', $demoBookingIds)->delete();
        $requestIds = CancellationRequest::query()->whereIn('booking_id', $demoBookingIds)->pluck('id');
        CancellationProof::query()->whereIn('cancellation_request_id', $requestIds)->delete();
        CancellationRequest::query()->whereIn('id', $requestIds)->delete();
        PaymentEvent::query()->whereIn('payment_id', $demoPaymentIds)->orWhereIn('booking_id', $demoBookingIds)->delete();
        Payment::query()->whereIn('id', $demoPaymentIds)->delete();
        BookingAddOn::query()->whereIn('booking_id', $demoBookingIds)->delete();
        BookingRoom::query()->whereIn('booking_id', $demoBookingIds)->delete();
        Booking::query()->whereIn('id', $demoBookingIds)->delete();

        $demoEmails = collect($this->realisticCustomers())->pluck(2)->all();
        $demoUserIds = User::query()->whereIn('email', $demoEmails)->orWhere('email', 'like', '%@demo.villacorz.test')->pluck('id');
        ContactSubmission::query()->whereIn('email', $demoEmails)->delete();
        ScheduledReportExport::query()->whereIn('user_id', User::where('email', 'dlord0260@gmail.com')->pluck('id'))->delete();
        UserPhoneNumber::query()->whereIn('user_id', $demoUserIds)->orWhereIn('user_id', User::whereIn('email', ['dlord0260@gmail.com', 'dacillohaydee@gmail.com'])->pluck('id'))->delete();
        ServiceReviewImage::query()->whereHas('review', function ($q) use ($demoUserIds) { $q->whereIn('user_id', $demoUserIds); })->delete();
        ServiceReview::query()->whereIn('user_id', $demoUserIds)->delete();
    }
    protected function seedOperationalData(): void
    {
        $admin = User::where('email', 'dlord0260@gmail.com')->firstOrFail();
        $haydee = User::where('email', 'dacillohaydee@gmail.com')->firstOrFail();
        $customers = User::whereIn('email', collect($this->realisticCustomers())->pluck(2))->orderBy('id')->get();
        if ($customers->isEmpty()) {
            $customers = User::where('role', 'customer')->orderBy('id')->get();
        }

        $this->seedPhoneNumbers($admin, $haydee, $customers);
        $this->seedCancellationScenarios($admin, $customers);
        $this->seedPendingAndExpiredBookings($customers);
        $this->seedActivityLogs($admin, $customers);
        $this->seedContactSubmissions();
        $this->seedScheduledReports($admin);
    }

    protected function seedPhoneNumbers(User $admin, User $haydee, $customers): void
    {
        UserPhoneNumber::query()->delete();
        $rows = [
            [$haydee, '+639123456789', true, null, now()->subDays(120)],
            [$admin, '+639919602127', true, now()->subDays(90), now()->subDays(120)],
        ];
        foreach ($customers->take(6) as $i => $c) {
            $rows[] = [$c, '+63917'.str_pad((string) (2200000 + $i), 7, '0', STR_PAD_LEFT), true, $i % 2 === 0 ? now()->subDays(30 - $i) : null, now()->subDays(60 - $i)];
        }
        foreach ($rows as [$user, $number, $primary, $verifiedAt, $createdAt]) {
            UserPhoneNumber::create([
                'user_id' => $user->id,
                'phone_number' => $number,
                'is_primary' => $primary,
                'verified_at' => $verifiedAt,
                'created_at' => $createdAt,
                'updated_at' => $verifiedAt ?? $createdAt,
            ]);
            if ($primary) {
                $user->forceFill(['phone_number' => $number])->saveQuietly();
            }
        }
    }

    protected function seedCancellationScenarios(User $admin, $customers): void
    {
        $services = Service::where('status', 'active')->orderBy('id')->get();
        $rooms = $services->where('kind', 'room')->values();
        $activities = Activity::where('is_active', true)->orderBy('id')->get();
        $occupied = $this->occupiedStayWindows();

        $scenarios = [
            ['status' => 'approved', 'refund' => 'refunded', 'daysAgo' => 18, 'ahead' => 14, 'paidDays' => 2, 'reason' => 'Family emergency required us to reschedule our trip.'],
            ['status' => 'approved', 'refund' => 'refund_pending', 'daysAgo' => 10, 'ahead' => 12, 'paidDays' => 1, 'reason' => 'Flight was moved and the new schedule no longer fits.'],
            ['status' => 'rejected', 'refund' => null, 'daysAgo' => 7, 'ahead' => 5, 'paidDays' => 2, 'reason' => 'We decided to change plans, but we understand if it is too close to check-in.'],
            ['status' => 'pending', 'refund' => null, 'daysAgo' => 2, 'ahead' => 9, 'paidDays' => 2, 'reason' => 'One of our guests got sick and we may not be able to travel.'],
        ];

        foreach ($scenarios as $i => $s) {
            $customer = $customers[$i % max(1, $customers->count())];
            $service = $rooms[$i % max(1, $rooms->count())];
            $createdAt = now()->subDays($s['daysAgo'])->setTime(9 + $i, 15);
            $checkIn = $this->allocateStayWindow($service->id, $this->stayCheckIn(now()->addDays($s['ahead'])->toDateString(), '14:00'), $s['paidDays'], $occupied, $service->kind);
            $checkOut = StayPolicy::checkOutFor($checkIn, $s['paidDays']);
            $quote = $this->quoteStay($service, $checkIn, $s['paidDays'], 2);
            $addon = $activities->isNotEmpty() && $i % 2 === 0 ? $activities[$i % $activities->count()] : null;
            $addonTotal = $addon ? round((float) $addon->price * 2, 2) : 0.0;
            $total = round($quote['line_total'] + $addonTotal, 2);
            $reference = $this->demoRef('VC-CXL', $customer->id.'-'.$i.'-'.$checkIn->toDateString());
            $isApproved = $s['status'] === 'approved';
            $booking = Booking::create([
                'user_id' => $customer->id, 'reference' => $reference,
                'contact_name' => trim($customer->firstname.' '.$customer->lastname), 'contact_email' => $customer->email, 'contact_phone' => $customer->phone_number,
                'check_in' => $checkIn, 'check_out' => $checkOut, 'paid_days' => $s['paidDays'], 'nights' => $s['paidDays'], 'adults' => 2, 'kids' => 0,
                'subtotal' => $total, 'total' => $total, 'currency' => 'PHP',
                'status' => $isApproved ? 'cancelled' : 'confirmed',
                'payment_method' => $i % 2 === 0 ? 'GCash' : 'Maya',
                'confirmed_at' => $createdAt->copy()->addMinutes(20),
                'completed_at' => null,
                'confirmation_email_sent_at' => $createdAt->copy()->addMinutes(25),
                'idempotency_key' => 'seed-cxl-'.$reference,
                'request_hash' => hash('sha256', $reference),
            ]);
            $booking->forceFill(['created_at' => $createdAt, 'updated_at' => $createdAt->copy()->addDay()])->saveQuietly();

            BookingRoom::create([
                'booking_id' => $booking->id, 'service_id' => $service->id, 'service_name' => $service->name, 'kind' => $service->kind,
                'adults' => 2, 'kids' => 0, 'additional_heads' => $quote['additional_heads'],
                'weekday_price' => $service->price, 'weekend_price' => $service->weekend_price ?? $service->price,
                'additional_head_weekday_price' => $quote['additional_head_weekday_price'], 'additional_head_weekend_price' => $quote['additional_head_weekend_price'],
                'additional_head_total' => $quote['additional_head_total'], 'line_total' => $quote['line_total'],
            ]);
            if ($addon) {
                BookingAddOn::create(['booking_id' => $booking->id, 'activity_id' => $addon->id, 'name' => $addon->name, 'image_url' => $addon->image_url, 'unit_price' => $addon->price, 'quantity' => 2, 'line_total' => $addonTotal]);
            }

            $paidAt = $createdAt->copy()->addMinutes(15);
            $paymentStatus = $s['refund'] === 'refunded' ? 'refunded' : ($s['refund'] === 'refund_pending' ? 'refund_pending' : 'paid');
            $refundedAmount = $s['refund'] === 'refunded' ? $total : 0.0;
            $payment = Payment::create([
                'booking_id' => $booking->id, 'reference' => 'PAY-'.$reference, 'provider' => 'demo', 'method' => $booking->payment_method,
                'amount' => $total, 'refunded_amount' => $refundedAmount, 'currency' => 'PHP', 'status' => $paymentStatus,
                'idempotency_key' => 'seed-cxl-pay-'.$reference, 'qr_token_hash' => hash('sha256', 'qr-'.$reference),
                'qr_url' => rtrim((string) config('payments.public_url'), '/').'/pay/'.hash('sha256', 'qr-'.$reference),
                'qr_expires_at' => $createdAt->copy()->addHour(), 'paid_at' => $paidAt,
                'last_refunded_at' => $s['refund'] === 'refunded' ? $createdAt->copy()->addDay() : null,
                'metadata' => ['seed' => 'realistic', 'scenario' => 'cancellation'],
            ]);
            $payment->forceFill(['created_at' => $createdAt, 'updated_at' => $createdAt->copy()->addDay()])->saveQuietly();

            $request = CancellationRequest::create([
                'booking_id' => $booking->id, 'user_id' => $customer->id,
                'reviewed_by' => $s['status'] === 'pending' ? null : $admin->id,
                'reason' => $s['reason'],
                'decision_notes' => $s['status'] === 'approved' ? 'Approved within policy window. Refund processed to original payment method.' : ($s['status'] === 'rejected' ? 'Request is too close to check-in and outside the cancellation window.' : null),
                'status' => $s['status'],
                'reviewed_at' => $s['status'] === 'pending' ? null : $createdAt->copy()->addHours(6),
                'refund_status' => $s['refund'],
                'refund_amount' => $s['refund'] ? $total : null,
                'refund_method' => $s['refund'] ? $booking->payment_method : null,
                'refund_notes' => $s['refund'] === 'refunded' ? 'Manual demo refund completed.' : ($s['refund'] === 'refund_pending' ? 'Awaiting manual refund confirmation.' : null),
                'refund_processed_at' => $s['refund'] === 'refunded' ? $createdAt->copy()->addDay() : null,
                'refund_actor_id' => $s['refund'] ? $admin->id : null,
            ]);
            $request->forceFill(['created_at' => $createdAt->copy()->addHours(2), 'updated_at' => $createdAt->copy()->addDay()])->saveQuietly();

            $proofPath = 'cancellation-proofs/seed/'.$request->id.'-supporting-note.txt';
            Storage::disk('local')->put($proofPath, "Cancellation support note\nBooking: {$booking->reference}\nCustomer: {$booking->contact_name}\nReason: {$s['reason']}\n");
            CancellationProof::create([
                'cancellation_request_id' => $request->id, 'path' => $proofPath,
                'original_name' => 'supporting-note.txt', 'mime' => 'text/plain', 'size' => strlen($s['reason']) + 80, 'contents' => "Cancellation support note
Booking: {$booking->reference}
Customer: {$booking->contact_name}
Reason: {$s['reason']}
",
            ]);

            $this->recordEvent($payment, 'booking_created', 'user', $createdAt, ['reference' => $booking->reference]);
            $this->recordEvent($payment, 'payment_created', 'user', $createdAt->copy()->addMinutes(1), ['method' => $payment->method]);
            $this->recordEvent($payment, 'qr_issued', 'system', $createdAt->copy()->addMinutes(2), ['expires_at' => $payment->qr_expires_at?->toIso8601String()]);
            $this->recordEvent($payment, 'payment_paid', 'system', $paidAt, ['amount' => (string) $payment->amount]);
            $this->recordEvent($payment, 'cancellation_requested', 'user', $createdAt->copy()->addHours(2), ['reason' => $s['reason']]);
            if ($s['status'] !== 'pending') {
                $this->recordEvent($payment, $s['status'] === 'approved' ? 'cancellation_approved' : 'cancellation_rejected', 'admin', $createdAt->copy()->addHours(6), ['actor' => $admin->email]);
            }
            if ($s['refund'] === 'refunded') {
                Refund::create([
                    'reference' => Refund::makeReference(), 'payment_id' => $payment->id, 'booking_id' => $booking->id, 'cancellation_request_id' => $request->id,
                    'amount' => $total, 'currency' => 'PHP', 'status' => 'completed', 'method' => $booking->payment_method,
                    'reason' => 'Approved cancellation', 'notes' => 'Manual refund completed after approval.', 'metadata' => ['seed' => true],
                    'processed_at' => $createdAt->copy()->addDay(), 'created_by' => $admin->id, 'processed_by' => $admin->id,
                ]);
                $this->recordEvent($payment, 'refund_completed', 'admin', $createdAt->copy()->addDay(), ['amount' => (string) $total]);
            }
        }
    }

    protected function seedPendingAndExpiredBookings($customers): void
    {
        $services = Service::where('kind', 'room')->where('status', 'active')->orderBy('id')->get();
        if ($services->isEmpty() || $customers->isEmpty()) {
            return;
        }
        $occupied = $this->occupiedStayWindows();
        $rows = [
            ['state' => 'pending', 'days' => 1, 'ahead' => 10, 'method' => 'GCash'],
            ['state' => 'pending', 'days' => 2, 'ahead' => 16, 'method' => 'Maya'],
            ['state' => 'expired', 'days' => 1, 'ahead' => 6, 'method' => 'GCash'],
        ];
        foreach ($rows as $i => $row) {
            $customer = $customers[($i + 3) % $customers->count()];
            $service = $services[$i % $services->count()];
            $createdAt = now()->subDays($row['state'] === 'expired' ? 3 : 1)->setTime(11 + $i, 10);
            $checkIn = $this->allocateStayWindow($service->id, $this->stayCheckIn(now()->addDays($row['ahead'])->toDateString(), '14:00'), $row['days'], $occupied, $service->kind);
            $checkOut = StayPolicy::checkOutFor($checkIn, $row['days']);
            $quote = $this->quoteStay($service, $checkIn, $row['days'], 2);
            $total = $quote['line_total'];
            $reference = $this->demoRef('VC-HOLD', $row['state'].'-'.$i.'-'.$customer->id);
            $expiresAt = $row['state'] === 'expired' ? $createdAt->copy()->addHour() : now()->addHours(2);
            $booking = Booking::create([
                'user_id' => $customer->id, 'reference' => $reference, 'contact_name' => trim($customer->firstname.' '.$customer->lastname), 'contact_email' => $customer->email, 'contact_phone' => $customer->phone_number,
                'check_in' => $checkIn, 'check_out' => $checkOut, 'paid_days' => $row['days'], 'nights' => $row['days'], 'adults' => 2, 'kids' => 0,
                'subtotal' => $total, 'total' => $total, 'currency' => 'PHP', 'status' => $row['state'] === 'expired' ? 'expired' : 'pending_payment', 'payment_method' => $row['method'], 'expires_at' => $expiresAt,
                'idempotency_key' => 'seed-hold-'.$reference, 'request_hash' => hash('sha256', $reference),
            ]);
            $booking->forceFill(['created_at' => $createdAt, 'updated_at' => $createdAt])->saveQuietly();
            BookingRoom::create([
                'booking_id' => $booking->id, 'service_id' => $service->id, 'service_name' => $service->name, 'kind' => $service->kind, 'adults' => 2, 'kids' => 0, 'additional_heads' => 0,
                'weekday_price' => $service->price, 'weekend_price' => $service->weekend_price ?? $service->price,
                'additional_head_weekday_price' => $quote['additional_head_weekday_price'], 'additional_head_weekend_price' => $quote['additional_head_weekend_price'],
                'additional_head_total' => 0, 'line_total' => $total,
            ]);
            $payment = Payment::create([
                'booking_id' => $booking->id, 'reference' => 'PAY-'.$reference, 'provider' => 'demo', 'method' => $row['method'], 'amount' => $total, 'refunded_amount' => 0, 'currency' => 'PHP', 'status' => $row['state'] === 'expired' ? 'expired' : 'pending',
                'idempotency_key' => 'seed-hold-pay-'.$reference, 'qr_token_hash' => hash('sha256', 'hold-'.$reference),
                'qr_url' => rtrim((string) config('payments.public_url'), '/').'/pay/'.hash('sha256', 'hold-'.$reference),
                'qr_expires_at' => $expiresAt, 'paid_at' => null, 'metadata' => ['seed' => 'realistic', 'state' => $row['state']],
            ]);
            $payment->forceFill(['created_at' => $createdAt, 'updated_at' => $createdAt])->saveQuietly();
            $this->recordEvent($payment, 'booking_created', 'user', $createdAt, ['reference' => $booking->reference]);
            $this->recordEvent($payment, 'payment_created', 'user', $createdAt->copy()->addMinute(), ['method' => $payment->method]);
            $this->recordEvent($payment, 'qr_issued', 'system', $createdAt->copy()->addMinutes(2), ['expires_at' => $expiresAt->toIso8601String()]);
            if ($row['state'] === 'expired') {
                $this->recordEvent($payment, 'payment_expired', 'system', $expiresAt, []);
            }
        }
    }

    protected function seedActivityLogs(User $admin, $customers): void
    {
        $actions = [
            ['login', 'Signed in to the admin dashboard.'],
            ['updated', 'Updated booking details and verified payment status.'],
            ['created', 'Created a new service listing update.'],
            ['logout', 'Signed out after reviewing reports.'],
        ];
        for ($i = 0; $i < 24; $i++) {
            $isAdmin = $i % 3 === 0;
            $user = $isAdmin ? $admin : $customers[$i % max(1, $customers->count())];
            [$action, $desc] = $actions[$i % count($actions)];
            $createdAt = now()->subDays(30 - ($i % 30))->setTime(8 + ($i % 10), ($i * 7) % 60);
            ActivityLog::create([
                'user_id' => $user->id, 'action' => $action,
                'subject_type' => $isAdmin ? Booking::class : User::class,
                'subject_id' => $isAdmin ? (Booking::query()->value('id') ?? $user->id) : $user->id,
                'description' => $desc, 'properties' => ['seed' => 'realistic'], 'ip_address' => '127.0.0.1', 'user_agent' => 'Mozilla/5.0', 'created_at' => $createdAt,
            ]);
        }
    }

    protected function seedContactSubmissions(): void
    {
        $rows = [
            ['Juan Dela Cruz', 'juan.delacruz@villacorz.test', 'Hi, do you have availability for a family weekend stay next month?', 20, true],
            ['Maria Santos', 'maria.santos@villacorz.test', 'Can we request early check-in for our confirmed booking?', 14, true],
            ['Ana Reyes', 'ana.reyes@villacorz.test', 'Is parking available for two vans during our stay?', 10, true],
            ['Jose Garcia', 'jose.garcia@villacorz.test', 'Do you offer any package for corporate team building?', 6, false],
            ['Carmen Lopez', 'carmen.lopez@villacorz.test', 'Can you send the whole-villa inclusions and house rules?', 3, false],
        ];
        foreach ($rows as [$name, $email, $message, $days, $read]) {
            $createdAt = now()->subDays($days)->setTime(10, 30);
            $readAt = $read ? $createdAt->copy()->addHours(3) : null;
            ContactSubmission::create(['name' => $name, 'email' => $email, 'message' => $message, 'read_at' => $readAt, 'mailed_at' => $readAt, 'created_at' => $createdAt, 'updated_at' => $readAt ?? $createdAt]);
        }
    }

    protected function seedScheduledReports(User $admin): void
    {
        foreach ([['revenue', 'weekly', 2], ['bookings', 'monthly', 7], ['cancellations', 'monthly', 14]] as [$report, $frequency, $days]) {
            ScheduledReportExport::create(['user_id' => $admin->id, 'email' => $admin->email, 'report' => $report, 'frequency' => $frequency, 'next_run_at' => now()->addDays($days)->setTime(8, 0), 'active' => true]);
        }
    }

    protected function recordEvent(Payment $payment, string $event, string $actor, $createdAt, array $metadata = []): void
    {
        PaymentEvent::create([
            'booking_id' => $payment->booking_id, 'payment_id' => $payment->id, 'event' => $event, 'actor' => $actor,
            'idempotency_key' => 'seed-evt-'.$payment->id.'-'.$event.'-'.$createdAt->timestamp,
            'metadata' => $metadata, 'ip_address' => '127.0.0.1', 'user_agent' => 'DemoSeeder', 'created_at' => $createdAt,
        ]);
    }
}

