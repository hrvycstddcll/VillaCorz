<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\BookingRoom;
use App\Models\PageView;
use App\Models\Payment;
use App\Models\Service;
use App\Models\User;
use App\Support\StayPolicy;
use App\Support\StayTime;
use Carbon\Carbon;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class DashboardTest extends TestCase
{
    use RefreshDatabase;

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        CarbonImmutable::setTestNow();
        parent::tearDown();
    }

    private function fakeSarimaxForecast(array $overrides = []): void
    {
        Http::fake([
            '*' => Http::response(array_replace([
                'model' => 'sarimax',
                'forecast' => array_map(
                    fn (int $offset) => [
                        'date' => now()->startOfDay()->addDays($offset + 1)->toDateString(),
                        'expected_bookings' => 0,
                        'expected_occupancy' => 0,
                        'factor' => 1,
                        'is_weekend' => false,
                        'is_long_weekend' => false,
                        'season' => 'dry',
                        'holiday' => null,
                    ],
                    range(0, 29),
                ),
                'backtest' => null,
                'multipliers' => [
                    'weekend' => 1.22,
                    'holiday' => 1.45,
                    'long_weekend' => 1,
                    'dry_season' => 1,
                    'rainy_season' => 1,
                    'months' => array_fill(0, 12, 1),
                ],
            ], $overrides)),
        ]);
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

    private function makeService(): Service
    {
        $admin = $this->makeUser('admin');

        return Service::create([
            'created_by' => $admin->id,
            'name' => 'Seaview Room',
            'description' => 'A room with a view.',
            'price' => 2500,
            'status' => 'active',
            'kind' => 'room',
        ]);
    }

    private function seedPaidBooking(User $user, Service $service): Booking
    {
        $paidDays = 2;
        $checkIn = StayTime::parseLocal(
            now()->subDays(3)->toDateString(),
            StayPolicy::defaultCheckInTime(),
        );
        $checkOut = StayPolicy::checkOutFor($checkIn, $paidDays);

        $booking = Booking::create([
            'user_id' => $user->id,
            'reference' => 'VC-DASH-'.uniqid(),
            'contact_name' => trim($user->firstname.' '.$user->lastname),
            'contact_email' => $user->email,
            'check_in' => $checkIn,
            'check_out' => $checkOut,
            'paid_days' => $paidDays,
            'nights' => $paidDays,
            'adults' => 2,
            'kids' => 0,
            'subtotal' => (float) $service->price * 2,
            'total' => (float) $service->price * 2,
            'currency' => 'PHP',
            'status' => 'confirmed',
            'payment_method' => 'GCash',
            'confirmed_at' => $checkIn->copy()->subDays(10),
            'completed_at' => null,
        ]);

        BookingRoom::create([
            'booking_id' => $booking->id,
            'service_id' => $service->id,
            'service_name' => $service->name,
            'kind' => $service->kind,
            'adults' => 2,
            'kids' => 0,
            'weekday_price' => $service->price,
            'weekend_price' => $service->weekend_price ?? $service->price,
            'line_total' => (float) $service->price * 2,
        ]);

        Payment::create([
            'booking_id' => $booking->id,
            'reference' => 'PAY-'.$booking->reference,
            'provider' => 'demo',
            'method' => 'GCash',
            'amount' => (float) $service->price * 2,
            'currency' => 'PHP',
            'status' => 'paid',
            'idempotency_key' => 'demo-'.strtolower($booking->reference),
            'qr_token_hash' => hash('sha256', uniqid()),
            'qr_url' => 'http://localhost/pay/x',
            'qr_expires_at' => now()->addHour(),
            'paid_at' => now()->subDays(2),
        ]);

        return $booking;
    }

    public function test_guests_and_customers_cannot_read_the_dashboard(): void
    {
        $this->getJson('/api/dashboard')->assertUnauthorized();
        $this->getJson('/api/dashboard/forecast')->assertUnauthorized();

        $customer = $this->makeUser('customer');
        $this->actingAs($customer)->getJson('/api/dashboard')->assertForbidden();
        $this->actingAs($customer)->getJson('/api/dashboard/forecast')->assertForbidden();
    }

    public function test_admin_gets_dashboard_summary_with_expected_shape(): void
    {
        Carbon::setTestNow('2026-11-18 12:00:00');
        CarbonImmutable::setTestNow('2026-11-18 12:00:00');
        $this->fakeSarimaxForecast();
        $admin = $this->makeUser('admin');

        $response = $this->actingAs($admin)
            ->getJson('/api/dashboard?range=week')
            ->assertOk()
            ->assertJsonPath('success', true);

        $data = $response->json('data');
        $this->assertSame('week', $data['range']);
        $this->assertSame('2026-11-15', $data['start']);
        $this->assertSame('2026-11-21', $data['end']);
        $this->assertArrayHasKey('revenue', $data['metrics']);
        $this->assertArrayHasKey('check_ins', $data['metrics']);
        $this->assertArrayHasKey('new_bookings', $data['metrics']);
        $this->assertArrayHasKey('new_users', $data['metrics']);
        $this->assertArrayHasKey('website_visits', $data['metrics']);
        $this->assertCount(7, $data['series']);
        $this->assertIsArray($data['recent_bookings']);
        $this->assertArrayHasKey('pending_cancellations', $data['action_center']);
        $this->assertArrayHasKey('contact_messages', $data['action_center']);
        $this->assertArrayHasKey('occupancy', $data['operational']);
        $this->assertCount(7, $data['revenue_by_weekday']);
        $this->assertSame('sarimax', $data['demand_forecast']['model']);
    }

    public function test_dashboard_summary_can_skip_python_forecasting_for_fast_initial_render(): void
    {
        Carbon::setTestNow('2026-11-18 12:00:00');
        CarbonImmutable::setTestNow('2026-11-18 12:00:00');
        Http::fake();
        $admin = $this->makeUser('admin');

        $response = $this->actingAs($admin)
            ->getJson('/api/dashboard?include_forecast=false')
            ->assertOk()
            ->assertJsonPath('data.demand_forecast.model', 'fallback');

        $this->assertNotEmpty($response->json('data.demand_forecast.forecast'));
        Http::assertNothingSent();
    }

    public function test_admin_can_load_dashboard_forecast_separately(): void
    {
        Carbon::setTestNow('2026-11-18 12:00:00');
        CarbonImmutable::setTestNow('2026-11-18 12:00:00');
        $this->fakeSarimaxForecast();
        $admin = $this->makeUser('admin');
        $this->makeService();

        $response = $this->actingAs($admin)
            ->getJson('/api/dashboard/forecast?forecast_preset=30&backtest_range=0')
            ->assertOk()
            ->assertJsonPath('data.demand_forecast.model', 'sarimax');

        $this->assertCount(1, $response->json('data.room_recommendations'));
        Http::assertSent(fn ($request) => $request->data()['backtest_days'] === 0);
    }

    public function test_dashboard_reflects_a_paid_booking_in_the_range(): void
    {
        Carbon::setTestNow('2026-11-18 12:00:00');
        CarbonImmutable::setTestNow('2026-11-18 12:00:00');
        $this->fakeSarimaxForecast();
        $admin = $this->makeUser('admin');
        $customer = $this->makeUser('customer');
        $service = $this->makeService();

        $booking = $this->seedPaidBooking($customer, $service);

        $response = $this->actingAs($admin)
            ->getJson('/api/dashboard?range=month')
            ->assertOk();

        $metrics = $response->json('data.metrics');
        $this->assertGreaterThanOrEqual(1, $metrics['new_bookings']);
        $this->assertGreaterThanOrEqual(1, $metrics['new_users']);
        $this->assertGreaterThan(0, $metrics['revenue']);

        $references = collect($response->json('data.recent_bookings'))->pluck('reference');
        $this->assertTrue($references->contains($booking->reference));
    }

    public function test_dashboard_supports_calendar_month_and_year_ranges(): void
    {
        Carbon::setTestNow('2026-11-18 12:00:00');
        CarbonImmutable::setTestNow('2026-11-18 12:00:00');
        $this->fakeSarimaxForecast();
        $admin = $this->makeUser('admin');

        $month = $this->actingAs($admin)
            ->getJson('/api/dashboard?range=month')
            ->assertOk()
            ->json('data');

        $this->assertSame('month', $month['range']);
        $this->assertSame('2026-11-01', $month['start']);
        $this->assertSame('2026-11-30', $month['end']);
        $this->assertCount(30, $month['series']);

        $year = $this->actingAs($admin)
            ->getJson('/api/dashboard?range=year')
            ->assertOk()
            ->json('data');

        $this->assertSame('year', $year['range']);
        $this->assertSame('2026-01-01', $year['start']);
        $this->assertSame('2026-12-31', $year['end']);
        $this->assertCount(365, $year['series']);

        $fallback = $this->actingAs($admin)
            ->getJson('/api/dashboard?range=7')
            ->assertOk()
            ->json('data');

        $this->assertSame('month', $fallback['range']);
    }

    public function test_occupancy_forecast_uses_paid_stay_room_nights_and_returns_room_recommendations(): void
    {
        $forecast = array_map(
            fn (int $offset) => [
                'date' => now()->addDays($offset + 1)->toDateString(),
                'expected_bookings' => 2,
                'expected_occupancy' => 50,
                'factor' => 1,
                'is_weekend' => false,
                'is_long_weekend' => false,
                'season' => 'dry',
                'holiday' => $offset < 4 ? 'Fixture holiday' : null,
            ],
            range(0, 13),
        );
        $this->fakeSarimaxForecast(['forecast' => $forecast]);
        $admin = $this->makeUser('admin');
        $customer = $this->makeUser('customer');
        $service = $this->makeService();
        $this->seedPaidBooking($customer, $service);

        $response = $this->actingAs($admin)
            ->getJson('/api/dashboard?forecast_preset=14')
            ->assertOk();

        $demandForecast = $response->json('data.demand_forecast');
        $this->assertSame('sarimax', $demandForecast['model']);
        $this->assertCount(14, $demandForecast['forecast']);
        $this->assertEquals(2.0, (float) $demandForecast['forecast'][0]['expected_room_nights']);
        $this->assertEquals(100.0, (float) $demandForecast['forecast'][0]['expected_occupancy']);
        $this->assertArrayNotHasKey('recommendations', $demandForecast);
        $this->assertArrayNotHasKey('suggested_price', $demandForecast);

        $recommendations = $response->json('data.room_recommendations');
        $this->assertCount(1, $recommendations);
        $this->assertSame('Seaview Room', $recommendations[0]['name']);
        $this->assertSame('increase', $recommendations[0]['direction']);
        $this->assertEquals(3000.0, (float) $recommendations[0]['suggested_price']);
        $this->assertEquals(20.0, (float) $recommendations[0]['change_percent']);
        $this->assertNotEmpty($recommendations[0]['reasons']);

        Http::assertSent(function ($request) {
            $history = $request->data()['history'] ?? [];

            return str_contains($request->url(), '/forecast')
                && $request->data()['horizon'] === 14
                && collect($history)->contains(fn (array $point) => $point['bookings'] > 0);
        });
    }

    public function test_dashboard_supports_two_year_forecasts_and_monthly_rollups(): void
    {
        Carbon::setTestNow('2026-12-01 12:00:00');
        CarbonImmutable::setTestNow('2026-12-01 12:00:00');
        $forecast = array_map(
            fn (int $offset) => [
                'date' => now()->addDays($offset + 1)->toDateString(),
                'expected_bookings' => $offset === 1 ? -2 : 2,
                'expected_occupancy' => $offset === 1 ? -10 : 105,
                'factor' => 1,
                'is_weekend' => false,
                'is_long_weekend' => false,
                'season' => 'dry',
                'holiday' => null,
            ],
            range(0, 729),
        );
        $this->fakeSarimaxForecast(['forecast' => $forecast]);

        $response = $this->actingAs($this->makeUser('admin'))
            ->getJson('/api/dashboard?forecast_preset=730&backtest_range=90')
            ->assertOk();

        $demandForecast = $response->json('data.demand_forecast');
        $this->assertCount(730, $demandForecast['forecast']);
        $this->assertSame('2026-12-02', $demandForecast['forecast_window']['start']);
        $this->assertSame(now()->addDays(730)->toDateString(), $demandForecast['forecast_window']['end']);
        $this->assertSame(2.0, (float) $demandForecast['forecast'][0]['expected_room_nights']);
        $this->assertSame(100.0, (float) $demandForecast['forecast'][0]['expected_occupancy']);
        $this->assertSame(0.0, (float) $demandForecast['forecast'][1]['expected_room_nights']);
        $this->assertSame(0.0, (float) $demandForecast['forecast'][1]['expected_occupancy']);
        $this->assertCount(24, $demandForecast['monthly_forecast']);
        $this->assertEquals(
            1458.0,
            (float) collect($demandForecast['monthly_forecast'])->sum('expected_room_nights'),
        );

        Http::assertSent(function ($request) {
            return str_contains($request->url(), '/forecast')
                && $request->data()['horizon'] === 730
                && $request->data()['backtest_days'] === 90
                && isset($request->data()['holidays']['2028-12-25']);
        });
    }

    public function test_forecast_history_counts_paid_day_windows_by_pht_start_date(): void
    {
        $this->fakeSarimaxForecast();
        $admin = $this->makeUser('admin');
        $customer = $this->makeUser('customer');
        $service = $this->makeService();
        $paidDays = 2;
        $checkInDate = now()->subDays(3)->toDateString();
        $checkIn = StayTime::parseLocal($checkInDate, '01:00');
        $checkOut = StayPolicy::checkOutFor($checkIn, $paidDays);

        $booking = Booking::create([
            'user_id' => $customer->id,
            'reference' => 'VC-DASH-PHT-'.uniqid(),
            'contact_name' => trim($customer->firstname.' '.$customer->lastname),
            'contact_email' => $customer->email,
            'check_in' => $checkIn,
            'check_out' => $checkOut,
            'paid_days' => $paidDays,
            'nights' => $paidDays,
            'adults' => 2,
            'kids' => 0,
            'subtotal' => 5000,
            'total' => 5000,
            'currency' => 'PHP',
            'status' => 'confirmed',
            'payment_method' => 'GCash',
        ]);

        BookingRoom::create([
            'booking_id' => $booking->id,
            'service_id' => $service->id,
            'service_name' => $service->name,
            'kind' => $service->kind,
            'adults' => 2,
            'kids' => 0,
            'weekday_price' => $service->price,
            'weekend_price' => $service->weekend_price ?? $service->price,
            'line_total' => 5000,
        ]);

        Payment::create([
            'booking_id' => $booking->id,
            'reference' => 'PAY-'.$booking->reference,
            'provider' => 'demo',
            'method' => 'GCash',
            'amount' => 5000,
            'currency' => 'PHP',
            'status' => 'paid',
            'qr_token_hash' => hash('sha256', uniqid()),
            'qr_url' => 'http://localhost/pay/x',
            'paid_at' => now()->subDays(2),
        ]);

        $this->actingAs($admin)->getJson('/api/dashboard')->assertOk();

        Http::assertSent(function ($request) use ($checkInDate) {
            $history = array_values($request->data()['history'] ?? []);
            $historyByDate = collect($history)->keyBy('date');
            $previousDate = Carbon::parse($checkInDate)->subDay()->toDateString();

            return str_contains($request->url(), '/forecast')
                && ($history[0]['date'] ?? null) === '2025-01-01'
                && ($history[count($history) - 1]['date'] ?? null) === now()->toDateString()
                && ($historyByDate[$checkInDate]['bookings'] ?? 0) === 1
                && ($historyByDate[$previousDate]['bookings'] ?? 0) === 0;
        });
    }

    public function test_dashboard_sends_as_of_date_and_passes_through_wape(): void
    {
        $this->fakeSarimaxForecast([
            'backtest' => [
                'window_days' => 3,
                'model' => 'sarimax',
                'folds' => 6,
                'mae' => 1.5,
                'mape' => 12.34,
                'wape' => 9.87,
                'baseline_model' => 'weekday_seasonal_naive',
                'baseline_mae' => 2.5,
                'baseline_wape' => 15.0,
                'points' => [[
                    'date' => now()->subDay()->toDateString(),
                    'actual_bookings' => 10,
                    'predicted_bookings' => 9,
                    'baseline_bookings' => 8,
                ]],
            ],
            'multipliers' => [
                'weekend' => 1.31,
                'holiday' => 1.62,
                'long_weekend' => 1.18,
                'dry_season' => 1.12,
                'rainy_season' => 0.9,
                'months' => [1.12, 1.1, 1.08, 1.05, 1.02, 0.98, 0.95, 0.92, 0.9, 0.94, 0.98, 1.1],
            ],
        ]);

        $response = $this->actingAs($this->makeUser('admin'))
            ->getJson('/api/dashboard')
            ->assertOk();

        $accuracy = $response->json('data.demand_forecast.accuracy');
        $this->assertEquals(12.3, (float) $accuracy['mape']);
        $this->assertEquals(9.9, (float) $accuracy['wape']);
        $this->assertSame('sarimax', $accuracy['model']);
        $this->assertSame(6, $accuracy['folds']);
        $this->assertEquals(15.0, (float) $accuracy['baseline_wape']);
        $this->assertEquals(10.0, (float) $accuracy['points'][0]['actual_room_nights']);
        $this->assertEquals(8.0, (float) $accuracy['points'][0]['baseline_room_nights']);

        $factors = collect($response->json('data.demand_forecast.factors'))->keyBy('key');
        $this->assertStringContainsString('31%', $factors['weekends']['impact']);
        $this->assertStringContainsString('62%', $factors['holidays']['impact']);
        $this->assertStringContainsString('18%', $factors['long_weekends']['impact']);
        $this->assertStringContainsString('12%', $factors['seasons']['impact']);
        $this->assertStringContainsString('January', $factors['monthly_seasonality']['impact']);

        Http::assertSent(function ($request) {
            return str_contains($request->url(), '/forecast')
                && $request->data()['as_of_date'] === now()->toDateString()
                && isset($request->data()['holidays'][(now()->year - 1).'-12-25']);
        });
    }

    public function test_dashboard_returns_more_than_five_recent_reservations_for_show_more(): void
    {
        $this->fakeSarimaxForecast();
        $admin = $this->makeUser('admin');
        $customer = $this->makeUser('customer');
        $service = $this->makeService();

        for ($index = 0; $index < 9; $index++) {
            $this->seedPaidBooking($customer, $service);
        }

        $response = $this->actingAs($admin)
            ->getJson('/api/dashboard')
            ->assertOk();

        $this->assertCount(9, $response->json('data.recent_bookings'));
    }

    public function test_dashboard_uses_fallback_when_forecasting_fails(): void
    {
        Carbon::setTestNow('2026-12-24 12:00:00');
        Http::fake(['*' => Http::response(['detail' => 'forecast failed'], 500)]);

        $response = $this->actingAs($this->makeUser('admin'))
            ->getJson('/api/dashboard?forecast_preset=730')
            ->assertOk()
            ->assertJsonPath('data.demand_forecast.model', 'fallback');

        $forecast = $response->json('data.demand_forecast.forecast');
        $this->assertCount(730, $forecast);
        $this->assertTrue($response->json('data.demand_forecast.forecast.0.is_long_weekend'));
        $this->assertSame('dry', $response->json('data.demand_forecast.forecast.0.season'));
        $this->assertTrue(collect($forecast)->every(
            fn (array $point) => is_numeric($point['expected_occupancy'])
                && $point['expected_occupancy'] >= 0
                && $point['expected_occupancy'] <= 100,
        ));
    }

    public function test_dashboard_retries_forecast_when_service_is_waking_up(): void
    {
        Http::fake([
            '*' => Http::sequence()
                ->push(['detail' => 'service unavailable'], 503)
                ->push([
                    'model' => 'sarimax',
                    'forecast' => array_map(
                        fn (int $offset) => [
                            'date' => now()->startOfDay()->addDays($offset + 1)->toDateString(),
                            'expected_bookings' => 0,
                            'expected_occupancy' => 0,
                            'factor' => 1,
                            'is_weekend' => false,
                            'is_long_weekend' => false,
                            'season' => 'dry',
                            'holiday' => null,
                        ],
                        range(0, 29),
                    ),
                    'backtest' => null,
                    'multipliers' => [
                        'weekend' => 1.22,
                        'holiday' => 1.45,
                        'long_weekend' => 1,
                        'dry_season' => 1,
                        'rainy_season' => 1,
                        'months' => array_fill(0, 12, 1),
                    ],
                ]),
        ]);

        $response = $this->actingAs($this->makeUser('admin'))
            ->getJson('/api/dashboard')
            ->assertOk()
            ->assertJsonPath('data.demand_forecast.model', 'sarimax');

        Http::assertSentCount(2);
        $this->assertNotEmpty($response->json('data.demand_forecast.forecast'));
    }

    public function test_dashboard_uses_fallback_when_forecast_model_is_invalid(): void
    {
        $this->fakeSarimaxForecast(['model' => 'weekday_average']);

        $response = $this->actingAs($this->makeUser('admin'))
            ->getJson('/api/dashboard')
            ->assertOk()
            ->assertJsonPath('data.demand_forecast.model', 'fallback');

        $this->assertNotEmpty($response->json('data.demand_forecast.forecast'));
    }

    public function test_dashboard_accepts_the_selected_weekday_baseline_model(): void
    {
        $this->fakeSarimaxForecast(['model' => 'weekday_seasonal_naive']);

        $response = $this->actingAs($this->makeUser('admin'))
            ->getJson('/api/dashboard')
            ->assertOk()
            ->assertJsonPath('data.demand_forecast.model', 'weekday_seasonal_naive');

        $factors = collect($response->json('data.demand_forecast.factors'))->keyBy('key');
        $this->assertSame(
            'Weekday seasonal baseline selected by rolling validation',
            $factors['history']['impact'],
        );
    }

    public function test_page_view_tracking_records_a_row(): void
    {
        $this->postJson('/api/page-views', ['path' => '/services'])
            ->assertStatus(201);

        $this->assertDatabaseHas('page_views', ['path' => '/services']);
        $this->assertSame(1, PageView::count());
    }

    public function test_page_view_tracking_validates_path(): void
    {
        $this->postJson('/api/page-views', [])
            ->assertStatus(422);
    }
}
