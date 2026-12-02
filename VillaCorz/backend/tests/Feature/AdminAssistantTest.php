<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\BookingRoom;
use App\Models\Payment;
use App\Models\Service;
use App\Models\User;
use Carbon\Carbon;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class AdminAssistantTest extends TestCase
{
    use RefreshDatabase;

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        CarbonImmutable::setTestNow();
        parent::tearDown();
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

    private function seedData(User $user): void
    {
        $service = Service::create([
            'created_by' => $user->id,
            'name' => 'Seaview Room',
            'description' => 'A room with a view.',
            'price' => 2500,
            'status' => 'active',
            'kind' => 'room',
        ]);

        $booking = Booking::create([
            'user_id' => $user->id,
            'reference' => 'VC-AI-'.uniqid(),
            'contact_name' => 'Private Guest',
            'contact_email' => 'private-guest-'.uniqid().'@example.com',
            'check_in' => now()->subDays(3)->startOfDay(),
            'check_out' => now()->subDay()->startOfDay(),
            'nights' => 2,
            'adults' => 2,
            'kids' => 0,
            'subtotal' => 5000,
            'total' => 5000,
            'currency' => 'PHP',
            'status' => 'confirmed',
            'payment_method' => 'GCash',
            'confirmed_at' => now()->subDays(5),
        ]);

        BookingRoom::create([
            'booking_id' => $booking->id,
            'service_id' => $service->id,
            'service_name' => $service->name,
            'kind' => $service->kind,
            'adults' => 2,
            'kids' => 0,
            'weekday_price' => $service->price,
            'weekend_price' => $service->price,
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
            'idempotency_key' => 'ai-demo-'.$booking->id,
            'qr_token_hash' => hash('sha256', uniqid()),
            'qr_url' => 'http://localhost/pay/x',
            'qr_expires_at' => now()->addHour(),
            'paid_at' => now()->subDays(2),
        ]);
    }

    private function fakeChat(): void
    {
        Http::fake([
            '*/api/chat' => Http::response([
                'model' => 'qwen2.5:3b-instruct',
                'message' => [
                    'role' => 'assistant',
                    'content' => "Revenue rose in the selected window.\nVerify figures in Reports before acting.",
                ],
                'done' => true,
            ]),
        ]);
    }

    public function test_guests_and_customers_cannot_use_the_assistant(): void
    {
        config()->set('assistant.enabled', true);

        $this->postJson('/api/assistant/chat', [
            'message' => 'What happened?',
        ])->assertUnauthorized();

        $customer = $this->makeUser('customer');

        $this->actingAs($customer)
            ->postJson('/api/assistant/chat', [
                'message' => 'What happened?',
            ])
            ->assertForbidden();
    }

    public function test_long_history_content_is_truncated_automatically(): void
    {
        config()->set('assistant.enabled', true);
        $admin = $this->makeUser('admin');
        $this->seedData($admin);
        $this->fakeChat();

        $response = $this->actingAs($admin)->postJson('/api/assistant/chat', [
            'message' => 'What happened with revenue?',
            'history' => [
                ['role' => 'assistant', 'content' => str_repeat('long ', 400)],
            ],
        ]);

        $response->assertOk();

        Http::assertSent(function (HttpRequest $request): bool {
            $messages = $request->data()['messages'] ?? [];

            foreach ($messages as $message) {
                if (($message['role'] ?? null) === 'assistant') {
                    return mb_strlen((string) ($message['content'] ?? '')) <= 1200;
                }
            }

            return false;
        });
    }

    public function test_admin_can_ask_a_grounded_question(): void
    {
        Carbon::setTestNow('2026-11-18 12:00:00');
        CarbonImmutable::setTestNow('2026-11-18 12:00:00');
        config()->set('assistant.enabled', true);
        $admin = $this->makeUser('admin');
        $this->seedData($admin);
        $this->fakeChat();

        $response = $this->actingAs($admin)->postJson('/api/assistant/chat', [
            'message' => 'What happened with revenue?',
            'context' => [
                'page' => 'reports',
                'report' => 'revenue',
                'range' => 'month',
            ],
            'history' => [
                ['role' => 'user', 'content' => 'Hello'],
                ['role' => 'assistant', 'content' => 'Hi'],
            ],
        ]);

        $response->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.sources.page', 'reports')
            ->assertJsonPath('data.sources.report', 'revenue')
            ->assertJsonPath('data.sources.window.start', '2026-11-01')
            ->assertJsonPath('data.sources.window.end', '2026-11-30')
            ->assertJsonPath('data.sources.window.days', 30)
            ->assertJsonPath('data.answer', "Revenue rose in the selected window.\nVerify figures in Reports before acting.");

        Http::assertSent(function (HttpRequest $request) {
            $body = $request->data();
            $encoded = json_encode($body);
            $system = $body['messages'][0]['content'] ?? '';
            $last = end($body['messages']);

            return str_contains($system, 'HARD RULES')
                && str_contains($system, '"revenue"')
                && str_contains($system, 'Seaview Room')
                && str_contains($last['content'], '<user_question>')
                && ! str_contains((string) $encoded, 'private-guest')
                && ! str_contains((string) $encoded, 'VC-AI-');
        });
    }

    public function test_assistant_snapshot_includes_the_selected_comparison_window(): void
    {
        Carbon::setTestNow('2026-11-18 12:00:00');
        CarbonImmutable::setTestNow('2026-11-18 12:00:00');
        config()->set('assistant.enabled', true);
        $admin = $this->makeUser('admin');
        $this->seedData($admin);
        Payment::query()->firstOrFail()->forceFill([
            'paid_at' => '2026-10-15 12:00:00',
        ])->saveQuietly();
        $this->fakeChat();

        $this->actingAs($admin)->postJson('/api/assistant/chat', [
            'message' => 'Compare the selected revenue windows.',
            'context' => [
                'page' => 'reports',
                'report' => 'revenue',
                'from' => '2026-11-01',
                'to' => '2026-11-30',
                'comparison' => [
                    'from' => '2026-10-01',
                    'to' => '2026-10-31',
                ],
            ],
            'history' => [],
        ])->assertOk();

        Http::assertSent(function (HttpRequest $request): bool {
            $system = $request->data()['messages'][0]['content'] ?? '';

            return str_contains($system, '"selected_comparison"')
                && str_contains($system, '"start": "2026-10-01"')
                && str_contains($system, '"end": "2026-10-31"')
                && str_contains($system, '"revenue": 5000');
        });
    }

    public function test_admin_graph_insights_use_local_ollama_when_groq_is_configured(): void
    {
        config()->set('assistant.enabled', true);
        config()->set('assistant.provider', 'groq');
        $admin = $this->makeUser('admin');
        $this->fakeChat();

        $this->actingAs($admin)
            ->postJson('/api/dashboard/graph-insight', [
                'chart' => 'revenue',
                'period' => '2026-11-17',
                'grain' => 'day',
                'values' => [
                    'revenue' => 7500,
                    'bookings' => 3,
                    'visits' => 25,
                ],
                'previous' => [
                    'period' => '2026-11-16',
                    'values' => [
                        'revenue' => 5000,
                        'bookings' => 2,
                        'visits' => 20,
                    ],
                ],
            ])
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.insight', "Revenue rose in the selected window.\nVerify figures in Reports before acting.");

        Http::assertSent(function (HttpRequest $request): bool {
            $data = $request->data();
            $messages = $data['messages'] ?? [];

            return str_ends_with($request->url(), '/api/chat')
                && ($data['model'] ?? null) === config('assistant.model')
                && ($messages[0]['role'] ?? null) === 'system'
                && str_contains((string) ($messages[0]['content'] ?? ''), 'Possible cause:')
                && str_contains((string) ($messages[0]['content'] ?? ''), 'four concise plain-text lines')
                && ($messages[1]['role'] ?? null) === 'user'
                && str_contains((string) ($messages[1]['content'] ?? ''), '"chart":"revenue"');
        });
    }

    public function test_graph_insights_are_admin_only_and_validate_chart_specific_data(): void
    {
        config()->set('assistant.enabled', true);
        $customer = $this->makeUser('customer');

        $this->postJson('/api/dashboard/graph-insight', [])
            ->assertUnauthorized();

        $this->actingAs($customer)
            ->postJson('/api/dashboard/graph-insight', [])
            ->assertForbidden();

        $admin = $this->makeUser('admin');

        $this->actingAs($admin)
            ->postJson('/api/dashboard/graph-insight', [
                'chart' => 'occupancy',
                'period' => '2026-11-17',
                'grain' => 'day',
                'values' => [
                    'occupancy' => 70,
                    'paid_stay_days' => 2,
                    'sarimax' => 3,
                ],
            ])
            ->assertUnprocessable();

        Http::assertNothingSent();
    }

    public function test_graph_insights_report_disabled_and_unavailable_local_ollama(): void
    {
        $admin = $this->makeUser('admin');
        $payload = [
            'chart' => 'backtest',
            'period' => '2026-11-17',
            'grain' => 'day',
            'values' => [
                'actual' => 4,
                'sarimax' => 5,
                'baseline' => 3,
            ],
        ];

        config()->set('assistant.enabled', false);
        $this->actingAs($admin)
            ->postJson('/api/dashboard/graph-insight', $payload)
            ->assertStatus(503);

        config()->set('assistant.enabled', true);
        Http::fake([
            '*/api/chat' => Http::response(['error' => 'unavailable'], 500),
        ]);

        $this->postJson('/api/dashboard/graph-insight', $payload)
            ->assertStatus(502)
            ->assertJsonPath('success', false);
    }

    public function test_disabled_assistant_returns_service_unavailable(): void
    {
        config()->set('assistant.enabled', false);
        $admin = $this->makeUser('admin');

        $this->actingAs($admin)
            ->postJson('/api/assistant/chat', ['message' => 'What happened?'])
            ->assertStatus(503);
    }

    public function test_ollama_failure_returns_bad_gateway(): void
    {
        config()->set('assistant.enabled', true);
        $admin = $this->makeUser('admin');
        Http::fake([
            '*/api/chat' => Http::response(['error' => 'unavailable'], 500),
        ]);

        $this->actingAs($admin)
            ->postJson('/api/assistant/chat', ['message' => 'What happened?'])
            ->assertStatus(502)
            ->assertJsonPath('success', false);
    }

    public function test_status_reports_model_availability(): void
    {
        config()->set('assistant.enabled', true);
        $admin = $this->makeUser('admin');
        Http::fake([
            '*/api/tags' => Http::response(['models' => []]),
        ]);

        $this->actingAs($admin)
            ->getJson('/api/assistant/status')
            ->assertOk()
            ->assertJsonPath('data.reachable', true)
            ->assertJsonPath('data.model', 'qwen2.5:3b-instruct');
    }
}
