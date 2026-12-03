<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;
use Tests\UsesSqliteInMemory;

class AdminRefundTest extends TestCase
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
        return Booking::create(array_merge([
            'user_id' => $owner->id,
            'reference' => 'VC-RFD-'.strtoupper(uniqid()),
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
    }

    private function attachPaidPayment(Booking $booking): Payment
    {
        return Payment::create([
            'booking_id' => $booking->id,
            'reference' => 'PAY-'.strtoupper(uniqid()),
            'provider' => 'demo',
            'method' => 'GCash',
            'amount' => $booking->total,
            'refunded_amount' => 0,
            'currency' => 'PHP',
            'status' => 'paid',
            'qr_token_hash' => hash('sha256', uniqid('qr', true)),
            'qr_url' => 'https://example.test/pay/token',
            'qr_expires_at' => now()->addHour(),
            'paid_at' => now(),
        ]);
    }

    public function test_admin_can_refund_paid_payment_and_booking_is_cancelled(): void
    {
        $admin = $this->makeUser('admin');
        $owner = $this->makeUser('customer');
        $booking = $this->makeBooking($owner);
        $payment = $this->attachPaidPayment($booking);

        $this->actingAs($admin)
            ->postJson("/api/payments/{$payment->reference}/refunds", [
                'amount' => 3000,
                'method' => 'GCash',
                'reason' => 'Guest request',
            ])
            ->assertOk()
            ->assertJsonPath('data.payment.status', 'refunded')
            ->assertJsonPath('data.payment.booking_status', 'cancelled');

        $this->assertSame('cancelled', $booking->fresh()->status);
        $this->assertSame('refunded', $payment->fresh()->status);
        $this->assertDatabaseHas('refunds', ['payment_id' => $payment->id, 'amount' => '3000.00']);
    }

    public function test_refund_amount_cannot_exceed_remaining(): void
    {
        $admin = $this->makeUser('admin');
        $owner = $this->makeUser('customer');
        $booking = $this->makeBooking($owner);
        $payment = $this->attachPaidPayment($booking);

        $this->actingAs($admin)
            ->postJson("/api/payments/{$payment->reference}/refunds", ['amount' => 5000])
            ->assertStatus(422);
    }
}
