<?php

namespace App\Console\Commands;

use App\Models\Booking;
use App\Models\Service;
use App\Models\User;
use Database\Seeders\PresentationRevenue2026Seeder;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class SeedPresentationRevenue2026 extends Command
{
    protected $signature = 'demo:seed-presentation-2026
        {--dry-run : Report the target and number of records without writing}
        {--force : Confirm a production database write}';

    protected $description = 'Append clearly labeled, idempotent presentation bookings and paid revenue for 2026';

    public function handle(): int
    {
        if (! app()->environment('production')) {
            $this->error('This command only runs when APP_ENV is production.');

            return self::FAILURE;
        }

        $connection = DB::connection();
        $config = config('database.connections.'.config('database.default'));
        $host = parse_url((string) ($config['url'] ?? ''), PHP_URL_HOST)
            ?: (string) ($config['host'] ?? '');
        $appHost = parse_url((string) config('app.url'), PHP_URL_HOST) ?: 'unset';

        $this->line('Environment: production');
        $this->line('Application host: '.$appHost);
        $this->line('Database driver: '.$connection->getDriverName());
        $this->line('Database fingerprint: '.$this->databaseFingerprint($host, $connection->getDatabaseName()));

        if ($connection->getDriverName() !== 'pgsql') {
            $this->error('The presentation seeder is restricted to the configured PostgreSQL production database.');

            return self::FAILURE;
        }

        $existing = Booking::query()
            ->where('reference', 'like', PresentationRevenue2026Seeder::REFERENCE_PREFIX.'2026-%')
            ->count();
        $expected = 12 * PresentationRevenue2026Seeder::TRANSACTIONS_PER_MONTH;
        $remaining = max(0, $expected - $existing);

        $this->line('Existing presentation bookings: '.$existing);
        $this->line('New bookings and paid payments to append: '.$remaining);
        $demoCustomers = User::query()
            ->where('role', 'customer')
            ->where('email', 'like', '%@demo.villacorz.test')
            ->count();
        $activeRooms = Service::query()
            ->where('kind', 'room')
            ->where('status', 'active')
            ->count();
        $this->line('Demo customers available: '.$demoCustomers);
        $this->line('Active rooms available: '.$activeRooms);

        if ($demoCustomers === 0 || $activeRooms === 0) {
            $this->error('The production database needs demo customers and at least one active room before seeding.');

            return self::FAILURE;
        }

        if ($this->option('dry-run')) {
            $this->info('Dry run complete; no records were written.');

            return self::SUCCESS;
        }

        if (! $this->option('force')) {
            $this->error('Production writes require --force after reviewing a dry run.');

            return self::FAILURE;
        }

        $this->call('db:seed', [
            '--class' => PresentationRevenue2026Seeder::class,
            '--force' => true,
        ]);

        $seeded = Booking::query()
            ->where('reference', 'like', PresentationRevenue2026Seeder::REFERENCE_PREFIX.'2026-%')
            ->count();

        $this->info('Presentation revenue seed complete.');
        $this->line('Labeled presentation bookings now present: '.$seeded);

        return self::SUCCESS;
    }

    private function databaseFingerprint(string $host, string $database): string
    {
        return substr(hash('sha256', $host.'|'.$database), 0, 12);
    }
}
