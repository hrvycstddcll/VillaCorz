<?php

namespace App\Console\Commands;

use App\Models\Payment;
use App\Models\Service;
use App\Models\User;
use Database\Seeders\PresentationRevenueBaselineSeeder;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class SeedPresentationRevenueBaseline extends Command
{
    protected $signature = 'demo:seed-presentation-baseline
        {--dry-run : Report the target and number of records without writing}
        {--force : Confirm a production database write}';

    protected $aliases = ['demo:seed-presentation-2026'];

    protected $description = 'Append idempotent presentation bookings and paid revenue for unoccupied dates in 2025-2026';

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

        $seeder = app(PresentationRevenueBaselineSeeder::class);
        $planned = $seeder->plannedDates();
        $targetCount = (PresentationRevenueBaselineSeeder::END_YEAR - PresentationRevenueBaselineSeeder::START_YEAR + 1)
            * PresentationRevenueBaselineSeeder::MONTHS_PER_YEAR
            * PresentationRevenueBaselineSeeder::TRANSACTIONS_PER_MONTH;
        $existingPaid = Payment::query()
            ->where('status', 'paid')
            ->whereNotNull('paid_at')
            ->whereDate('paid_at', '>=', PresentationRevenueBaselineSeeder::START_DATE)
            ->whereDate('paid_at', '<=', PresentationRevenueBaselineSeeder::END_DATE)
            ->count();
        $seededPayments = Payment::query()
            ->where('idempotency_key', 'like', PresentationRevenueBaselineSeeder::PAYMENT_IDEMPOTENCY_PREFIX.'%')
            ->count();
        $this->line('Paid revenue transactions in range: '.$existingPaid);
        $this->line('Existing baseline payments: '.$seededPayments);
        $this->line('Scheduled dates already occupied and skipped: '.($targetCount - count($planned)));
        $this->line('New bookings and paid payments to append: '.count($planned));
        $this->line('Planned dates: '.implode(', ', array_column($planned, 'date')));

        $presentationCustomers = User::query()
            ->where('role', 'customer')
            ->whereIn('email', $seeder->customerEmails())
            ->count();
        $activeRooms = Service::query()
            ->where('kind', 'room')
            ->where('status', 'active')
            ->count();
        $this->line('Presentation customers available: '.$presentationCustomers);
        $this->line('Active rooms available: '.$activeRooms);

        if ($planned !== [] && ($presentationCustomers === 0 || $activeRooms === 0)) {
            $this->error('The production database needs presentation customers and at least one active room before seeding.');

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

        if ($planned === []) {
            $this->info('No unoccupied scheduled dates remain; no records were written.');

            return self::SUCCESS;
        }

        $this->call('db:seed', [
            '--class' => PresentationRevenueBaselineSeeder::class,
            '--force' => true,
        ]);

        $seeded = Payment::query()
            ->where('idempotency_key', 'like', PresentationRevenueBaselineSeeder::PAYMENT_IDEMPOTENCY_PREFIX.'%')
            ->count();

        $this->info('Presentation revenue seed complete.');
        $this->line('Baseline paid payments now present: '.$seeded);

        return self::SUCCESS;
    }

    private function databaseFingerprint(string $host, string $database): string
    {
        return substr(hash('sha256', $host.'|'.$database), 0, 12);
    }
}
