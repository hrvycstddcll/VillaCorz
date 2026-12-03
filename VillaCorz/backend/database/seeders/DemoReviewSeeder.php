<?php

namespace Database\Seeders;

use App\Models\Booking;
use App\Models\BookingRoom;
use App\Models\Payment;
use App\Models\PaymentEvent;
use App\Models\Service;
use App\Models\ServiceReview;
use App\Models\ServiceReviewImage;
use App\Models\User;
use App\Support\StayPolicy;
use Database\Seeders\Concerns\AllocatesNonOverlappingStays;
use Database\Seeders\Concerns\SeedsRealisticDemoData;
use Illuminate\Database\Seeder;

class DemoReviewSeeder extends Seeder
{
    use AllocatesNonOverlappingStays;
    use SeedsRealisticDemoData;

    private const REVIEWS_PER_ROOM = 6;

    private const COMMENTS = [
        ['Relaxing stay by the water', 'The room was clean, comfortable, and exactly what we needed for a quiet weekend. Check-in was smooth and the staff were helpful.'],
        ['Great value and location', 'We enjoyed how close everything was to the beach. The room was well maintained and the air conditioning worked perfectly.'],
        ['Comfortable family stay', 'Our family had enough space to relax after a long day. The beds were comfortable and the place felt safe and peaceful.'],
        ['Clean and well prepared', 'The room smelled fresh, linens were clean, and the amenities matched the listing. We would book this room again.'],
        ['Smooth booking experience', 'From reservation to checkout, everything was straightforward. The room was ready when we arrived and looked just like the photos.'],
        ['Peaceful overnight stay', 'It was quiet at night and we slept well. The staff responded quickly when we had a small request.'],
        ['Good for group trips', 'The layout worked well for our group. We appreciated the clean bathroom and the convenient parking area.'],
        ['Would recommend', 'The room was simple but comfortable, with everything we needed for a short beach trip. Overall a very good experience.'],
    ];

    public function run(): void
    {
        $rooms = Service::where('kind', 'room')->where('status', 'active')->orderBy('id')->get();
        $customers = User::whereIn('email', collect($this->realisticCustomers())->pluck(2))->orderBy('id')->get();
        if ($rooms->isEmpty() || $customers->isEmpty()) return;

        $occupied = $this->occupiedStayWindows();
        $imagePool = [
            'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=1200&q=80',
            'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=1200&q=80',
            'https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=1200&q=80',
            'https://images.unsplash.com/photo-1505691938895-1758d7feb511?auto=format&fit=crop&w=1200&q=80',
        ];

        foreach ($rooms as $roomIndex => $room) {
            for ($slot = 0; $slot < self::REVIEWS_PER_ROOM; $slot++) {
                $customer = $customers[($roomIndex * 2 + $slot) % $customers->count()];
                $paidDays = 1 + ($slot % 2);
                $preferred = $this->stayCheckIn(now()->subDays(12 + ($slot * 7) + $roomIndex)->toDateString(), '14:00');
                $checkIn = $this->allocateStayWindow((int) $room->id, $preferred, $paidDays, $occupied, (string) $room->kind, 'backward');
                $checkOut = StayPolicy::checkOutFor($checkIn, $paidDays);
                $reference = $this->demoRef('VC-REV', $room->id.'-'.$customer->id.'-'.$slot);
                $booking = $this->ensurePaidCompletedBooking($customer, $room, $reference, $checkIn, $checkOut, $paidDays, $slot);

                [$title, $comment] = self::COMMENTS[($roomIndex + $slot) % count(self::COMMENTS)];
                $rating = $slot % 7 === 0 ? 4 : 5;
                $review = ServiceReview::updateOrCreate(
                    ['user_id' => $customer->id, 'service_id' => $room->id],
                    ['booking_id' => $booking->id, 'rating' => $rating, 'title' => $title, 'comment' => $comment, 'status' => 'published']
                );
                $reviewAt = $checkOut->copy()->addHours(18 + $slot);
                ServiceReview::whereKey($review->id)->update(['created_at' => $reviewAt, 'updated_at' => $reviewAt]);

                ServiceReviewImage::where('service_review_id', $review->id)->delete();
                if ($slot < 2) {
                    $url = $imagePool[($roomIndex + $slot) % count($imagePool)];
                    ServiceReviewImage::create([
                        'service_review_id' => $review->id,
                        'image_url' => $url,
                        'public_id' => 'seed/reviews/'.strtolower($reference).'-'.($slot + 1),
                        'sort_order' => 0,
                    ]);
                }
            }
        }
    }

    private function ensurePaidCompletedBooking(User $customer, Service $room, string $reference, $checkIn, $checkOut, int $paidDays, int $slot): Booking
    {
        $quote = $this->quoteStay($room, $checkIn, $paidDays, 2);
        $total = $quote['line_total'];
        $createdAt = $checkIn->copy()->subDays(10)->setTime(9, 30);
        $paidAt = $createdAt->copy()->addMinutes(15);
        $confirmedAt = $paidAt->copy()->addMinutes(5);

        $booking = Booking::updateOrCreate(['reference' => $reference], [
            'user_id' => $customer->id,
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
            'payment_method' => $slot % 2 === 0 ? 'GCash' : 'Maya',
            'confirmed_at' => $confirmedAt,
            'completed_at' => $checkOut,
            'confirmation_email_sent_at' => $confirmedAt->copy()->addMinutes(10),
            'idempotency_key' => 'seed-review-'.$reference,
            'request_hash' => hash('sha256', $reference),
        ]);
        $booking->forceFill(['created_at' => $createdAt, 'updated_at' => $confirmedAt])->saveQuietly();

        BookingRoom::updateOrCreate(['booking_id' => $booking->id, 'service_id' => $room->id], [
            'service_name' => $room->name, 'kind' => $room->kind, 'adults' => 2, 'kids' => 0, 'additional_heads' => 0,
            'weekday_price' => $room->price, 'weekend_price' => $room->weekend_price ?? $room->price,
            'additional_head_weekday_price' => $quote['additional_head_weekday_price'], 'additional_head_weekend_price' => $quote['additional_head_weekend_price'],
            'additional_head_total' => 0, 'line_total' => $total,
        ]);

        $payment = Payment::updateOrCreate(['booking_id' => $booking->id], [
            'reference' => 'PAY-'.$reference, 'provider' => 'demo', 'method' => $booking->payment_method, 'amount' => $total, 'refunded_amount' => 0,
            'currency' => 'PHP', 'status' => 'paid', 'idempotency_key' => 'seed-review-pay-'.$reference, 'qr_token_hash' => hash('sha256', 'qr-'.$reference),
            'qr_url' => rtrim((string) config('payments.public_url'), '/').'/pay/'.hash('sha256', 'qr-'.$reference), 'qr_expires_at' => $createdAt->copy()->addHour(), 'paid_at' => $paidAt,
            'metadata' => ['seed' => 'realistic', 'type' => 'review-proof'],
        ]);
        $payment->forceFill(['created_at' => $createdAt, 'updated_at' => $paidAt])->saveQuietly();

        PaymentEvent::where('payment_id', $payment->id)->delete();
        foreach ([['booking_created', $createdAt], ['payment_created', $createdAt->copy()->addMinute()], ['qr_issued', $createdAt->copy()->addMinutes(2)], ['payment_paid', $paidAt]] as $i => [$event, $at]) {
            PaymentEvent::create([
                'booking_id' => $booking->id, 'payment_id' => $payment->id, 'event' => $event, 'actor' => $event === 'payment_paid' ? 'system' : 'user',
                'idempotency_key' => 'seed-rev-evt-'.$payment->id.'-'.$i, 'metadata' => ['seed' => true], 'ip_address' => '127.0.0.1', 'user_agent' => 'DemoSeeder', 'created_at' => $at,
            ]);
        }

        return $booking;
    }
}
