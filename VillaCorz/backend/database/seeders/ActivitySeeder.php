<?php

namespace Database\Seeders;

use App\Models\Activity;
use Illuminate\Database\Seeder;

class ActivitySeeder extends Seeder
{
    /**
     * Seed the initial activity catalog. Prices and descriptions are starter
     * values that admins can edit in the Activities manager. One activity has
     * an image so the customer-facing add-ons step is populated immediately.
     */
    public function run(): void
    {
        $items = [
            [
                'name' => 'Snorkeling & Reef Tours',
                'description' => 'Guided snorkeling trip along the nearby coral reefs with gear included.',
                'price' => 1500,
                'image_url' => 'https://res.cloudinary.com/ql4hruc3/image/upload/v1794497992/villacorz/services/d9prvrjz19lfwcxkkod3.png',
            ],
            [
                'name' => 'Kayaking',
                'description' => 'Paddle the calm coastline with a kayak, life vest, and a short safety briefing.',
                'price' => 800,
                'image_url' => null,
            ],
            [
                'name' => 'Floating Cottage',
                'description' => 'A private floating picnic cottage for a relaxed afternoon on the water.',
                'price' => 1200,
                'image_url' => null,
            ],
            [
                'name' => 'Banana Boat',
                'description' => 'A fun, high-energy banana boat ride for the whole group.',
                'price' => 1000,
                'image_url' => null,
            ],
            [
                'name' => 'Jet Ski',
                'description' => 'Ride the waves on a jet ski with a guide and safety equipment.',
                'price' => 2500,
                'image_url' => null,
            ],
        ];

        foreach ($items as $item) {
            Activity::query()->firstOrCreate(
                ['name' => $item['name']],
                [
                    'description' => $item['description'],
                    'price' => $item['price'],
                    'image_url' => $item['image_url'],
                    'is_active' => true,
                ],
            );
        }
    }
}
