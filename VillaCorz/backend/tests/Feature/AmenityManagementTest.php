<?php

namespace Tests\Feature;

use App\Models\Amenity;
use App\Models\Service;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AmenityManagementTest extends TestCase
{
    use RefreshDatabase;

    public function test_guests_and_customers_cannot_manage_amenities(): void
    {
        $this->getJson('/api/admin/amenities')->assertUnauthorized();

        $customer = $this->makeUser('customer');

        $this->actingAs($customer)
            ->getJson('/api/admin/amenities')
            ->assertForbidden();

        $this->actingAs($customer)
            ->postJson('/api/admin/amenities', ['name' => 'Karaoke', 'icon' => 'mic'])
            ->assertForbidden();
    }

    public function test_admin_can_create_and_list_amenities(): void
    {
        $this->actingAs($this->makeUser('admin'))
            ->postJson('/api/admin/amenities', [
                'name' => '  Karaoke  ',
                'icon' => 'mic',
            ])
            ->assertCreated()
            ->assertJsonPath('data.name', 'Karaoke')
            ->assertJsonPath('data.icon', 'mic');

        $this->actingAs($this->makeUser('admin'))
            ->getJson('/api/admin/amenities')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.0.name', 'Karaoke');
    }

    public function test_duplicate_names_are_rejected_case_insensitively(): void
    {
        Amenity::create(['name' => 'Speakers', 'icon' => 'speaker']);

        $this->actingAs($this->makeUser('admin'))
            ->postJson('/api/admin/amenities', [
                'name' => 'speakers',
                'icon' => 'speaker',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('name');
    }

    public function test_icon_must_be_from_the_curated_set(): void
    {
        $this->actingAs($this->makeUser('admin'))
            ->postJson('/api/admin/amenities', [
                'name' => 'Projector',
                'icon' => 'not-a-real-icon',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('icon');
    }

    public function test_admin_can_update_an_amenity(): void
    {
        $amenity = Amenity::create(['name' => 'Speakers', 'icon' => 'speaker']);

        $this->actingAs($this->makeUser('admin'))
            ->putJson("/api/admin/amenities/{$amenity->id}", [
                'name' => 'Bluetooth Speakers',
                'icon' => 'music',
            ])
            ->assertOk()
            ->assertJsonPath('data.name', 'Bluetooth Speakers')
            ->assertJsonPath('data.icon', 'music');

        $this->assertDatabaseHas('amenities', [
            'id' => $amenity->id,
            'name' => 'Bluetooth Speakers',
            'icon' => 'music',
        ]);
    }

    public function test_amenity_used_by_an_offer_cannot_be_deleted(): void
    {
        $amenity = Amenity::create(['name' => 'Karaoke', 'icon' => 'mic']);
        $service = Service::create([
            'name' => 'Room 1',
            'price' => 3000,
            'status' => 'active',
        ]);
        $service->catalogAmenities()->attach($amenity->id, ['sort_order' => 0]);

        $this->actingAs($this->makeUser('admin'))
            ->deleteJson("/api/admin/amenities/{$amenity->id}")
            ->assertStatus(409)
            ->assertJsonPath('success', false);

        $this->assertDatabaseHas('amenities', ['id' => $amenity->id]);
    }

    public function test_unused_amenity_can_be_deleted(): void
    {
        $amenity = Amenity::create(['name' => 'Projector', 'icon' => 'sparkles']);

        $this->actingAs($this->makeUser('admin'))
            ->deleteJson("/api/admin/amenities/{$amenity->id}")
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->assertDatabaseMissing('amenities', ['id' => $amenity->id]);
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
}
