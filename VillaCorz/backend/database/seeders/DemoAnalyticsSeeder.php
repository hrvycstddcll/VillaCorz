<?php

namespace Database\Seeders;

use App\Models\PageView;
use App\Support\StayTime;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;

class DemoAnalyticsSeeder extends Seeder
{
    public function run(): void
    {
        $start = $this->historyStart();
        $end = $this->historyEnd();
        $paths = ['/', '/services', '/services/3', '/services/5', '/bookings', '/about', '/contact'];

        $rows = [];
        $sessionHashes = [];
        $cursor = $start->copy();

        while ($cursor->lte($end)) {
            $dateKey = $cursor->toDateString();
            $dayCount = 1 + (crc32('page-views-'.$dateKey) % 34);

            for ($i = 0; $i < $dayCount; $i++) {
                $sessionHash = hash('sha256', 'seed-'.$dateKey.'-'.$i);
                $rows[] = [
                    'path' => $paths[crc32('path-'.$sessionHash) % count($paths)],
                    'session_hash' => $sessionHash,
                    'referrer' => crc32('referrer-'.$sessionHash) % 4 === 0 ? 'https://www.google.com/' : null,
                    'created_at' => $cursor->copy()->addMinutes(crc32('time-'.$sessionHash) % 1440),
                ];
                $sessionHashes[] = $sessionHash;
            }

            $cursor->addDay();
        }

        foreach (array_chunk($sessionHashes, 500) as $chunk) {
            PageView::query()->whereIn('session_hash', $chunk)->delete();
        }

        foreach (array_chunk($rows, 500) as $chunk) {
            PageView::insert($chunk);
        }
    }

    private function historyStart(): Carbon
    {
        return Carbon::parse('2025-01-01', StayTime::TIMEZONE)->startOfDay();
    }

    private function historyEnd(): Carbon
    {
        return Carbon::parse('2026-12-31', StayTime::TIMEZONE)->startOfDay();
    }
}
