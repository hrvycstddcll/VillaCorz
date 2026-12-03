<?php

namespace Database\Seeders;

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
use App\Models\User;
use App\Models\UserPhoneNumber;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Collection;

class DemoCleanReseedSeeder extends DemoReseedSeeder
{
    public function run(): void
    {
        $this->assertBaseline();

        $reviews = ServiceReview::with('booking')->orderBy('id')->get();
        $proofReferences = $reviews->mapWithKeys(fn (ServiceReview $review) => [
            $review->id => $review->booking?->reference ?? $this->demoRef('VC-REV', $review->service_id.'-'.$review->user_id),
        ]);

        DB::transaction(function () use ($reviews, $proofReferences) {
            $this->resetTransactionalData();

            if ($reviews->isEmpty()) {
                $this->call(DemoReviewSeeder::class);
            } else {
                $this->restoreReviewProofBookings($reviews->values(), $proofReferences);
            }

            $this->call(DemoCustomerSeeder::class);
            $this->call(DemoDemandSeeder::class);
            $this->call(DemoAnalyticsSeeder::class);
            $this->seedOperationalData();
        });
    }

    private function assertBaseline(): void
    {
        if (! User::where('email', 'dlord0260@gmail.com')->exists()) {
            throw new \RuntimeException('Clean reseed requires the existing admin account.');
        }
        if (! User::where('email', 'dacillohaydee@gmail.com')->exists()) {
            throw new \RuntimeException('Clean reseed requires the existing Haydee customer account.');
        }
        $demoEmails = collect($this->realisticCustomers())->pluck(2);
        $demoCount = User::whereIn('email', $demoEmails)->count();
        $legacyCount = User::where('email', 'like', '%@demo.villacorz.test')->count();
        if ($demoCount < 12 && $legacyCount < 12) {
            throw new \RuntimeException('Clean reseed requires demo customer accounts.');
        }
        if (! Service::where('kind', 'room')->where('status', 'active')->exists()) {
            throw new \RuntimeException('Clean reseed requires at least one active room service.');
        }
        if (! Service::where('kind', 'exclusive')->where('status', 'active')->exists()) {
            throw new \RuntimeException('Clean reseed requires the active whole-villa service.');
        }
    }

    private function resetTransactionalData(): void
    {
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
    }

    private function restoreReviewProofBookings(Collection $reviews, Collection $proofReferences): void
    {
        $occupied = $this->occupiedStayWindows();
        foreach ($reviews as $slot => $review) {
            $service = Service::find($review->service_id);
            $customer = User::find($review->user_id);
            if (! $service || ! $customer) continue;
            $reference = (string) $proofReferences->get($review->id);
            $paidDays = 2;
            $checkIn = $this->allocateStayWindow((int) $service->id, $this->stayCheckIn(now()->subDays(20 + ($slot * 3))->toDateString(), '14:00'), $paidDays, $occupied, (string) $service->kind, 'backward');
            $checkOut = \App\Support\StayPolicy::checkOutFor($checkIn, $paidDays);
            $quote = $this->quoteStay($service, $checkIn, $paidDays, 2);
            $total = $quote['line_total'];
            $createdAt = $checkIn->copy()->subDays(8)->setTime(10, 0);
            $paidAt = $createdAt->copy()->addMinutes(15);
            $booking = Booking::create([
                'user_id' => $customer->id, 'reference' => $reference, 'contact_name' => trim($customer->firstname.' '.$customer->lastname), 'contact_email' => $customer->email, 'contact_phone' => $customer->phone_number,
                'check_in' => $checkIn, 'check_out' => $checkOut, 'paid_days' => $paidDays, 'nights' => $paidDays, 'adults' => 2, 'kids' => 0,
                'subtotal' => $total, 'total' => $total, 'currency' => 'PHP', 'status' => 'confirmed', 'payment_method' => 'GCash',
                'confirmed_at' => $paidAt->copy()->addMinutes(5), 'completed_at' => $checkOut, 'confirmation_email_sent_at' => $paidAt->copy()->addMinutes(10),
                'idempotency_key' => 'seed-review-proof-'.$review->id, 'request_hash' => hash('sha256', $reference),
            ]);
            $booking->forceFill(['created_at' => $createdAt, 'updated_at' => $paidAt])->saveQuietly();
            BookingRoom::create([
                'booking_id' => $booking->id, 'service_id' => $service->id, 'service_name' => $service->name, 'kind' => $service->kind, 'adults' => 2, 'kids' => 0, 'additional_heads' => 0,
                'weekday_price' => $service->price, 'weekend_price' => $service->weekend_price ?? $service->price,
                'additional_head_weekday_price' => $quote['additional_head_weekday_price'], 'additional_head_weekend_price' => $quote['additional_head_weekend_price'],
                'additional_head_total' => 0, 'line_total' => $total,
            ]);
            $payment = Payment::create([
                'booking_id' => $booking->id, 'reference' => 'PAY-'.$reference, 'provider' => 'demo', 'method' => 'GCash', 'amount' => $total, 'refunded_amount' => 0, 'currency' => 'PHP', 'status' => 'paid',
                'idempotency_key' => 'seed-review-proof-pay-'.$review->id, 'qr_token_hash' => hash('sha256', 'qr-proof-'.$reference), 'qr_url' => rtrim((string) config('payments.public_url'), '/').'/pay/'.hash('sha256', 'qr-proof-'.$reference),
                'qr_expires_at' => $createdAt->copy()->addHour(), 'paid_at' => $paidAt, 'metadata' => ['seed' => 'realistic', 'type' => 'review-proof'],
            ]);
            $payment->forceFill(['created_at' => $createdAt, 'updated_at' => $paidAt])->saveQuietly();
            DB::table('service_reviews')->where('id', $review->id)->update(['booking_id' => $booking->id]);
        }
    }
}
