<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $iconFor = static function (string $name): string {
            $value = strtolower($name);

            if (str_contains($value, 'tv') || str_contains($value, 'television')) {
                return 'tv';
            }

            if (
                str_contains($value, 'cr') ||
                str_contains($value, 'bath') ||
                str_contains($value, 'toilet')
            ) {
                return 'bath';
            }

            if (str_contains($value, 'fan')) {
                return 'fan';
            }

            if (str_contains($value, 'air') || preg_match('/\bac\b/', $value) === 1) {
                return 'air-vent';
            }

            return 'sparkles';
        };

        DB::table('services')
            ->whereNotNull('amenities')
            ->orderBy('id')
            ->chunkById(100, function ($services) use ($iconFor): void {
                foreach ($services as $service) {
                    $labels = json_decode((string) $service->amenities, true);

                    if (! is_array($labels)) {
                        continue;
                    }

                    $position = 0;

                    foreach ($labels as $label) {
                        if (! is_string($label)) {
                            continue;
                        }

                        $name = trim($label);

                        if ($name === '') {
                            continue;
                        }

                        $amenityId = DB::table('amenities')
                            ->whereRaw('LOWER(name) = ?', [strtolower($name)])
                            ->value('id');

                        if ($amenityId === null) {
                            $amenityId = DB::table('amenities')->insertGetId([
                                'name' => $name,
                                'icon' => $iconFor($name),
                                'created_at' => now(),
                                'updated_at' => now(),
                            ]);
                        }

                        DB::table('service_amenity')->insertOrIgnore([
                            'service_id' => $service->id,
                            'amenity_id' => $amenityId,
                            'sort_order' => $position,
                        ]);

                        $position++;
                    }
                }
            });
    }

    public function down(): void
    {
        DB::table('service_amenity')->delete();
        DB::table('amenities')->delete();
    }
};
