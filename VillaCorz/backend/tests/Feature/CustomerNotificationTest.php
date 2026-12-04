<?php

namespace Tests\Feature;

use App\Models\User;
use App\Notifications\CustomerBookingNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CustomerNotificationTest extends TestCase
{
    use RefreshDatabase;

    public function test_customers_can_list_and_manage_only_their_notifications(): void
    {
        $user = User::factory()->create();
        $otherUser = User::factory()->create();

        $user->notify(new CustomerBookingNotification(
            title: 'Booking created',
            message: 'Your reservation is awaiting payment.',
            type: 'booking_created',
            reference: 'VC-TEST-1',
        ));
        $user->notify(new CustomerBookingNotification(
            title: 'Payment confirmed',
            message: 'Your reservation is confirmed.',
            type: 'payment_confirmed',
            reference: 'VC-TEST-1',
        ));
        $otherUser->notify(new CustomerBookingNotification(
            title: 'Other customer update',
            message: 'This notification belongs to another customer.',
            type: 'booking_created',
            reference: 'VC-TEST-2',
        ));

        $this->actingAs($user)
            ->getJson('/api/notifications')
            ->assertOk()
            ->assertJsonPath('data.unread_count', 2)
            ->assertJsonCount(2, 'data.notifications');

        $notification = $user->notifications()->latest()->firstOrFail();

        $this->actingAs($user)
            ->postJson("/api/notifications/{$notification->id}/read")
            ->assertOk()
            ->assertJsonPath('data.unread_count', 1);

        $otherNotification = $otherUser->notifications()->firstOrFail();

        $this->actingAs($user)
            ->postJson("/api/notifications/{$otherNotification->id}/read")
            ->assertNotFound();

        $this->actingAs($user)
            ->postJson('/api/notifications/read-all')
            ->assertOk()
            ->assertJsonPath('data.unread_count', 0);

        $this->assertSame(0, $user->unreadNotifications()->count());
        $this->assertSame(1, $otherUser->unreadNotifications()->count());
    }
}
