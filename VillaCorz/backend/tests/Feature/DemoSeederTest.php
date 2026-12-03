<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\BookingAddOn;
use App\Models\CancellationProof;
use App\Models\CancellationRequest;
use App\Models\PageView;
use App\Models\Payment;
use App\Models\Refund;
use App\Models\Service;
use App\Models\ServiceReview;
use App\Models\User;
use Database\Seeders\DemoReseedSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class DemoSeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_reseed_populates_realistic_demo_data(): void
    {
        $this->seedBaseline();

        $this->seed(DemoReseedSeeder::class);

        $this->assertSame(14, User::count());
        $this->assertSame(6, Service::count());
        $this->assertGreaterThanOrEqual(20, ServiceReview::count());
        $this->assertTrue(ServiceReview::query()->where('status', 'published')->exists());

        foreach (['bookings', 'booking_rooms', 'payments', 'payment_events', 'cancellation_requests', 'user_phone_numbers', 'activity_logs', 'page_views', 'contact_submissions', 'scheduled_report_exports'] as $table) {
            $this->assertGreaterThan(0, DB::table($table)->count(), $table);
        }

        $this->assertGreaterThan(0, BookingAddOn::count(), 'booking_add_ons');
        $this->assertGreaterThan(0, Refund::count(), 'refunds');
        $this->assertGreaterThan(0, CancellationProof::count(), 'cancellation_proofs');

        $this->assertTrue(Payment::whereIn('status', ['paid', 'pending', 'expired', 'refund_pending', 'refunded'])->exists());
        $this->assertTrue(CancellationRequest::whereIn('status', ['pending', 'approved', 'rejected'])->exists());

        $this->assertDatabaseMissing('bookings', ['contact_name' => '[DEMO] Maria Santos']);
        $this->assertSame(0, Booking::where('contact_name', 'like', '[DEMO]%')->count());

        $paidRevenue = (float) Payment::where('status', 'paid')->sum(DB::raw('amount - refunded_amount'));
        $this->assertGreaterThan(0, $paidRevenue);

        $this->assertTrue(PageView::where('created_at', '<=', now())->exists());
    }

    private function seedBaseline(): void
    {
        $this->seed(\Database\Seeders\DatabaseSeeder::class);
    }
}
