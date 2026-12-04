<?php

namespace Tests\Feature;

use App\Models\SiteUpdate;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SiteUpdateTest extends TestCase
{
    use RefreshDatabase;

    public function test_public_feed_only_returns_published_updates(): void
    {
        $admin = $this->makeUser('admin');
        $published = SiteUpdate::create([
            'created_by' => $admin->id,
            'title' => 'Summer escape',
            'category' => 'offer',
            'content' => 'Book a stay this summer.',
            'is_published' => true,
            'published_at' => now()->subMinute(),
        ]);
        SiteUpdate::create([
            'created_by' => $admin->id,
            'title' => 'Coming soon',
            'category' => 'update',
            'content' => 'This is not public yet.',
            'is_published' => false,
        ]);

        $this->getJson('/api/updates')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $published->id)
            ->assertJsonPath('data.0.category', 'offer');
    }

    public function test_only_admins_can_create_manage_or_delete_updates(): void
    {
        $payload = [
            'title' => 'Beach house news',
            'category' => 'update',
            'content' => 'We have a new announcement.',
            'is_published' => true,
        ];

        $this->postJson('/api/admin/updates', $payload)->assertUnauthorized();

        $customer = $this->makeUser('customer');
        $this->actingAs($customer)
            ->getJson('/api/admin/updates')
            ->assertForbidden();
        $this->actingAs($customer)
            ->postJson('/api/admin/updates', $payload)
            ->assertForbidden();

        $admin = $this->makeUser('admin');
        $create = $this->actingAs($admin)
            ->postJson('/api/admin/updates', $payload)
            ->assertCreated()
            ->assertJsonPath('data.title', 'Beach house news')
            ->assertJsonPath('data.is_published', true);

        $updateId = $create->json('data.id');
        $this->assertDatabaseHas('site_updates', [
            'id' => $updateId,
            'created_by' => $admin->id,
            'is_published' => true,
        ]);

        $this->actingAs($admin)
            ->postJson("/api/admin/updates/{$updateId}", [
                ...$payload,
                'title' => 'Updated announcement',
                'is_published' => false,
            ])
            ->assertOk()
            ->assertJsonPath('data.title', 'Updated announcement')
            ->assertJsonPath('data.published_at', null);

        $this->actingAs($admin)
            ->deleteJson("/api/admin/updates/{$updateId}")
            ->assertOk();

        $this->assertDatabaseMissing('site_updates', ['id' => $updateId]);
    }

    public function test_publishing_and_validation_are_enforced(): void
    {
        $admin = $this->makeUser('admin');
        $update = SiteUpdate::create([
            'created_by' => $admin->id,
            'title' => 'Draft',
            'category' => 'update',
            'content' => 'Draft content.',
            'is_published' => false,
        ]);

        $publish = $this->actingAs($admin)
            ->patchJson("/api/admin/updates/{$update->id}/status", [
                'is_published' => true,
            ])
            ->assertOk()
            ->assertJsonPath('data.is_published', true);
        $this->assertNotNull($publish->json('data.published_at'));

        $this->actingAs($admin)
            ->postJson('/api/admin/updates', [
                'title' => '   ',
                'category' => 'other',
                'content' => '',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['title', 'category', 'content']);
    }

    public function test_publishing_a_new_post_hides_the_previous_homepage_post(): void
    {
        $admin = $this->makeUser('admin');
        $previous = SiteUpdate::create([
            'created_by' => $admin->id,
            'title' => 'Previous announcement',
            'category' => 'update',
            'content' => 'This post should be hidden.',
            'is_published' => true,
            'published_at' => now()->subDay(),
        ]);

        $newPost = $this->actingAs($admin)
            ->postJson('/api/admin/updates', [
                'title' => 'Latest announcement',
                'category' => 'update',
                'content' => 'Only this post should be on the homepage.',
                'is_published' => true,
            ])
            ->assertCreated()
            ->json('data');

        $this->assertDatabaseHas('site_updates', [
            'id' => $previous->id,
            'is_published' => false,
            'published_at' => null,
        ]);

        $this->getJson('/api/updates')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $newPost['id']);
    }

    private function makeUser(string $role): User
    {
        return User::create([
            'firstname' => ucfirst($role),
            'lastname' => 'Test',
            'email' => "{$role}@example.com",
            'password' => 'password',
            'role' => $role,
            'email_verified_at' => now(),
        ]);
    }
}
