<?php

namespace App\Console\Commands;

use Database\Seeders\DemoReseedSeeder;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class SeedRealisticDemo extends Command
{
    protected $signature = 'demo:seed-realistic {--dry-run : Show target without writing} {--force : Required to write in production}';

    protected $description = 'Seed realistic demo data. In production, only updates/appends demo-namespaced records; never wipes non-demo data.';

    public function handle(): int
    {
        $env = app()->environment();
        $driver = DB::connection()->getDriverName();
        $db = DB::connection()->getDatabaseName();
        $this->line('Environment: '.$env);
        $this->line('Driver: '.$driver);
        $this->line('Database: '.$db);

        $demoBookingCount = DB::table('bookings')->where(function ($q) {
            $q->where('reference', 'like', 'VC-STAY-%')
              ->orWhere('reference', 'like', 'VC-REV-%')
              ->orWhere('reference', 'like', 'VC-CXL-%')
              ->orWhere('reference', 'like', 'VC-HOLD-%')
              ->orWhere('reference', 'like', 'VC-PRES26-%')
              ->orWhere('reference', 'like', 'VC-DEMO-%')
              ->orWhere('reference', 'like', 'VC-REVIEW-%')
              ->orWhere('reference', 'like', 'VC-DEMAND-%')
              ->orWhere('contact_name', 'like', '[DEMO]%');
        })->count();
        $this->line('Demo-namespaced bookings detected: '.$demoBookingCount);

        if ($this->option('dry-run')) {
            $this->info('Dry run only. No records written.');
            return self::SUCCESS;
        }

        if ($env === 'production' && ! $this->option('force')) {
            $this->error('Production writes require --force after reviewing --dry-run.');
            return self::FAILURE;
        }

        if ($env === 'production') {
            $this->warn('Production mode: running realistic demo seeder. It updates/appends demo-namespaced records; avoid running destructive seeders.');
            $this->call('db:seed', ['--class' => DemoReseedSeeder::class, '--force' => true]);
            $this->info('Realistic demo seed complete.');
            return self::SUCCESS;
        }

        $this->call('db:seed', ['--class' => DemoReseedSeeder::class]);
        $this->info('Realistic demo seed complete.');
        return self::SUCCESS;
    }
}
