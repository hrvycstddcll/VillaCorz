<?php

namespace Database\Seeders;

use App\Models\Amenity;
use App\Models\Service;
use Illuminate\Database\Seeder;

class AmenityCatalogSeeder extends Seeder
{
    public function run(): void
    {
        $this->syncForServices();
    }

    public function syncForServices(): void
    {
        Service::query()
            ->whereNotNull('amenities')
            ->get()
            ->each(function (Service $service): void {
                $labels = collect($service->amenities ?? [])
                    ->filter(fn ($value): bool => is_string($value) && trim($value) !== '')
                    ->map(fn (string $value): string => trim($value))
                    ->unique()
                    ->values();

                $pivot = [];

                foreach ($labels as $position => $label) {
                    $amenity = Amenity::firstOrCreate(['name' => $label]);

                    $pivot[$amenity->id] = ['sort_order' => $position];
                }

                $service->catalogAmenities()->sync($pivot);
            });
    }
}
