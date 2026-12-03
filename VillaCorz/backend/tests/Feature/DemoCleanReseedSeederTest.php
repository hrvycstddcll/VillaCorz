<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Payment;
use App\Models\Service;
use App\Models\ServiceReview;
use App\Models\User;
use Database\Seeders\DemoCleanReseedSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class DemoCleanReseedSeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_clean_reseed_preserves_reviews_and_accounts_while_refreshing_demo_tables(): void
    {
        $this->seed(\Database\Seeders\DatabaseSeeder::class);
        $this->seed(\Database\Seeders\DemoReviewSeeder::class);

        $usersBefore = User::orderBy('id')->pluck('id')->all();
        $servicesBefore = Service::orderBy('id')->pluck('id')->all();
        $reviewsBefore = $this->reviewSnapshot();

        $this->seed(DemoCleanReseedSeeder::class);

        $this->assertSame($usersBefore, User::orderBy('id')->pluck('id')->all());
        $this->assertSame($servicesBefore, Service::orderBy('id')->pluck('id')->all());
        $this->assertSame($reviewsBefore, $this->reviewSnapshot());

        foreach (['bookings', 'booking_rooms', 'payments', 'payment_events', 'cancellation_requests', 'user_phone_numbers', 'activity_logs', 'page_views', 'contact_submissions', 'scheduled_report_exports'] as $table) {
            $this->assertGreaterThan(0, DB::table($table)->count(), $table);
        }
        $this->assertGreaterThan(0, Payment::whereIn('status', ['paid', 'refund_pending', 'refunded'])->count());
    }

    private function reviewSnapshot(): array
    {
        return ServiceReview::orderBy('id')->get()->map(fn (ServiceReview $review) => [
            'id' => $review->id, 'service_id' => $review->service_id, 'user_id' => $review->user_id,
            'rating' => $review->rating, 'title' => $review->title, 'comment' => $review->comment, 'status' => $review->status,
        ])->all();
    }
}
