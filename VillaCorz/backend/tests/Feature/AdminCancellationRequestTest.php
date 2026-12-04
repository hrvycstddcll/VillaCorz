<?php

namespace Tests\Feature;

use App\Mail\CancellationRequestDecisionMail;
use App\Models\Booking;
use App\Models\CancellationRequest;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;
use Tests\UsesSqliteInMemory;

class AdminCancellationRequestTest extends TestCase
{
    use RefreshDatabase;
    use UsesSqliteInMemory;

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

    private function makeBooking(User $owner, array $overrides = []): Booking
    {
        $booking = Booking::create(array_merge([
            'user_id' => $owner->id,
            'reference' => 'VC-ADM-'.strtoupper(uniqid()),
            'contact_name' => 'Guest',
            'contact_email' => $owner->email,
            'check_in' => now()->addDays(3),
            'check_out' => now()->addDays(5),
            'nights' => 2,
            'paid_days' => 2,
            'adults' => 2,
            'kids' => 0,
            'subtotal' => 3000,
            'total' => 3000,
            'currency' => 'PHP',
            'status' => 'confirmed',
            'payment_method' => 'GCash',
            'confirmed_at' => now(),
        ], $overrides));

        return $booking;
    }

    private function attachPaidPayment(Booking $booking): Payment
    {
        return Payment::create([
            'booking_id' => $booking->id,
            'reference' => 'PAY-'.strtoupper(uniqid()),
            'provider' => 'demo',
            'method' => 'GCash',
            'amount' => $booking->total,
            'currency' => 'PHP',
            'status' => 'paid',
            'qr_token_hash' => hash('sha256', uniqid('qr', true)),
            'qr_url' => 'https://example.test/pay/token',
            'qr_expires_at' => now()->addHour(),
            'paid_at' => now(),
        ]);
    }

    public function test_admin_can_approve_pending_request_and_mark_refund_pending(): void
    {
        Mail::fake();
        $admin = $this->makeUser('admin');
        $owner = $this->makeUser('customer');
        $booking = $this->makeBooking($owner);
        $payment = $this->attachPaidPayment($booking);
        $request = CancellationRequest::create([
            'booking_id' => $booking->id,
            'user_id' => $owner->id,
            'reason' => 'Emergency',
            'status' => 'pending',
        ]);

        $this->actingAs($admin)
            ->patchJson("/api/cancellation-requests/{$request->id}/approve", [
                'decision_notes' => 'Approved by admin',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'approved')
            ->assertJsonPath('data.refund_status', 'refund_pending');

        $this->assertSame('cancelled', $booking->fresh()->status);
        $this->assertSame('refund_pending', $payment->fresh()->status);
        $this->assertSame($admin->id, $request->fresh()->reviewed_by);
        Mail::assertSent(CancellationRequestDecisionMail::class);
    }

    public function test_approving_a_completed_refund_request_preserves_the_completed_booking(): void
    {
        Mail::fake();
        $admin = $this->makeUser('admin');
        $owner = $this->makeUser('customer');
        $checkOut = now()->subDays(2);
        $booking = $this->makeBooking($owner, [
            'check_in' => $checkOut->copy()->subDays(2),
            'check_out' => $checkOut,
            'completed_at' => $checkOut,
        ]);
        $payment = $this->attachPaidPayment($booking);
        $refundRequest = CancellationRequest::create([
            'booking_id' => $booking->id,
            'user_id' => $owner->id,
            'request_type' => CancellationRequest::TYPE_COMPLETED_REFUND,
            'reason' => 'Refund requested after the completed stay.',
            'status' => 'pending',
        ]);

        $this->actingAs($admin)
            ->patchJson("/api/cancellation-requests/{$refundRequest->id}/approve")
            ->assertOk()
            ->assertJsonPath('data.request_type', CancellationRequest::TYPE_COMPLETED_REFUND)
            ->assertJsonPath('data.refund_status', 'refund_pending');

        $this->assertSame('confirmed', $booking->fresh()->status);
        $this->assertTrue($booking->fresh()->isCompleted());
        $this->assertSame('refund_pending', $payment->fresh()->status);

        $this->actingAs($admin)
            ->patchJson("/api/cancellation-requests/{$refundRequest->id}/refund", [
                'refund_amount' => 3000,
                'refund_method' => 'GCash',
            ])
            ->assertOk()
            ->assertJsonPath('data.refund_status', 'refunded');

        $this->assertSame('confirmed', $booking->fresh()->status);
        $this->assertTrue($booking->fresh()->isCompleted());
        $this->assertSame('refunded', $payment->fresh()->status);
    }

    public function test_admin_cannot_approve_expired_booking_request(): void
    {
        $admin = $this->makeUser('admin');
        $owner = $this->makeUser('customer');
        $booking = $this->makeBooking($owner, ['status' => 'expired', 'confirmed_at' => null]);
        $request = CancellationRequest::create([
            'booking_id' => $booking->id,
            'user_id' => $owner->id,
            'reason' => 'Emergency',
            'status' => 'pending',
        ]);

        $this->actingAs($admin)
            ->patchJson("/api/cancellation-requests/{$request->id}/approve")
            ->assertStatus(422);

        $this->assertSame('pending', $request->fresh()->status);
    }

    public function test_admin_can_reject_pending_request(): void
    {
        Mail::fake();
        $admin = $this->makeUser('admin');
        $owner = $this->makeUser('customer');
        $booking = $this->makeBooking($owner);
        $request = CancellationRequest::create([
            'booking_id' => $booking->id,
            'user_id' => $owner->id,
            'reason' => 'Emergency',
            'status' => 'pending',
        ]);

        $this->actingAs($admin)
            ->patchJson("/api/cancellation-requests/{$request->id}/reject", [
                'decision_notes' => 'Insufficient proof',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'rejected');

        $this->assertSame('confirmed', $booking->fresh()->status);
        Mail::assertSent(CancellationRequestDecisionMail::class);
    }

    public function test_admin_can_mark_approved_refund_pending_as_refunded(): void
    {
        Mail::fake();
        $admin = $this->makeUser('admin');
        $owner = $this->makeUser('customer');
        $booking = $this->makeBooking($owner, ['status' => 'cancelled']);
        $payment = $this->attachPaidPayment($booking);
        $payment->forceFill(['status' => 'refund_pending'])->save();
        $request = CancellationRequest::create([
            'booking_id' => $booking->id,
            'user_id' => $owner->id,
            'reason' => 'Emergency',
            'status' => 'approved',
            'refund_status' => 'refund_pending',
            'refund_amount' => 3000,
        ]);

        $this->actingAs($admin)
            ->patchJson("/api/cancellation-requests/{$request->id}/refund", [
                'refund_amount' => 3000,
                'refund_method' => 'GCash',
            ])
            ->assertOk()
            ->assertJsonPath('data.refund_status', 'refunded');

        $this->assertSame('refunded', $payment->fresh()->status);
        $this->assertSame('refunded', $request->fresh()->refund_status);
        Mail::assertSent(CancellationRequestDecisionMail::class);
    }
}
