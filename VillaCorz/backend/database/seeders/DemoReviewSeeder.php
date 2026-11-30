<?php

namespace Database\Seeders;

use App\Models\Booking;
use App\Models\BookingRoom;
use App\Models\Service;
use App\Models\ServiceReview;
use App\Models\ServiceReviewImage;
use App\Models\User;
use App\Services\CloudinaryService;
use App\Support\StayPolicy;
use Database\Seeders\Concerns\AllocatesNonOverlappingStays;
use App\Support\StayTime;
use Illuminate\Database\Seeder;
use Illuminate\Http\UploadedFile;
use Throwable;

class DemoReviewSeeder extends Seeder
{
    use AllocatesNonOverlappingStays;

    private const REVIEWS_PER_ROOM = 8;

    private const IMAGE_DIRECTORY = 'C:\\Users\\Acer\\Downloads\\Reviews';

    private const REVIEW_IMAGE_FOLDER = 'villacorz/reviews';

    private const COMMENTS = [
        ['A quiet escape by the sea', 'The room was spotless and the sound of the waves made every night feel peaceful. We would happily stay again.'],
        ['Thoughtful details everywhere', 'Everything we needed was already prepared. The bed was comfortable, the space was calm, and the check-in was effortless.'],
        ['Perfect for a slow weekend', 'We loved waking up to the sea breeze and having coffee just steps from the shore. It felt private and restorative.'],
        ['Warm and welcoming stay', 'The team made us feel at home from arrival to checkout. The room was clean, bright, and exactly as described.'],
        ['Better than expected', 'The photos do not do the place justice. It was quiet, spacious, and close to everything we wanted to see.'],
        ['A memorable family stay', 'Our family had plenty of room to relax, and the location made it easy to spend the whole day by the water.'],
        ['Clean, comfortable, and serene', 'The room was beautifully maintained and the surroundings were peaceful. It was the reset we needed.'],
        ['Would book again', 'Great value for the location and comfort. Everything was simple, smooth, and genuinely enjoyable.'],
        ['A peaceful coastal hideaway', 'We appreciated how quiet the room was at night. Falling asleep to the ocean was the highlight of our trip.'],
        ['Exactly what we hoped for', 'Comfortable beds, a spotless bathroom, and a short walk to the beach. We left already planning our next visit.'],
    ];

    public function run(): void
    {
        $rooms = Service::where('kind', 'room')
            ->where('status', 'active')
            ->orderBy('id')
            ->get();

        $customers = User::where('email', 'like', '%@demo.villacorz.test')
            ->orderBy('id')
            ->get()
            ->values();

        if ($rooms->isEmpty() || $customers->isEmpty()) {
            return;
        }

        $images = app()->runningUnitTests() ? [] : $this->localImages();
        $occupied = $this->occupiedStayWindows();

        foreach ($rooms as $roomIndex => $room) {
            for ($slot = 0; $slot < self::REVIEWS_PER_ROOM; $slot++) {
                $customer = $customers->get(($roomIndex * 3 + $slot) % $customers->count());

                if (! $customer) {
                    continue;
                }

                $paidDays = 2;
                $preferredCheckIn = StayTime::parseLocal(
                    now()->subDays(6 + ($slot * 3))->subDays($paidDays)->toDateString(),
                    StayPolicy::defaultCheckInTime(),
                );
                $checkIn = $this->allocateStayWindow(
                    (int) $room->id,
                    $preferredCheckIn,
                    $paidDays,
                    $occupied,
                    (string) $room->kind,
                    'backward',
                );
                $checkOut = StayPolicy::checkOutFor($checkIn, $paidDays);
                $total = $this->stayTotal($room, $checkIn, $paidDays);
                $reference = 'VC-REVIEW-R'.$room->id.'-U'.$customer->id;

                $booking = Booking::firstOrCreate(
                    ['reference' => $reference],
                    [
                        'user_id' => $customer->id,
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
                        'confirmed_at' => $checkIn->copy()->subDays(4),
                        'completed_at' => $checkOut,
                    ],
                );

                // A booking that already existed may carry its original dates;
                // use those so review links stay attached to the real stay.
                $paidDays = (int) $booking->paid_days;
                $checkIn = StayTime::toCarbon($booking->check_in);
                $checkOut = StayTime::toCarbon($booking->check_out);
                $total = $this->stayTotal($room, $checkIn, $paidDays);
                $this->rememberStayWindow($occupied, (int) $room->id, $checkIn, $paidDays, (string) $room->kind);

                BookingRoom::firstOrCreate(
                    [
                        'booking_id' => $booking->id,
                        'service_id' => $room->id,
                    ],
                    [
                        'service_name' => $room->name,
                        'kind' => $room->kind,
                        'adults' => 2,
                        'kids' => 0,
                        'weekday_price' => $room->price,
                        'weekend_price' => $room->weekend_price ?? $room->price,
                        'line_total' => $total,
                    ],
                );

                [$title, $comment] = self::COMMENTS[($roomIndex + $slot) % count(self::COMMENTS)];
                $review = ServiceReview::updateOrCreate(
                    [
                        'user_id' => $customer->id,
                        'service_id' => $room->id,
                    ],
                    [
                        'booking_id' => $booking->id,
                        'rating' => 5,
                        'title' => $title,
                        'comment' => $comment,
                        'status' => 'published',
                    ],
                );

                $createdAt = $checkOut->copy()->addDay()->setTime(10, 0);
                ServiceReview::whereKey($review->id)->update([
                    'created_at' => $createdAt,
                    'updated_at' => $createdAt,
                ]);

                if ($slot < 2) {
                    $this->attachReviewImage($review, $images[($roomIndex * 2) + $slot] ?? null);
                }
            }
        }
    }

    private function stayTotal(Service $room, mixed $checkIn, int $paidDays): float
    {
        $weekdayPrice = (float) $room->price;
        $weekendPrice = (float) ($room->weekend_price ?? $room->price);
        $total = 0.0;

        foreach (StayPolicy::windows($checkIn, $paidDays) as $window) {
            $total += $window['is_weekend'] ? $weekendPrice : $weekdayPrice;
        }

        return round($total, 2);
    }

    private function localImages(): array
    {
        $paths = glob(self::IMAGE_DIRECTORY.DIRECTORY_SEPARATOR.'*') ?: [];
        $images = [];

        foreach ($paths as $path) {
            if (! is_file($path)) {
                continue;
            }

            $extension = strtolower(pathinfo($path, PATHINFO_EXTENSION));
            if (in_array($extension, ['jpg', 'jpeg', 'png', 'webp'], true)) {
                $images[] = $path;
            }
        }

        sort($images);

        return $images;
    }

    private function attachReviewImage(ServiceReview $review, ?string $path): void
    {
        if ($path === null || ! is_file($path)) {
            return;
        }

        $cloudinary = app(CloudinaryService::class);
        if (! $cloudinary->isConfigured()) {
            $this->command?->warn('Cloudinary is not configured; review images were skipped.');

            return;
        }

        $fileName = pathinfo($path, PATHINFO_FILENAME);
        $publicId = self::REVIEW_IMAGE_FOLDER.'/'.$fileName;

        try {
            $existing = ServiceReviewImage::where('public_id', $publicId)->first();

            if ($existing === null) {
                $file = new UploadedFile(
                    $path,
                    basename($path),
                    mime_content_type($path) ?: 'image/jpeg',
                    null,
                    true,
                );
                $uploaded = $cloudinary->upload($file, self::REVIEW_IMAGE_FOLDER, $fileName);
                $publicId = $uploaded['public_id'];
                $existing = ServiceReviewImage::create([
                    'service_review_id' => $review->id,
                    'image_url' => $uploaded['url'],
                    'public_id' => $uploaded['public_id'],
                    'sort_order' => 0,
                ]);
            }

            ServiceReviewImage::updateOrCreate(
                [
                    'service_review_id' => $review->id,
                    'public_id' => $publicId,
                ],
                [
                    'image_url' => $existing->image_url,
                    'sort_order' => 0,
                ],
            );
        } catch (Throwable) {
            $this->command?->warn('A review image could not be uploaded; seeding continued.');
        }
    }
}
