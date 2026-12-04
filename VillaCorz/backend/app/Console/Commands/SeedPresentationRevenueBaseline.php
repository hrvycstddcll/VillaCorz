<?php

namespace App\Console\Commands;

use App\Models\Payment;
use App\Models\Service;
use App\Models\User;
use Database\Seeders\PresentationRevenueBaselineSeeder;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class SeedPresentationRevenueBaseline extends Command
{
    protected $signature = 'demo:seed-presentation-baseline
        {--from= : Start date in Y-m-d format}
        {--to= : End date in Y-m-d format}
        {--variant=baseline : Presentation variant: baseline or realistic}
        {--replace : Delete baseline presentation rows in the selected range before seeding}
        {--dry-run : Report the target and number of records without writing}
        {--force : Confirm a production database write}';

    protected $aliases = ['demo:seed-presentation-2026'];

    protected $description = 'Append idempotent presentation bookings and paid revenue for unoccupied dates in a selected range';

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

        $from = (string) ($this->option('from') ?: PresentationRevenueBaselineSeeder::START_DATE);
        $to = (string) ($this->option('to') ?: PresentationRevenueBaselineSeeder::END_DATE);
        $variant = (string) $this->option('variant');

        try {
            $seeder = app(PresentationRevenueBaselineSeeder::class)
                ->forRange($from, $to)
                ->withVariant($variant);
        } catch (InvalidArgumentException $exception) {
            $this->error($exception->getMessage());

            return self::FAILURE;
        }

        $planned = $seeder->plannedDates();
        $existingPaid = Payment::query()
            ->where('status', 'paid')
            ->whereNotNull('paid_at')
            ->whereDate('paid_at', '>=', $seeder->startDate())
            ->whereDate('paid_at', '<=', $seeder->endDate())
            ->count();
        $seededPayments = Payment::query()
            ->where('idempotency_key', 'like', $seeder->paymentIdempotencyPrefix().'%')
            ->count();
        $baselineToReplace = $seeder->baselineRowsInRange();
        $baselineAfterRange = Payment::query()
            ->where('idempotency_key', 'like', PresentationRevenueBaselineSeeder::PAYMENT_IDEMPOTENCY_PREFIX.'%')
            ->whereDate('paid_at', '>', $seeder->endDate())
            ->count();

        $this->line('Range: '.$seeder->startDate().' to '.$seeder->endDate());
        $this->line('Variant: '.$seeder->variantName());
        $this->line('Replace baseline rows in range: '.($this->option('replace') ? 'yes' : 'no'));
        $this->line('Paid revenue transactions in range: '.$existingPaid);
        $this->line('Existing '.$seeder->variantName().' payments: '.$seededPayments);
        $this->line('Baseline bookings in range to replace: '.$baselineToReplace['bookings']);
        $this->line('Baseline payments in range to replace: '.$baselineToReplace['payments']);
        $this->line('Baseline payments after range preserved: '.$baselineAfterRange);
        $this->line('New bookings and paid payments to append: '.count($planned));

        foreach ($this->plannedCountsByMonth($planned) as $month => $count) {
            $this->line('  '.$month.': '.$count);
        }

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
            if ($this->option('replace')) {
                $this->error('Replacement would leave the selected range empty; no records were written.');

                return self::FAILURE;
            }

            $this->info('No unoccupied scheduled dates remain; no records were written.');

            return self::SUCCESS;
        }

        $replace = (bool) $this->option('replace');

        DB::transaction(function () use ($seeder, $replace): void {
            if ($replace) {
                $seeder->deleteBaselineInRange();
            }

            $seeder->run();
        });

        $seeded = Payment::query()
            ->where('idempotency_key', 'like', $seeder->paymentIdempotencyPrefix().'%')
            ->whereDate('paid_at', '>=', $seeder->startDate())
            ->whereDate('paid_at', '<=', $seeder->endDate())
            ->count();

        $this->info('Presentation revenue seed complete.');
        $this->line('Presentation paid payments now present in range: '.$seeded);
        $this->reportMonthlyRevenue($seeder);

        return self::SUCCESS;
    }

    /**
     * @param  list<array{date: string, year: int, month: int, slot: int}>  $planned
     * @return array<string, int>
     */
    private function plannedCountsByMonth(array $planned): array
    {
        $counts = [];

        foreach ($planned as $plan) {
            $month = substr($plan['date'], 0, 7);
            $counts[$month] = ($counts[$month] ?? 0) + 1;
        }

        ksort($counts);

        return $counts;
    }

    private function reportMonthlyRevenue(PresentationRevenueBaselineSeeder $seeder): void
    {
        $rows = Payment::query()
            ->where('status', 'paid')
            ->whereNotNull('paid_at')
            ->where('idempotency_key', 'like', $seeder->paymentIdempotencyPrefix().'%')
            ->whereDate('paid_at', '>=', $seeder->startDate())
            ->whereDate('paid_at', '<=', $seeder->endDate())
            ->selectRaw("TO_CHAR(paid_at, 'YYYY-MM') as month, COUNT(*) as transactions, SUM(amount) as revenue")
            ->groupBy('month')
            ->orderBy('month')
            ->get();

        foreach ($rows as $row) {
            $this->line(sprintf(
                '  %s: %d transactions, PHP %s',
                $row->month,
                (int) $row->transactions,
                number_format((float) $row->revenue, 2),
            ));
        }
    }

    private function databaseFingerprint(string $host, string $database): string
    {
        return substr(hash('sha256', $host.'|'.$database), 0, 12);
    }
}
