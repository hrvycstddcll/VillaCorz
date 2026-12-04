<?php

namespace Tests\Feature;

use App\Mail\AdminReportExport;
use App\Models\ActivityLog;
use App\Models\Booking;
use App\Models\BookingRoom;
use App\Models\ContactSubmission;
use App\Models\PageView;
use App\Models\Payment;
use App\Models\ScheduledReportExport;
use App\Models\User;
use Carbon\Carbon;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class AdminReportsTest extends TestCase
{
    use RefreshDatabase;

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        CarbonImmutable::setTestNow();
        parent::tearDown();
    }

    private function makeUser(string $role): User
    {
        return User::create([
            'firstname' => ucfirst($role),
            'lastname' => 'User',
            'email' => $role.'-'.uniqid().'@example.com',
            'password' => 'password',
            'role' => $role,
        ]);
    }

    private function makeContact(string $createdAt): ContactSubmission
    {
        $submission = ContactSubmission::create([
            'name' => 'Guest',
            'email' => 'guest-'.uniqid().'@example.com',
            'message' => 'Calendar range check.',
        ]);

        $submission->forceFill(['created_at' => $createdAt])->saveQuietly();

        return $submission;
    }

    private function makeBooking(string $reference, string $createdAt): Booking
    {
        $user = $this->makeUser('customer');
        $booking = Booking::create([
            'user_id' => $user->id,
            'reference' => $reference,
            'contact_name' => $user->firstname.' '.$user->lastname,
            'contact_email' => $user->email,
            'check_in' => now()->addDay()->toDateString(),
            'check_out' => now()->addDays(2)->toDateString(),
            'nights' => 1,
            'paid_days' => 1,
            'adults' => 1,
            'kids' => 0,
            'subtotal' => 1000,
            'total' => 1000,
            'currency' => 'PHP',
            'status' => 'confirmed',
        ]);

        $booking->forceFill(['created_at' => $createdAt])->saveQuietly();

        return $booking;
    }

    private function makePayment(string $reference, string $paidAt, float $amount, string $status = 'paid'): Payment
    {
        $booking = $this->makeBooking($reference, $paidAt);

        return Payment::create([
            'booking_id' => $booking->id,
            'reference' => 'PAY-'.$reference,
            'provider' => 'demo',
            'method' => 'GCash',
            'amount' => $amount,
            'currency' => 'PHP',
            'status' => $status,
            'idempotency_key' => 'report-'.$reference,
            'qr_token_hash' => hash('sha256', $reference),
            'qr_url' => 'http://localhost/pay/'.$reference,
            'qr_expires_at' => now()->addHour(),
            'paid_at' => $paidAt,
        ]);
    }

    public function test_report_rows_and_contact_read_action_are_admin_only(): void
    {
        $admin = $this->makeUser('admin');
        $submission = ContactSubmission::create([
            'name' => 'Guest',
            'email' => 'guest@example.com',
            'message' => 'Question about a stay.',
        ]);

        $this->getJson('/api/reports?report=contacts')->assertUnauthorized();
        $this->actingAs($this->makeUser('customer'))
            ->getJson('/api/reports?report=contacts')
            ->assertForbidden();

        $this->actingAs($admin)
            ->getJson('/api/reports?report=contacts&status=unread')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.status', 'unread')
            ->assertJsonPath('data.0.detail', 'Question about a stay.');

        $this->actingAs($admin)
            ->patchJson("/api/reports/contacts/{$submission->id}/read")
            ->assertOk();

        $this->actingAs($admin)
            ->getJson('/api/reports?report=contacts&status=unread')
            ->assertOk()
            ->assertJsonPath('meta.total', 0);
    }

    public function test_ticket_verification_is_admin_only_and_checks_the_exact_booking(): void
    {
        $payment = $this->makePayment('VC-TICKET-VALID', '2026-10-01 10:00:00', 1250);
        $booking = $payment->booking;
        BookingRoom::create([
            'booking_id' => $booking->id,
            'service_name' => 'Ocean View Room',
            'kind' => 'room',
            'adults' => 2,
            'kids' => 0,
            'additional_heads' => 0,
            'weekday_price' => 1250,
            'weekend_price' => 1250,
            'additional_head_weekday_price' => 0,
            'additional_head_weekend_price' => 0,
            'additional_head_total' => 0,
            'line_total' => 1250,
        ]);
        $admin = $this->makeUser('admin');

        $this->getJson('/api/reports/tickets/VC-TICKET-VALID')
            ->assertUnauthorized();

        $this->actingAs($this->makeUser('customer'))
            ->getJson('/api/reports/tickets/VC-TICKET-VALID')
            ->assertForbidden();

        $this->actingAs($admin)
            ->getJson('/api/reports/tickets/VC-TICKET-VALID')
            ->assertOk()
            ->assertJsonPath('data.exists', true)
            ->assertJsonPath('data.valid', true)
            ->assertJsonPath('data.guest_name', 'Customer User')
            ->assertJsonPath('data.room_names.0', 'Ocean View Room')
            ->assertJsonPath('data.booking_status', 'confirmed')
            ->assertJsonPath('data.payment_status', 'paid');

        $this->actingAs($admin)
            ->getJson('/api/reports/tickets/VC-TICKET-VALID-extra')
            ->assertOk()
            ->assertJsonPath('data.exists', false)
            ->assertJsonPath('data.valid', false);
    }

    public function test_ticket_verification_rejects_cancelled_bookings(): void
    {
        $payment = $this->makePayment('VC-TICKET-CANCELLED', '2026-10-01 10:00:00', 1250);
        $payment->booking->update(['status' => 'cancelled']);
        $admin = $this->makeUser('admin');

        $this->actingAs($admin)
            ->getJson('/api/reports/tickets/VC-TICKET-CANCELLED')
            ->assertOk()
            ->assertJsonPath('data.exists', true)
            ->assertJsonPath('data.valid', false)
            ->assertJsonPath('data.booking_status', 'cancelled')
            ->assertJsonPath('data.payment_status', 'paid');
    }

    public function test_revenue_comparison_returns_complete_daily_paid_totals_and_is_admin_only(): void
    {
        $admin = $this->makeUser('admin');
        $this->makePayment('VC-CURRENT-ONE', '2026-10-01 10:00:00', 25);
        $this->makePayment('VC-CURRENT-TWO', '2026-10-02 10:00:00', 75);
        $this->makePayment('VC-PREVIOUS-ONE', '2026-09-29 10:00:00', 15);
        $this->makePayment('VC-PENDING', '2026-10-01 11:00:00', 900, 'pending');

        $params = http_build_query([
            'current_from' => '2026-10-01',
            'current_to' => '2026-10-02',
            'previous_from' => '2026-09-29',
            'previous_to' => '2026-09-30',
        ]);

        $this->getJson("/api/reports/revenue-comparison?{$params}")
            ->assertUnauthorized();

        $response = $this->actingAs($admin)
            ->getJson("/api/reports/revenue-comparison?{$params}")
            ->assertOk()
            ->assertJsonPath('data.current.revenue', 100)
            ->assertJsonPath('data.current.paid_count', 2)
            ->assertJsonPath('data.current.series.0.date', '2026-10-01')
            ->assertJsonPath('data.current.series.0.revenue', 25)
            ->assertJsonPath('data.current.series.1.revenue', 75)
            ->assertJsonPath('data.previous.revenue', 15)
            ->assertJsonPath('data.previous.paid_count', 1)
            ->assertJsonPath('data.previous.series.1.revenue', 0);

        $this->assertCount(2, $response->json('data.current.series'));
        $this->assertDatabaseHas('payments', [
            'reference' => 'PAY-VC-PENDING',
            'status' => 'pending',
        ]);
    }

    public function test_revenue_comparison_requires_matching_windows_of_at_most_366_days(): void
    {
        $admin = $this->makeUser('admin');

        $this->actingAs($admin)
            ->getJson('/api/reports/revenue-comparison?current_from=2026-10-01&current_to=2026-10-03&previous_from=2026-09-30&previous_to=2026-10-01')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['current_to']);

        $this->getJson('/api/reports/revenue-comparison?current_from=2025-01-01&current_to=2026-01-02&previous_from=2024-01-01&previous_to=2025-01-02')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['current_to']);
    }

    public function test_unread_contact_count_is_admin_only_and_updates_when_messages_are_read(): void
    {
        $admin = $this->makeUser('admin');
        $first = ContactSubmission::create([
            'name' => 'Guest',
            'email' => 'first@example.com',
            'message' => 'First question.',
        ]);
        $second = ContactSubmission::create([
            'name' => 'Guest',
            'email' => 'second@example.com',
            'message' => 'Second question.',
        ]);

        $this->getJson('/api/reports/contacts/unread-count')->assertUnauthorized();
        $this->actingAs($this->makeUser('customer'))
            ->getJson('/api/reports/contacts/unread-count')
            ->assertForbidden();

        $this->actingAs($admin)
            ->getJson('/api/reports/contacts/unread-count')
            ->assertOk()
            ->assertJsonPath('data.count', 2);

        $this->actingAs($admin)
            ->patchJson("/api/reports/contacts/{$first->id}/read")
            ->assertOk();

        $this->actingAs($admin)
            ->getJson('/api/reports/contacts/unread-count')
            ->assertOk()
            ->assertJsonPath('data.count', 1);

        $this->actingAs($admin)
            ->patchJson("/api/reports/contacts/{$second->id}/read")
            ->assertOk();

        $this->actingAs($admin)
            ->getJson('/api/reports/contacts/unread-count')
            ->assertOk()
            ->assertJsonPath('data.count', 0);
    }

    public function test_admin_can_schedule_and_cancel_a_report_export(): void
    {
        $admin = $this->makeUser('admin');

        $response = $this->actingAs($admin)
            ->postJson('/api/reports/schedules', [
                'email' => 'reports@example.com',
                'report' => 'revenue',
                'frequency' => 'weekly',
            ])
            ->assertCreated()
            ->assertJsonPath('data.email', 'reports@example.com');

        $scheduleId = $response->json('data.id');
        $this->assertDatabaseHas('scheduled_report_exports', [
            'id' => $scheduleId,
            'user_id' => $admin->id,
            'report' => 'revenue',
            'frequency' => 'weekly',
            'active' => true,
        ]);

        $this->actingAs($admin)
            ->deleteJson("/api/reports/schedules/{$scheduleId}")
            ->assertOk();

        $this->assertDatabaseMissing('scheduled_report_exports', ['id' => $scheduleId]);
    }

    public function test_scheduled_report_list_is_scoped_to_the_current_admin(): void
    {
        $admin = $this->makeUser('admin');
        $otherAdmin = $this->makeUser('admin');
        ScheduledReportExport::create([
            'user_id' => $otherAdmin->id,
            'email' => 'private@example.com',
            'report' => 'bookings',
            'frequency' => 'monthly',
            'next_run_at' => now()->addMonth(),
        ]);

        $this->actingAs($admin)
            ->getJson('/api/reports/schedules')
            ->assertOk()
            ->assertJsonCount(0, 'data');
    }

    public function test_due_scheduled_exports_are_emailed_and_advanced(): void
    {
        Mail::fake();
        $admin = $this->makeUser('admin');
        $schedule = ScheduledReportExport::create([
            'user_id' => $admin->id,
            'email' => 'reports@example.com',
            'report' => 'revenue',
            'frequency' => 'weekly',
            'next_run_at' => now()->subMinute(),
        ]);

        $this->artisan('reports:send-scheduled')->assertSuccessful();

        Mail::assertSent(AdminReportExport::class, function (AdminReportExport $mail) {
            return $mail->hasTo('reports@example.com')
                && $mail->report === 'revenue'
                && $mail->frequency === 'weekly'
                && str_contains($mail->filename, '.csv');
        });
        $this->assertTrue($schedule->fresh()->next_run_at->isFuture());
    }

    public function test_guest_traffic_and_check_in_reports_support_dashboard_drilldown_filters(): void
    {
        $admin = $this->makeUser('admin');
        $guest = $this->makeUser('customer');
        PageView::create([
            'path' => '/rooms',
            'session_hash' => hash('sha256', 'test-session'),
            'referrer' => 'https://example.test/',
        ]);
        $booking = Booking::create([
            'user_id' => $guest->id,
            'reference' => 'VC-CHECKIN-001',
            'contact_name' => $guest->firstname.' '.$guest->lastname,
            'contact_email' => $guest->email,
            'check_in' => now()->toDateString(),
            'check_out' => now()->addDay()->toDateString(),
            'nights' => 1,
            'paid_days' => 1,
            'adults' => 1,
            'kids' => 0,
            'subtotal' => 1000,
            'total' => 1000,
            'currency' => 'PHP',
            'status' => 'confirmed',
        ]);
        $booking->forceFill(['created_at' => now()->subDays(10)])->saveQuietly();
        $today = now()->toDateString();

        $this->actingAs($admin)
            ->getJson("/api/reports?report=guests&from={$today}&to={$today}&search=".urlencode($guest->email))
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.detail', $guest->email);

        $this->actingAs($admin)
            ->getJson("/api/reports?report=traffic&from={$today}&to={$today}&search=rooms")
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.label', '/rooms');

        $this->actingAs($admin)
            ->getJson("/api/reports?report=bookings&date_field=check_in&status=check_ins&from={$today}&to={$today}")
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.reference', 'VC-CHECKIN-001');
    }

    public function test_bookings_report_search_matches_room_names(): void
    {
        $admin = $this->makeUser('admin');
        $guest = $this->makeUser('customer');

        $matchingBooking = Booking::create([
            'user_id' => $guest->id,
            'reference' => 'VC-ROOM-001',
            'contact_name' => $guest->firstname.' '.$guest->lastname,
            'contact_email' => $guest->email,
            'check_in' => now()->toDateString(),
            'check_out' => now()->addDay()->toDateString(),
            'nights' => 1,
            'paid_days' => 1,
            'adults' => 1,
            'kids' => 0,
            'subtotal' => 1000,
            'total' => 1000,
            'currency' => 'PHP',
            'status' => 'confirmed',
        ]);
        BookingRoom::create([
            'booking_id' => $matchingBooking->id,
            'service_name' => 'Ocean View Room',
            'weekday_price' => 1000,
            'weekend_price' => 1000,
            'line_total' => 1000,
        ]);

        $otherBooking = Booking::create([
            'user_id' => $guest->id,
            'reference' => 'VC-ROOM-002',
            'contact_name' => $guest->firstname.' '.$guest->lastname,
            'contact_email' => $guest->email,
            'check_in' => now()->toDateString(),
            'check_out' => now()->addDay()->toDateString(),
            'nights' => 1,
            'paid_days' => 1,
            'adults' => 1,
            'kids' => 0,
            'subtotal' => 1000,
            'total' => 1000,
            'currency' => 'PHP',
            'status' => 'confirmed',
        ]);
        BookingRoom::create([
            'booking_id' => $otherBooking->id,
            'service_name' => 'Garden Suite',
            'weekday_price' => 1000,
            'weekend_price' => 1000,
            'line_total' => 1000,
        ]);

        $this->actingAs($admin)
            ->getJson('/api/reports?report=bookings&search=Ocean')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.reference', 'VC-ROOM-001')
            ->assertJsonPath('data.0.detail', 'Ocean View Room');
    }

    public function test_report_range_filters_use_calendar_windows(): void
    {
        Carbon::setTestNow('2026-11-18 12:00:00');
        CarbonImmutable::setTestNow('2026-11-18 12:00:00');
        $admin = $this->makeUser('admin');
        $this->makeContact('2026-11-18 12:00:00');
        $this->makeContact('2026-11-10 12:00:00');
        $this->makeContact('2026-10-20 12:00:00');
        $this->makeContact('2025-12-31 12:00:00');

        $this->actingAs($admin)
            ->getJson('/api/reports?report=contacts&range=week')
            ->assertOk()
            ->assertJsonPath('meta.total', 1);

        $this->actingAs($admin)
            ->getJson('/api/reports?report=contacts&range=month')
            ->assertOk()
            ->assertJsonPath('meta.total', 2);

        $this->actingAs($admin)
            ->getJson('/api/reports?report=contacts&range=year')
            ->assertOk()
            ->assertJsonPath('meta.total', 3);

        $this->actingAs($admin)
            ->getJson('/api/reports?report=contacts&range=week&from=2026-10-20&to=2026-10-20')
            ->assertOk()
            ->assertJsonPath('meta.total', 1);
    }

    public function test_activity_log_report_range_uses_calendar_windows(): void
    {
        Carbon::setTestNow('2026-11-18 12:00:00');
        CarbonImmutable::setTestNow('2026-11-18 12:00:00');
        $admin = $this->makeUser('admin');
        $weekLog = ActivityLog::create([
            'user_id' => $admin->id,
            'action' => 'login',
            'description' => 'Week log',
        ]);
        $weekLog->forceFill(['created_at' => '2026-11-18 12:00:00'])->saveQuietly();
        $monthLog = ActivityLog::create([
            'user_id' => $admin->id,
            'action' => 'login',
            'description' => 'Month log',
        ]);
        $monthLog->forceFill(['created_at' => '2026-11-10 12:00:00'])->saveQuietly();

        $this->actingAs($admin)
            ->getJson('/api/activity-logs?range=week')
            ->assertOk()
            ->assertJsonPath('total', 1);

        $this->actingAs($admin)
            ->getJson('/api/activity-logs?range=month')
            ->assertOk()
            ->assertJsonPath('total', 2);
    }

    public function test_weekly_scheduled_export_uses_previous_completed_calendar_week(): void
    {
        Mail::fake();
        Carbon::setTestNow('2026-11-15 08:00:00');
        CarbonImmutable::setTestNow('2026-11-15 08:00:00');
        $admin = $this->makeUser('admin');
        ScheduledReportExport::create([
            'user_id' => $admin->id,
            'email' => 'weekly@example.com',
            'report' => 'bookings',
            'frequency' => 'weekly',
            'next_run_at' => now()->subMinute(),
        ]);
        $previous = $this->makeBooking('VC-PREV-WEEK', '2026-11-10 12:00:00');
        $current = $this->makeBooking('VC-CURRENT-WEEK', '2026-11-15 12:00:00');

        $this->artisan('reports:send-scheduled')->assertSuccessful();

        Mail::assertSent(AdminReportExport::class, function (AdminReportExport $mail) use ($previous, $current) {
            return $mail->hasTo('weekly@example.com')
                && str_contains($mail->csv, $previous->reference)
                && ! str_contains($mail->csv, $current->reference);
        });
    }

    public function test_monthly_scheduled_export_uses_previous_completed_calendar_month(): void
    {
        Mail::fake();
        Carbon::setTestNow('2026-11-01 08:00:00');
        CarbonImmutable::setTestNow('2026-11-01 08:00:00');
        $admin = $this->makeUser('admin');
        ScheduledReportExport::create([
            'user_id' => $admin->id,
            'email' => 'monthly@example.com',
            'report' => 'bookings',
            'frequency' => 'monthly',
            'next_run_at' => now()->subMinute(),
        ]);
        $previous = $this->makeBooking('VC-PREV-MONTH', '2026-10-15 12:00:00');
        $current = $this->makeBooking('VC-CURRENT-MONTH', '2026-11-15 12:00:00');

        $this->artisan('reports:send-scheduled')->assertSuccessful();

        Mail::assertSent(AdminReportExport::class, function (AdminReportExport $mail) use ($previous, $current) {
            return $mail->hasTo('monthly@example.com')
                && str_contains($mail->csv, $previous->reference)
                && ! str_contains($mail->csv, $current->reference);
        });
    }
}
