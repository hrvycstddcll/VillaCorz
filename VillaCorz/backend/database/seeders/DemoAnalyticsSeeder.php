<?php

namespace Database\Seeders;

use App\Models\PageView;
use Illuminate\Database\Seeder;

class DemoAnalyticsSeeder extends Seeder
{
    public function run(): void
    {
        $start = now()->subMonths(6)->startOfDay();
        $end = now()->startOfDay();
        $paths = ['/', '/services', '/services/1', '/services/2', '/services/3', '/bookings', '/about', '/contact', '/gallery'];
        $refs = [null, 'https://www.google.com/', 'https://www.facebook.com/', 'https://www.instagram.com/'];

        $rows = [];
        $hashes = [];
        $cursor = $start->copy();
        while ($cursor->lte($end)) {
            $dow = (int) $cursor->dayOfWeek;
            $count = in_array($dow, [5, 6, 0], true) ? 28 : 14;
            $count += ($cursor->day % 5);
            for ($i = 0; $i < $count; $i++) {
                $hash = hash('sha256', 'pv-'.$cursor->toDateString().'-'.$i);
                $hashes[] = $hash;
                $rows[] = [
                    'path' => $paths[($i + $cursor->day) % count($paths)],
                    'session_hash' => $hash,
                    'referrer' => $refs[$i % count($refs)],
                    'created_at' => $cursor->copy()->addMinutes(420 + (($i * 37) % 780)),
                ];
            }
            $cursor->addDay();
        }

        foreach (array_chunk($hashes, 500) as $chunk) {
            PageView::query()->whereIn('session_hash', $chunk)->delete();
        }
        foreach (array_chunk($rows, 500) as $chunk) {
            PageView::insert($chunk);
        }
    }
}
