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
use Database\Seeders\Concerns\HasReviewSeedImages;
use Database\Seeders\Concerns\SeedsRealisticDemoData;
use Illuminate\Database\Seeder;

class DemoReviewSeeder extends Seeder
{
    use AllocatesNonOverlappingStays;
    use HasReviewSeedImages;
    use SeedsRealisticDemoData;

    private const REVIEWS_PER_ROOM = 6;

    private const REVIEWS = [
        ['Sulit for a barkada trip', 'We booked two rooms for six people and it worked out well. The aircon was cold, may TV and private CR, and parking was easy. Staff were very accommodating.', 5],
        ['Malinis and maaliwalas', 'The room smelled clean when we arrived, and the beds were comfortable. Walking distance lang to the shore, so we watched the sunset before dinner.', 5],
        ['Perfect for our family', 'We stayed with my parents and two kids. There was enough space for everyone, and the aircon kept the room cool even at noon. The kids loved the beach.', 5],
        ['Nice stay, slow wifi', 'The room was clean and the staff were friendly. The wifi was a bit slow in the evening, but everything else was fine. We would still come back.', 4],
        ['Easy booking and check-in', 'Booked online and paid via GCash. The confirmation came quickly, and check-in took only a few minutes. The room looked exactly like the photos.', 5],
        ['Quiet and relaxing', 'We wanted a quiet weekend and got exactly that. The place was peaceful at night, and the staff checked on us without being intrusive. The private CR was a big plus.', 5],
        ['Great for our team outing', 'We rented several rooms for a small team outing. The common area was spacious enough for dinner, and the rooms stayed cool. Everyone had a comfortable night.', 5],
        ['Worth the drive', 'The location is a bit far from the main road, but it was worth it. The beach was clean, the room was tidy, and the whole place felt safe.', 5],
        ['Good value, ask for towels', 'The room was comfortable and the aircon worked well. We had to ask for extra towels, but the staff brought them right away. Good value for the price.', 4],
        ['I would book this room again', 'Simple but very clean, and the bed was surprisingly comfortable. The free parking and strong water pressure were nice touches. We had a relaxing stay.', 5],
        ['Celebrated my mom\'s birthday here', 'The staff helped us set up a small surprise for my mom. The room was clean and the common area was perfect for dinner. Thank you for taking care of us.', 5],
        ['Chill beach weekend', 'We spent most of the day by the water and came back to a cool, clean room. The shower had good pressure and the bed was comfortable. Exactly what we needed.', 5],
        ['Came back after last year', 'This was our second stay and it still feels well kept. The room was clean, the aircon was cold, and the beach was just a short walk away. We will return.', 5],
        ['Good for a quick escape', 'We only stayed one night but it was enough to recharge. Check-in was fast, the bed was comfortable, and the surroundings were quiet. Sulit ang bayad.', 5],
        ['Friendly staff, clean rooms', 'The staff greeted us warmly and even helped carry our bags. The room was spotless, and the private CR was clean. We felt at home during our stay.', 5],
    ];

    public function run(): void
    {
        $rooms = Service::where('kind', 'room')->where('status', 'active')->orderBy('id')->get();
        $customers = User::whereIn('email', collect($this->realisticCustomers())->pluck(2))->orderBy('id')->get();
        if ($rooms->isEmpty() || $customers->isEmpty()) return;

        $occupied = $this->occupiedStayWindows();
        $reviewImages = $this->reviewSeedImages();

        foreach ($rooms as $roomIndex => $room) {
            $roomImages = $reviewImages[$room->name] ?? [];

            for ($slot = 0; $slot < self::REVIEWS_PER_ROOM; $slot++) {
                $customer = $customers[($roomIndex * 2 + $slot) % $customers->count()];
                $paidDays = 1 + ($slot % 2);
                $preferred = $this->stayCheckIn(now()->subDays(12 + ($slot * 7) + $roomIndex)->toDateString(), '14:00');
                $checkIn = $this->allocateStayWindow((int) $room->id, $preferred, $paidDays, $occupied, (string) $room->kind, 'backward');
                $checkOut = StayPolicy::checkOutFor($checkIn, $paidDays);
                $reference = $this->demoRef('VC-REV', $room->id.'-'.$customer->id.'-'.$slot);
                $booking = $this->ensurePaidCompletedBooking($customer, $room, $reference, $checkIn, $checkOut, $paidDays, $slot);

                [$title, $comment, $rating] = self::REVIEWS[($roomIndex * self::REVIEWS_PER_ROOM + $slot) % count(self::REVIEWS)];
                $review = ServiceReview::updateOrCreate(
                    ['user_id' => $customer->id, 'service_id' => $room->id],
                    ['booking_id' => $booking->id, 'rating' => $rating, 'title' => $title, 'comment' => $comment, 'status' => 'published']
                );
                $reviewAt = $checkOut->copy()->addHours(18 + $slot);
                ServiceReview::whereKey($review->id)->update(['created_at' => $reviewAt, 'updated_at' => $reviewAt]);

                ServiceReviewImage::where('service_review_id', $review->id)->delete();
                $image = $roomImages[$slot] ?? null;

                if ($image !== null) {
                    ServiceReviewImage::create([
                        'service_review_id' => $review->id,
                        'image_url' => $image['url'],
                        'public_id' => $image['public_id'],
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
