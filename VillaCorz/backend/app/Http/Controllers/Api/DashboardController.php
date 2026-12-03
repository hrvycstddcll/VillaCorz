<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\BookingRoom;
use App\Models\CancellationRequest;
use App\Models\ContactSubmission;
use App\Models\PageView;
use App\Models\Payment;
use App\Models\Service;
use App\Models\ServiceReview;
use App\Models\User;
use App\Queries\Offers\OfferMetricsQuery;
use App\Support\DashboardRange;
use App\Support\StayPolicy;
use App\Support\StayTime;
use Carbon\Carbon;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Throwable;

class DashboardController extends Controller
{
    private const ALLOWED_FORECAST_PRESETS = ['14', '30', '60', '90', '180', '365', '730'];

    private const ALLOWED_BACKTEST_RANGES = [0, 7, 14, 30, 60, 90];

    private const ROOM_RECOMMENDATION_HORIZON_DAYS = 60;

    private const FORECAST_HISTORY_START = '2025-01-01';

    private const MINIMUM_PRICE_INCREASE = 500.0;

    private const RECENT_BOOKINGS_LIMIT = 20;

    public function summary(Request $request): JsonResponse
    {
        $window = DashboardRange::window($request->input('range'));
        $range = $window['range'];
        $days = $window['days'];
        $start = Carbon::instance($window['start']);
        $end = Carbon::instance($window['end']);
        $prevStart = Carbon::instance($window['prev_start']);
        $prevEnd = Carbon::instance($window['prev_end']);
        $startDate = $window['start_date'];
        $endDate = $window['end_date'];

        $forecastOptions = $this->resolveForecastOptions($request);
        $forecastPreset = $forecastOptions['preset'];

        // --- Current window metrics ---
        $revenue = (float) Payment::query()
            ->whereIn('status', ['paid', 'refund_pending', 'refunded'])
            ->whereBetween('paid_at', [$start, $end])
            ->selectRaw('COALESCE(SUM(amount - refunded_amount), 0) as net')
            ->value('net');

        $paidCount = Payment::query()
            ->whereIn('status', ['paid', 'refund_pending', 'refunded'])
            ->whereBetween('paid_at', [$start, $end])
            ->count();

        $refundedAmount = (float) Payment::query()
            ->whereIn('status', ['refund_pending', 'refunded'])
            ->whereBetween('last_refunded_at', [$start, $end])
            ->sum('refunded_amount');

        $checkIns = Booking::query()
            ->whereIn('status', ['confirmed', 'completed'])
            ->whereBetween('check_in', [$startDate, $endDate])
            ->count();

        $newBookings = Booking::query()
            ->whereBetween('created_at', [$start, $end])
            ->count();

        $newUsers = User::query()
            ->where('role', 'customer')
            ->whereBetween('created_at', [$start, $end])
            ->count();

        $websiteVisits = PageView::query()
            ->whereBetween('created_at', [$start, $end])
            ->count();

        $cancelledBookings = Booking::query()
            ->whereBetween('created_at', [$start, $end])
            ->where('status', 'cancelled')
            ->count();

        $expiredPayments = Payment::query()
            ->whereBetween('created_at', [$start, $end])
            ->where('status', 'expired')
            ->count();

        $pendingPayments = Payment::query()
            ->whereBetween('created_at', [$start, $end])
            ->where('status', 'pending')
            ->count();

        $conversionRate = $newBookings > 0
            ? round(($paidCount / $newBookings) * 100, 1)
            : 0.0;
        $churnRate = $newBookings > 0
            ? round(($cancelledBookings / $newBookings) * 100, 1)
            : 0.0;
        $dropoffRate = $websiteVisits > 0
            ? round((max(0, $websiteVisits - $paidCount) / $websiteVisits) * 100, 1)
            : 0.0;

        $visitsToBookingDropoff = max(0, $websiteVisits - $newBookings);
        $bookingToPaidDropoff = max(0, $newBookings - $paidCount);
        $totalDropoff = $visitsToBookingDropoff + $bookingToPaidDropoff;
        $dropoffReasonTotal = $expiredPayments + $cancelledBookings + $pendingPayments;

        $revenueByWeekday = array_fill(0, 7, 0.0);
        Payment::query()
            ->whereIn('status', ['paid', 'refund_pending', 'refunded'])
            ->whereBetween('paid_at', [$start, $end])
            ->get(['amount', 'refunded_amount', 'paid_at'])
            ->each(function (Payment $payment) use (&$revenueByWeekday) {
                if ($payment->paid_at !== null) {
                    $weekday = Carbon::parse($payment->paid_at)->dayOfWeek;
                    $revenueByWeekday[$weekday] += ((float) $payment->amount - (float) ($payment->refunded_amount ?? 0));
                }
            });

        $offerMetricsQuery = app(OfferMetricsQuery::class);
        $services = $offerMetricsQuery->services();
        $offerMetrics = $offerMetricsQuery->metricsFor($services, $days, $start, $end);

        $paidStayRooms = BookingRoom::query()
            ->whereHas('booking', function ($query) use ($start, $end) {
                $query->where('status', 'confirmed')
                    ->whereDate('check_in', '<', $end->toDateString())
                    ->whereDate('check_out', '>', $start->toDateString())
                    ->whereHas('payments', fn ($paymentQuery) => $paymentQuery->whereIn('status', ['paid', 'refund_pending', 'refunded']));
            })
            ->with('booking:id,nights,check_in,check_out')
            ->get();
        $occupiedRoomNights = $paidStayRooms->sum(function (BookingRoom $room) use ($start, $end) {
            $booking = $room->booking;
            if ($booking === null) {
                return 0;
            }

            $occupiedFrom = max($start->toDateString(), $booking->check_in->toDateString());
            $occupiedUntil = min($end->toDateString(), $booking->check_out->toDateString());

            return max(0, Carbon::parse($occupiedFrom)->diffInDays(Carbon::parse($occupiedUntil)));
        });
        $stayRevenue = $paidStayRooms->sum(function (BookingRoom $room) use ($start, $end) {
            $booking = $room->booking;
            if ($booking === null || (int) $booking->nights < 1) {
                return 0;
            }

            $occupiedFrom = max($start->toDateString(), $booking->check_in->toDateString());
            $occupiedUntil = min($end->toDateString(), $booking->check_out->toDateString());
            $nightsInRange = max(0, Carbon::parse($occupiedFrom)->diffInDays(Carbon::parse($occupiedUntil)));

            return (float) $room->line_total * ($nightsInRange / $booking->nights);
        });
        $activeServiceCount = $services->where('status', 'active')->count();
        $availableRoomNights = $activeServiceCount * $days;
        $bookedForwardRevenue = (float) Payment::query()
            ->whereIn('status', ['paid', 'refund_pending', 'refunded'])
            ->whereHas('booking', function ($query) {
                $query->where('status', 'confirmed')
                    ->whereBetween('check_in', [now()->toDateString(), now()->addDays(30)->toDateString()]);
            })
            ->selectRaw('COALESCE(SUM(amount - refunded_amount), 0) as net')
            ->value('net');

        $availability = $offerMetricsQuery->availability();
        $demandForecast = $this->buildDemandForecast(
            $services,
            $forecastPreset,
            $forecastOptions['backtest_range'],
            $forecastOptions['include_holidays'],
            $forecastOptions['include_weekends'],
            $forecastOptions['include_python_forecast'],
        );

        $actionCenter = [
            'pending_cancellations' => CancellationRequest::query()->where('status', 'pending')->count(),
            'unpublished_reviews' => ServiceReview::query()->where('status', 'pending')->count(),
            'contact_messages' => ContactSubmission::query()->whereNull('read_at')->count(),
            'expired_payments' => Payment::query()
                ->where(function ($query) {
                    $query->where('status', 'expired')
                        ->orWhere(function ($pendingQuery) {
                            $pendingQuery->where('status', 'pending')
                                ->whereNotNull('qr_expires_at')
                                ->where('qr_expires_at', '<', now());
                        });
                })
                ->count(),
        ];

        // --- Previous window metrics (for deltas) ---
        $prevRevenue = (float) Payment::query()
            ->whereIn('status', ['paid', 'refund_pending', 'refunded'])
            ->whereBetween('paid_at', [$prevStart, $prevEnd])
            ->selectRaw('COALESCE(SUM(amount - refunded_amount), 0) as net')
            ->value('net');

        $prevCheckIns = Booking::query()
            ->whereIn('status', ['confirmed', 'completed'])
            ->whereBetween('check_in', [$prevStart->toDateString(), $prevEnd->toDateString()])
            ->count();

        $prevNewBookings = Booking::query()
            ->whereBetween('created_at', [$prevStart, $prevEnd])
            ->count();

        $prevNewUsers = User::query()
            ->where('role', 'customer')
            ->whereBetween('created_at', [$prevStart, $prevEnd])
            ->count();

        $prevWebsiteVisits = PageView::query()
            ->whereBetween('created_at', [$prevStart, $prevEnd])
            ->count();

        $prevPaidCount = Payment::query()
            ->whereIn('status', ['paid', 'refund_pending', 'refunded'])
            ->whereBetween('paid_at', [$prevStart, $prevEnd])
            ->count();

        $prevCancelledBookings = Booking::query()
            ->whereBetween('created_at', [$prevStart, $prevEnd])
            ->where('status', 'cancelled')
            ->count();

        $prevConversionRate = $prevNewBookings > 0
            ? round(($prevPaidCount / $prevNewBookings) * 100, 1)
            : 0.0;
        $prevChurnRate = $prevNewBookings > 0
            ? round(($prevCancelledBookings / $prevNewBookings) * 100, 1)
            : 0.0;
        $prevDropoffRate = $prevWebsiteVisits > 0
            ? round((max(0, $prevWebsiteVisits - $prevPaidCount) / $prevWebsiteVisits) * 100, 1)
            : 0.0;

        $comparison = [
            'revenue' => $this->delta($revenue, $prevRevenue),
            'check_ins' => $this->delta($checkIns, $prevCheckIns),
            'new_bookings' => $this->delta($newBookings, $prevNewBookings),
            'new_users' => $this->delta($newUsers, $prevNewUsers),
            'website_visits' => $this->delta($websiteVisits, $prevWebsiteVisits),
            'conversion_rate' => $this->delta($conversionRate, $prevConversionRate),
            'churn_rate' => $this->delta($churnRate, $prevChurnRate),
            'dropoff_rate' => $this->delta($dropoffRate, $prevDropoffRate),
        ];

        // --- Per-day series for the chart ---
        $bookingsByDay = Booking::query()
            ->selectRaw('DATE(created_at) as day, COUNT(*) as total')
            ->whereBetween('created_at', [$start, $end])
            ->groupBy('day')
            ->pluck('total', 'day');

        $revenueByDay = Payment::query()
            ->selectRaw('DATE(paid_at) as day, COALESCE(SUM(amount - refunded_amount), 0) as total')
            ->whereIn('status', ['paid', 'refund_pending', 'refunded'])
            ->whereBetween('paid_at', [$start, $end])
            ->groupBy('day')
            ->pluck('total', 'day');

        $visitsByDay = PageView::query()
            ->selectRaw('DATE(created_at) as day, COUNT(*) as total')
            ->whereBetween('created_at', [$start, $end])
            ->groupBy('day')
            ->pluck('total', 'day');

        $series = [];
        $cursor = $start;
        while ($cursor->lte($end)) {
            $day = $cursor->toDateString();
            $series[] = [
                'date' => $day,
                'bookings' => (int) ($bookingsByDay[$day] ?? 0),
                'revenue' => (float) ($revenueByDay[$day] ?? 0),
                'visits' => (int) ($visitsByDay[$day] ?? 0),
            ];
            $cursor = $cursor->addDay();
        }

        // --- Top services by bookings in the selected window ---
        $topServices = $offerMetrics
            ->sortByDesc('bookings')
            ->take(5)
            ->values();

        // --- Recent bookings table ---
        $recentBookings = Booking::query()
            ->with(['user:id,firstname,lastname,email', 'rooms', 'payment'])
            ->latest('created_at')
            ->latest('id')
            ->limit(self::RECENT_BOOKINGS_LIMIT)
            ->get()
            ->map(function (Booking $booking) {
                return [
                    'reference' => $booking->reference,
                    'guest' => $booking->user
                        ? trim($booking->user->firstname.' '.$booking->user->lastname)
                        : $booking->contact_name,
                    'email' => $booking->user?->email ?? $booking->contact_email,
                    'stay' => $booking->rooms->pluck('service_name')->filter()->values()->all(),
                    'status' => $booking->status,
                    'lifecycle' => $booking->lifecycle,
                    'total' => (float) $booking->total,
                    'currency' => $booking->currency,
                    'payment_status' => $booking->payment?->status,
                    'created_at' => $booking->created_at?->toIso8601String(),
                    'check_in' => $booking->check_in?->toDateString(),
                    'check_out' => $booking->check_out?->toDateString(),
                ];
            })
            ->values();

        return response()->json([
            'success' => true,
            'data' => [
                'range' => $range,
                'start' => $startDate,
                'end' => $endDate,
                'metrics' => [
                    'revenue' => $revenue,
                    'refunded_amount' => $refundedAmount,
                    'paid_count' => $paidCount,
                    'check_ins' => $checkIns,
                    'new_bookings' => $newBookings,
                    'new_users' => $newUsers,
                    'website_visits' => $websiteVisits,
                    'cancelled_bookings' => $cancelledBookings,
                    'expired_payments' => $expiredPayments,
                    'pending_payments' => $pendingPayments,
                    'conversion_rate' => $conversionRate,
                    'churn_rate' => $churnRate,
                    'dropoff_rate' => $dropoffRate,
                ],
                'comparison' => $comparison,
                'funnel' => [
                    'visits' => $websiteVisits,
                    'bookings' => $newBookings,
                    'paid' => $paidCount,
                    'dropoff_total' => $totalDropoff,
                    'steps' => [
                        [
                            'key' => 'visits',
                            'label' => 'Site visits',
                            'count' => $websiteVisits,
                            'dropoff' => null,
                            'dropoff_rate' => null,
                        ],
                        [
                            'key' => 'bookings',
                            'label' => 'Bookings started',
                            'count' => $newBookings,
                            'dropoff' => $visitsToBookingDropoff,
                            'dropoff_rate' => $websiteVisits > 0
                                ? round(($visitsToBookingDropoff / $websiteVisits) * 100, 1)
                                : 0.0,
                        ],
                        [
                            'key' => 'paid',
                            'label' => 'Payments completed',
                            'count' => $paidCount,
                            'dropoff' => $bookingToPaidDropoff,
                            'dropoff_rate' => $newBookings > 0
                                ? round(($bookingToPaidDropoff / $newBookings) * 100, 1)
                                : 0.0,
                        ],
                    ],
                ],
                'dropoff_reasons' => [
                    [
                        'key' => 'expired_payments',
                        'label' => 'Expired payments',
                        'count' => $expiredPayments,
                        'share' => $dropoffReasonTotal > 0
                            ? round(($expiredPayments / $dropoffReasonTotal) * 100, 1)
                            : 0.0,
                    ],
                    [
                        'key' => 'cancelled_bookings',
                        'label' => 'Cancelled bookings',
                        'count' => $cancelledBookings,
                        'share' => $dropoffReasonTotal > 0
                            ? round(($cancelledBookings / $dropoffReasonTotal) * 100, 1)
                            : 0.0,
                    ],
                    [
                        'key' => 'pending_payments',
                        'label' => 'Unpaid at window end',
                        'count' => $pendingPayments,
                        'share' => $dropoffReasonTotal > 0
                            ? round(($pendingPayments / $dropoffReasonTotal) * 100, 1)
                            : 0.0,
                    ],
                ],
                'series' => $series,
                'top_services' => $topServices,
                'recent_bookings' => $recentBookings,
                'action_center' => $actionCenter,
                'revenue_by_weekday' => $revenueByWeekday,
                'offer_metrics' => $offerMetrics,
                'availability' => $availability,
                'operational' => [
                    'occupancy' => $availableRoomNights > 0
                        ? round(($occupiedRoomNights / $availableRoomNights) * 100, 1)
                        : 0,
                    'adr' => $occupiedRoomNights > 0
                        ? round($stayRevenue / $occupiedRoomNights, 2)
                        : 0,
                    'revpar' => $availableRoomNights > 0
                        ? round($stayRevenue / $availableRoomNights, 2)
                        : 0,
                    'booked_forward_revenue' => $bookedForwardRevenue,
                ],
                'demand_forecast' => $demandForecast,
                'room_recommendations' => $this->buildRoomRecommendations(
                    $services,
                    $offerMetrics,
                    $demandForecast,
                    $forecastPreset,
                ),
            ],
        ]);
    }

    public function forecast(Request $request): JsonResponse
    {
        $window = DashboardRange::window($request->input('range'));
        $start = Carbon::instance($window['start']);
        $end = Carbon::instance($window['end']);
        $forecastOptions = $this->resolveForecastOptions($request);

        $offerMetricsQuery = app(OfferMetricsQuery::class);
        $services = $offerMetricsQuery->services();
        $offerMetrics = $offerMetricsQuery->metricsFor(
            $services,
            $window['days'],
            $start,
            $end,
        );
        $demandForecast = $this->buildDemandForecast(
            $services,
            $forecastOptions['preset'],
            $forecastOptions['backtest_range'],
            $forecastOptions['include_holidays'],
            $forecastOptions['include_weekends'],
            true,
        );

        return response()->json([
            'success' => true,
            'data' => [
                'demand_forecast' => $demandForecast,
                'room_recommendations' => $this->buildRoomRecommendations(
                    $services,
                    $offerMetrics,
                    $demandForecast,
                    $forecastOptions['preset'],
                ),
            ],
        ]);
    }

    public function trackPageView(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'path' => ['required', 'string', 'max:255'],
            'referrer' => ['nullable', 'string', 'max:512'],
        ]);

        $sessionHash = hash('sha256', (string) $request->ip().'|'.(string) $request->userAgent());

        PageView::create([
            'path' => $validated['path'],
            'session_hash' => $sessionHash,
            'referrer' => $validated['referrer'] ?? null,
        ]);

        return response()->json(['success' => true], 201);
    }

    /**
     * @return array{
     *     preset: string,
     *     backtest_range: int,
     *     include_holidays: bool,
     *     include_weekends: bool,
     *     include_python_forecast: bool
     * }
     */
    private function resolveForecastOptions(Request $request): array
    {
        $preset = (string) $request->input('forecast_preset', '30');
        if (! in_array($preset, self::ALLOWED_FORECAST_PRESETS, true)) {
            $preset = '30';
        }

        $backtestRange = (int) $request->integer('backtest_range', 14);
        if (! in_array($backtestRange, self::ALLOWED_BACKTEST_RANGES, true)) {
            $backtestRange = 14;
        }

        return [
            'preset' => $preset,
            'backtest_range' => $backtestRange,
            'include_holidays' => $request->boolean('include_holidays', true),
            'include_weekends' => $request->boolean('include_weekends', true),
            'include_python_forecast' => $request->boolean('include_forecast', true),
        ];
    }

    /**
     * Forecast daily paid room-stay demand; active services are the capacity proxy.
     */
    private function buildDemandForecast(
        $services,
        string $forecastPreset,
        int $backtestRange,
        bool $includeHolidays,
        bool $includeWeekends,
        bool $includePythonForecast,
    ): array {
        $historyStart = Carbon::parse(self::FORECAST_HISTORY_START, StayTime::TIMEZONE)
            ->startOfDay();
        $today = now()->startOfDay();
        if ($historyStart->gt($today)) {
            $historyStart = $today;
        }
        $historyDays = (int) $historyStart->diffInDays($today) + 1;
        $history = $this->occupancyHistory($historyDays);
        $holidays = $this->philippineHolidays();
        $activeServiceCount = max(1, $services->where('status', 'active')->count());

        $forecastStart = now()->startOfDay()->addDay();
        $forecastAsOfDate = $forecastStart->copy()->subDay()->toDateString();
        $presetDays = max(1, (int) $forecastPreset);
        $forecastEnd = $forecastStart->copy()->addDays($presetDays - 1);

        if ($includePythonForecast) {
            try {
                $pythonForecast = $this->requestPythonForecast(
                    $history,
                    $holidays,
                    $activeServiceCount,
                    $presetDays,
                    $forecastAsOfDate,
                    $backtestRange,
                    $includeHolidays,
                    $includeWeekends,
                );
            } catch (Throwable $exception) {
                report($exception);

                $pythonForecast = $this->buildFallbackForecast(
                    $history,
                    $holidays,
                    $activeServiceCount,
                    $presetDays,
                    $forecastAsOfDate,
                    $includeHolidays,
                    $includeWeekends,
                );
            }
        } else {
            $pythonForecast = $this->buildFallbackForecast(
                $history,
                $holidays,
                $activeServiceCount,
                $presetDays,
                $forecastAsOfDate,
                $includeHolidays,
                $includeWeekends,
            );
        }

        $forecastStartKey = $forecastStart->toDateString();
        $forecastEndKey = $forecastEnd->toDateString();
        $selectedForecast = collect($pythonForecast['forecast'])
            ->filter(fn (array $day) => $day['date'] >= $forecastStartKey && $day['date'] <= $forecastEndKey)
            ->values();
        $monthlyForecast = $selectedForecast
            ->groupBy(fn (array $day) => substr($day['date'], 0, 7))
            ->map(function ($days, string $monthKey): array {
                $month = Carbon::parse($monthKey.'-01');

                return [
                    'date' => $month->toDateString(),
                    'label' => $month->format('M Y'),
                    'days' => $days->count(),
                    'expected_room_nights' => round((float) $days->sum('expected_room_nights'), 1),
                    'expected_occupancy' => round((float) $days->avg('expected_occupancy'), 1),
                ];
            })
            ->values()
            ->all();
        $peakDay = $selectedForecast->sortByDesc('expected_occupancy')->first();
        $multipliers = $pythonForecast['multipliers'];

        $holidayImpact = '+45% expected room-nights on holiday dates';
        $longWeekendImpact = 'Long-weekend effect is not learned by the fallback forecast';
        $seasonImpact = 'Seasonal effects are not applied by the fallback forecast';
        $monthlyImpact = 'Monthly effects are not applied by the fallback forecast';
        $historyImpact = match ($pythonForecast['model']) {
            'sarimax' => 'SARIMAX learns from paid stay-days per day',
            'weekday_seasonal_naive' => 'Weekday seasonal baseline selected by rolling validation',
            default => 'Fallback forecast uses average paid stay-days per day',
        };
        if ($includeHolidays && $multipliers !== null) {
            $holidayImpact = sprintf(
                '%+d%% expected room-nights on holidays, learned from stay history',
                round(($multipliers['holiday'] - 1) * 100),
            );
            $longWeekendImpact = sprintf(
                '%+d%% expected room-nights on long-weekend dates, learned from stay history',
                round(($multipliers['long_weekend'] - 1) * 100),
            );
        }
        if ($multipliers !== null) {
            $seasonImpact = sprintf(
                'Dry months average %+d%%; rainy months average %+d%%',
                round(($multipliers['dry_season'] - 1) * 100),
                round(($multipliers['rainy_season'] - 1) * 100),
            );
            $months = $multipliers['months'];
            $highestMonth = array_search(max($months), $months, true);
            $lowestMonth = array_search(min($months), $months, true);
            if (abs(max($months) - 1.0) < 0.01 && abs(min($months) - 1.0) < 0.01) {
                $monthlyImpact = 'Monthly factors remain neutral until the annual sample is sufficiently representative';
            } else {
                $monthNames = [
                    'January', 'February', 'March', 'April', 'May', 'June',
                    'July', 'August', 'September', 'October', 'November', 'December',
                ];
                $monthlyImpact = sprintf(
                    '%s %+d%%; %s %+d%%, learned from year-normalized history',
                    $monthNames[$highestMonth],
                    round(($months[$highestMonth] - 1) * 100),
                    $monthNames[$lowestMonth],
                    round(($months[$lowestMonth] - 1) * 100),
                );
            }
        }

        $weekendImpact = '+22% expected room-nights Fri–Sun';
        if ($includeWeekends && $multipliers !== null) {
            $weekendImpact = sprintf(
                '%+d%% expected room-nights Fri–Sun, learned from stay history',
                round(($multipliers['weekend'] - 1) * 100),
            );
        }

        return [
            'model' => $pythonForecast['model'],
            'forecast_preset' => $forecastPreset,
            'forecast_window' => [
                'start' => $forecastStartKey,
                'end' => $forecastEndKey,
            ],
            'forecast' => $selectedForecast->all(),
            'monthly_forecast' => $monthlyForecast,
            'holiday_days' => $selectedForecast->filter(fn ($day) => $day['holiday'] !== null)->count(),
            'long_weekend_days' => $selectedForecast->filter(fn ($day) => $day['is_long_weekend'])->count(),
            'average_forecast_occupancy' => round((float) ($selectedForecast->avg('expected_occupancy') ?? 0), 1),
            'expected_room_nights' => round((float) $selectedForecast->sum('expected_room_nights'), 1),
            'peak_day' => $peakDay === null ? null : [
                'date' => $peakDay['date'],
                'label' => $peakDay['label'],
                'expected_occupancy' => $peakDay['expected_occupancy'],
            ],
            'accuracy' => $pythonForecast['backtest'],
            'factors' => [
                [
                    'key' => 'history',
                    'label' => 'Stay history since 2025',
                    'impact' => $historyImpact,
                ],
                [
                    'key' => 'holidays',
                    'label' => 'Philippine holidays',
                    'impact' => $includeHolidays ? $holidayImpact : 'Excluded from this forecast',
                ],
                [
                    'key' => 'weekends',
                    'label' => 'Weekend pattern',
                    'impact' => $includeWeekends ? $weekendImpact : 'Excluded from this forecast',
                ],
                [
                    'key' => 'long_weekends',
                    'label' => 'Long weekends',
                    'impact' => $includeHolidays ? $longWeekendImpact : 'Excluded with holidays',
                ],
                [
                    'key' => 'seasons',
                    'label' => 'Dry and rainy seasons',
                    'impact' => $seasonImpact,
                ],
                [
                    'key' => 'monthly_seasonality',
                    'label' => 'Jan–Dec pattern',
                    'impact' => $monthlyImpact,
                ],
            ],
        ];
    }

    private function buildRoomRecommendations(
        $services,
        $offerMetrics,
        array $demandForecast,
        string $forecastPreset,
    ): array {
        $forecastWindowDays = min(
            self::ROOM_RECOMMENDATION_HORIZON_DAYS,
            max(1, (int) $forecastPreset),
        );
        $forecast = collect($demandForecast['forecast'] ?? [])
            ->take($forecastWindowDays)
            ->values();
        if ($forecast->isEmpty()) {
            return [];
        }
        $forecastWindowDays = $forecast->count();

        $selectedStart = Carbon::parse($forecast->first()['date'])->startOfDay();
        $selectedEnd = Carbon::parse($forecast->last()['date'])->startOfDay();
        $forwardStart = $selectedStart->toDateString();
        $forwardEnd = $selectedEnd->copy()->addDay()->toDateString();

        $forwardRooms = BookingRoom::query()
            ->whereHas('booking', function ($query) use ($forwardStart, $forwardEnd) {
                $query->where('status', 'confirmed')
                    ->whereDate('check_in', '<', $forwardEnd)
                    ->whereDate('check_out', '>', $forwardStart)
                    ->whereHas('payments', fn ($paymentQuery) => $paymentQuery->whereIn('status', ['paid', 'refund_pending', 'refunded']));
            })
            ->with('booking:id,check_in,check_out')
            ->get(['service_id', 'booking_id']);

        $forwardNights = [];
        foreach ($forwardRooms as $room) {
            if ($room->service_id === null || $room->booking === null) {
                continue;
            }

            $occupiedFrom = max($forwardStart, $room->booking->check_in->toDateString());
            $occupiedUntil = min($forwardEnd, $room->booking->check_out->toDateString());
            $nights = max(
                0,
                Carbon::parse($occupiedFrom)->diffInDays(Carbon::parse($occupiedUntil)),
            );
            $forwardNights[(int) $room->service_id] = ($forwardNights[(int) $room->service_id] ?? 0) + $nights;
        }

        $metricsByService = $offerMetrics->keyBy('service_id');
        $holidayDays = $forecast->filter(fn (array $day) => $day['holiday'] !== null)->count();
        $avgForecastOccupancy = (float) ($forecast->avg('expected_occupancy') ?? 0);
        $avgWeekendOccupancy = (float) ($forecast
            ->filter(fn (array $day) => $day['is_weekend'])
            ->avg('expected_occupancy') ?? 0);
        $avgHolidayOccupancy = (float) ($forecast
            ->filter(fn (array $day) => $day['holiday'] !== null)
            ->avg('expected_occupancy') ?? 0);

        return $services->where('status', 'active')->map(function (Service $service) use (
            $metricsByService,
            $forwardNights,
            $forecastWindowDays,
            $avgForecastOccupancy,
            $avgWeekendOccupancy,
            $avgHolidayOccupancy,
            $holidayDays,
        ) {
            $metrics = $metricsByService->get($service->id);
            $currentOccupancy = min(100.0, max(0.0, (float) ($metrics['occupancy'] ?? 0)));
            $forwardOccupancy = min(
                100.0,
                max(0.0, round((($forwardNights[(int) $service->id] ?? 0) / max(1, $forecastWindowDays)) * 100, 1)),
            );
            $demandScore = ($currentOccupancy * 0.55) + ($forwardOccupancy * 0.25) + ($avgForecastOccupancy * 0.2);

            $change = 0;
            $reasons = [];
            if ($demandScore >= 70) {
                $change = $demandScore >= 80 ? 12 : 8;
                $reasons[] = "Strong forward demand in the {$forecastWindowDays}-day forecast window";
            } elseif ($demandScore < 40) {
                $change = $demandScore < 25 ? -10 : -5;
                $reasons[] = 'Soft occupancy in the current and forward window';
            }

            if ($holidayDays > 0) {
                $holidayLift = $holidayDays >= 4 ? 15 : ($holidayDays >= 2 ? 12 : 8);
                if ($change < $holidayLift) {
                    $change = $holidayLift;
                }
                $reasons[] = "{$holidayDays} Philippine holiday date(s) fall in the forecast window";
            }
            if ($avgHolidayOccupancy >= 65 && $change < 15) {
                $change = 15;
                $reasons[] = 'Holiday dates show peak forecast occupancy';
            }
            if ($avgWeekendOccupancy >= 55 && $change < 5) {
                $change = 5;
                $reasons[] = 'Weekend forecast occupancy is above 55%';
            }
            if ($forwardOccupancy >= 60) {
                $reasons[] = "Most of the {$forecastWindowDays}-day forecast window is already booked";
            }
            if ($currentOccupancy >= 75) {
                $reasons[] = 'Recent occupancy is above target';
            }
            if ($reasons === []) {
                $reasons[] = 'Demand is steady; hold the current price';
            }
            $reasons = array_values(array_unique($reasons));

            $bookingCount = (int) ($metrics['bookings'] ?? 0);
            $confidence = $bookingCount >= 5 ? 'high' : ($bookingCount >= 2 ? 'medium' : 'low');
            $currentPrice = (float) $service->price;
            $suggestedPrice = round($currentPrice * (1 + ($change / 100)), 2);
            if ($change > 0) {
                $suggestedPrice = round(
                    max($suggestedPrice, $currentPrice + self::MINIMUM_PRICE_INCREASE),
                    2,
                );
            }
            $effectiveChange = $currentPrice > 0
                ? round((($suggestedPrice - $currentPrice) / $currentPrice) * 100, 1)
                : $change;

            return [
                'service_id' => $service->id,
                'name' => $service->name,
                'current_price' => $currentPrice,
                'suggested_price' => $suggestedPrice,
                'change_percent' => $effectiveChange,
                'direction' => $change > 0 ? 'increase' : ($change < 0 ? 'decrease' : 'hold'),
                'confidence' => $confidence,
                'current_occupancy' => $currentOccupancy,
                'forward_occupancy' => $forwardOccupancy,
                'demand_score' => round($demandScore, 1),
                'reasons' => $reasons,
            ];
        })->sortByDesc('demand_score')->values()->all();
    }

    /**
     * Count paid-day windows by their PHT start date. The API keeps the
     * historical "bookings" key, but each unit is now a paid 22-hour stay.
     *
     * @return array<int, array{date: string, bookings: int}>
     */
    private function occupancyHistory(int $days): array
    {
        $start = now()->subDays($days - 1)->startOfDay();
        $startKey = $start->toDateString();
        $endKey = now()->toDateString();

        $bookingRooms = BookingRoom::query()
            ->whereHas('booking', function ($query) use ($startKey, $endKey) {
                $query->whereIn('status', ['confirmed', 'completed'])
                    ->whereDate('check_in', '<=', $endKey)
                    ->whereDate('check_out', '>=', $startKey)
                    ->whereHas('payments', fn ($paymentQuery) => $paymentQuery->whereIn('status', ['paid', 'refund_pending', 'refunded']));
            })
            ->whereHas('service', fn ($serviceQuery) => $serviceQuery->where('status', 'active'))
            ->with('booking:id,check_in,check_out,paid_days,nights')
            ->get(['booking_id']);

        $counts = array_fill(0, $days, 0);
        foreach ($bookingRooms as $room) {
            $booking = $room->booking;
            if ($booking === null || $booking->check_in === null) {
                continue;
            }

            $paidDays = (int) ($booking->paid_days ?? 0);
            if ($paidDays < 1) {
                continue;
            }

            foreach (StayPolicy::windows($booking->check_in, $paidDays) as $window) {
                $index = (int) $start->diffInDays(Carbon::parse($window['date'])->startOfDay(), false);
                if ($index >= 0 && $index < $days) {
                    $counts[$index]++;
                }
            }
        }

        $history = [];
        for ($offset = 0; $offset < $days; $offset++) {
            $history[] = [
                'date' => $start->copy()->addDays($offset)->toDateString(),
                'bookings' => $counts[$offset],
            ];
        }

        return $history;
    }

    /**
     * Request and validate the required SARIMAX forecast from Python.
     *
     * @param  array<int, array{date: string, bookings: int}>  $history
     * @param  array<string, string>  $holidays
     * @return array{
     *     forecast: array<int, array<string, mixed>>,
     *     model: 'sarimax'|'weekday_seasonal_naive',
     *     backtest: array<string, mixed>|null,
     *     multipliers: array{
     *         weekend: float,
     *         holiday: float,
     *         long_weekend: float,
     *         dry_season: float,
     *         rainy_season: float,
     *         months: array<int, float>
     *     }|null
     * }
     */
    private function requestPythonForecast(
        array $history,
        array $holidays,
        int $activeServiceCount,
        int $horizon,
        string $asOfDate,
        int $backtestDays,
        bool $includeHolidays,
        bool $includeWeekends,
    ): array {
        $url = rtrim((string) config('forecasting.url'), '/');
        if ($url === '') {
            throw new HttpException(503, 'SARIMAX forecasting service is not configured.');
        }

        $payload = [
            'history' => $history,
            'holidays' => $holidays,
            'active_services' => max(1, $activeServiceCount),
            'horizon' => $horizon,
            'backtest_days' => $backtestDays,
            'include_holidays' => $includeHolidays,
            'include_weekends' => $includeWeekends,
            'as_of_date' => $asOfDate,
        ];
        $timeout = max(1, (int) config('forecasting.timeout', 90));
        $response = null;
        $connectionException = null;

        for ($attempt = 1; $attempt <= 2; $attempt++) {
            try {
                $candidate = Http::timeout($timeout)
                    ->acceptJson()
                    ->post($url.'/forecast', $payload);

                if ($candidate->successful()) {
                    $response = $candidate;
                    break;
                }

                if ($attempt === 2 || $candidate->status() < 500) {
                    throw new HttpException(503, 'SARIMAX forecasting service returned an error.');
                }
            } catch (ConnectionException $exception) {
                $connectionException = $exception;

                if ($attempt === 2) {
                    throw new HttpException(503, 'SARIMAX forecasting service is unavailable.', $exception);
                }
            }

            usleep(500_000);
        }

        if ($response === null) {
            throw new HttpException(503, 'SARIMAX forecasting service is unavailable.', $connectionException);
        }

        $payload = $response->json();
        $forecastModel = is_array($payload) ? ($payload['model'] ?? null) : null;
        if (
            ! is_string($forecastModel)
            || ! in_array($forecastModel, ['sarimax', 'weekday_seasonal_naive'], true)
        ) {
            throw new HttpException(503, 'SARIMAX forecasting service returned an invalid model.');
        }

        $forecast = $payload['forecast'] ?? null;
        if (! is_array($forecast) || count($forecast) !== $horizon) {
            throw new HttpException(503, 'SARIMAX forecasting service returned an incomplete forecast.');
        }

        $normalized = [];
        foreach (array_values($forecast) as $index => $point) {
            if (
                ! is_array($point)
                || ! isset($point['date'], $point['expected_bookings'], $point['expected_occupancy'])
                || ! is_numeric($point['expected_bookings'])
                || ! is_numeric($point['expected_occupancy'])
                || ! is_finite((float) $point['expected_bookings'])
                || ! is_finite((float) $point['expected_occupancy'])
            ) {
                throw new HttpException(503, 'SARIMAX forecasting service returned an invalid forecast.');
            }

            $date = Carbon::parse((string) $point['date']);
            $expectedDate = Carbon::parse($asOfDate, StayTime::TIMEZONE)
                ->startOfDay()
                ->addDays($index + 1)
                ->toDateString();
            if ($date->toDateString() !== $expectedDate) {
                throw new HttpException(503, 'SARIMAX forecasting service returned a non-contiguous forecast.');
            }
            $season = $point['season'] ?? ($date->month >= 6 && $date->month <= 11 ? 'rainy' : 'dry');
            if (! in_array($season, ['dry', 'rainy'], true)) {
                throw new HttpException(503, 'SARIMAX forecasting service returned an invalid season.');
            }
            $expectedRoomNights = max(0.0, (float) $point['expected_bookings']);
            $normalized[] = [
                'date' => $date->toDateString(),
                'label' => $date->format('M j'),
                'expected_room_nights' => round($expectedRoomNights, 1),
                'expected_occupancy' => round(
                    min(100.0, max(0.0, ($expectedRoomNights / max(1, $activeServiceCount)) * 100)),
                    1,
                ),
                'factor' => round((float) ($point['factor'] ?? 1), 2),
                'is_weekend' => (bool) ($point['is_weekend'] ?? false),
                'is_long_weekend' => (bool) ($point['is_long_weekend'] ?? false),
                'season' => $season,
                'holiday' => isset($point['holiday']) && $point['holiday'] !== ''
                    ? (string) $point['holiday']
                    : null,
            ];
        }

        $rawMultipliers = $payload['multipliers'] ?? null;
        if (! is_array($rawMultipliers)) {
            throw new HttpException(503, 'SARIMAX forecasting service returned invalid multipliers.');
        }

        $monthlyMultipliers = $rawMultipliers['months'] ?? null;
        if (! is_array($monthlyMultipliers) || count($monthlyMultipliers) !== 12) {
            throw new HttpException(503, 'SARIMAX forecasting service returned invalid monthly factors.');
        }

        $monthlyMultipliers = array_values($monthlyMultipliers);
        foreach ($monthlyMultipliers as $monthlyMultiplier) {
            if (
                ! is_numeric($monthlyMultiplier)
                || ! is_finite((float) $monthlyMultiplier)
                || (float) $monthlyMultiplier < 0.75
                || (float) $monthlyMultiplier > 1.35
            ) {
                throw new HttpException(503, 'SARIMAX forecasting service returned invalid monthly factors.');
            }
        }

        $weekend = $rawMultipliers['weekend'] ?? null;
        $holiday = $rawMultipliers['holiday'] ?? null;
        $multipliers = [
            'weekend' => is_numeric($weekend) && is_finite((float) $weekend)
                ? round((float) $weekend, 2)
                : 1.22,
            'holiday' => is_numeric($holiday) && is_finite((float) $holiday)
                ? round((float) $holiday, 2)
                : 1.45,
            'long_weekend' => is_numeric($rawMultipliers['long_weekend'] ?? null)
                && is_finite((float) $rawMultipliers['long_weekend'])
                ? round((float) $rawMultipliers['long_weekend'], 2)
                : 1.0,
            'dry_season' => is_numeric($rawMultipliers['dry_season'] ?? null)
                && is_finite((float) $rawMultipliers['dry_season'])
                ? round((float) $rawMultipliers['dry_season'], 2)
                : 1.0,
            'rainy_season' => is_numeric($rawMultipliers['rainy_season'] ?? null)
                && is_finite((float) $rawMultipliers['rainy_season'])
                ? round((float) $rawMultipliers['rainy_season'], 2)
                : 1.0,
            'months' => array_map(
                fn ($value) => round((float) $value, 2),
                $monthlyMultipliers,
            ),
        ];

        $backtest = null;
        $rawBacktest = $payload['backtest'] ?? null;
        if ($rawBacktest !== null) {
            if (
                ! is_array($rawBacktest)
                || ($rawBacktest['model'] ?? null) !== 'sarimax'
                || ($rawBacktest['baseline_model'] ?? null) !== 'weekday_seasonal_naive'
                || ! is_numeric($rawBacktest['baseline_mae'] ?? null)
                || ! array_key_exists('baseline_wape', $rawBacktest)
                || ($rawBacktest['baseline_wape'] !== null && ! is_numeric($rawBacktest['baseline_wape']))
                || ($rawBacktest['baseline_wape'] !== null && ! is_finite((float) $rawBacktest['baseline_wape']))
                || ! is_numeric($rawBacktest['folds'] ?? null)
                || ! is_array($rawBacktest['points'] ?? null)
            ) {
                throw new HttpException(503, 'SARIMAX forecasting service returned an invalid backtest.');
            }

            $backtestPoints = [];
            foreach ($rawBacktest['points'] as $point) {
                if (
                    ! is_array($point)
                    || ! isset($point['date'], $point['actual_bookings'], $point['predicted_bookings'])
                    || ! isset($point['baseline_bookings'])
                    || ! is_numeric($point['actual_bookings'])
                    || ! is_numeric($point['predicted_bookings'])
                    || ! is_numeric($point['baseline_bookings'])
                    || ! is_finite((float) $point['actual_bookings'])
                    || ! is_finite((float) $point['predicted_bookings'])
                    || ! is_finite((float) $point['baseline_bookings'])
                ) {
                    throw new HttpException(503, 'SARIMAX forecasting service returned an invalid backtest point.');
                }

                $date = Carbon::parse((string) $point['date']);
                $backtestPoints[] = [
                    'date' => $date->toDateString(),
                    'label' => $date->format('M j'),
                    'actual_room_nights' => round((float) $point['actual_bookings'], 1),
                    'predicted_room_nights' => round((float) $point['predicted_bookings'], 1),
                    'baseline_room_nights' => round((float) $point['baseline_bookings'], 1),
                ];
            }

            if ($backtestPoints !== []) {
                $backtest = [
                    'window_days' => (int) ($rawBacktest['window_days'] ?? $backtestDays),
                    'model' => 'sarimax',
                    'folds' => (int) $rawBacktest['folds'],
                    'mae' => round((float) ($rawBacktest['mae'] ?? 0), 2),
                    'mape' => isset($rawBacktest['mape']) && $rawBacktest['mape'] !== null
                        ? round((float) $rawBacktest['mape'], 1)
                        : null,
                    'wape' => isset($rawBacktest['wape']) && $rawBacktest['wape'] !== null
                        ? round((float) $rawBacktest['wape'], 1)
                        : null,
                    'baseline_model' => (string) $rawBacktest['baseline_model'],
                    'baseline_mae' => round((float) $rawBacktest['baseline_mae'], 2),
                    'baseline_wape' => isset($rawBacktest['baseline_wape']) && $rawBacktest['baseline_wape'] !== null
                        ? round((float) $rawBacktest['baseline_wape'], 1)
                        : null,
                    'points' => $backtestPoints,
                ];
            }
        }

        return [
            'forecast' => $normalized,
            'model' => $forecastModel,
            'backtest' => $backtest,
            'multipliers' => $multipliers,
        ];
    }

    private function buildFallbackForecast(
        array $history,
        array $holidays,
        int $activeServiceCount,
        int $horizon,
        string $asOfDate,
        bool $includeHolidays,
        bool $includeWeekends,
    ): array {
        $baseline = $history === [] ? 0.0 : max(0.0, (float) (collect($history)->avg('bookings') ?? 0));
        $forecast = [];
        $start = Carbon::parse($asOfDate, StayTime::TIMEZONE)->startOfDay()->addDay();
        $longWeekendDates = $includeHolidays ? $this->longWeekendDateKeys($holidays) : [];

        for ($offset = 0; $offset < $horizon; $offset++) {
            $date = $start->copy()->addDays($offset);
            $dateKey = $date->toDateString();
            $factor = 1.0;
            $isWeekend = in_array($date->dayOfWeekIso, [5, 6, 7], true);

            if ($includeWeekends && $isWeekend) {
                $factor *= 1.22;
            }

            $holiday = $includeHolidays ? ($holidays[$dateKey] ?? null) : null;
            $isLongWeekend = isset($longWeekendDates[$dateKey]);
            if ($holiday !== null) {
                $factor *= 1.45;
            }

            $expected = round(max(0.0, $baseline * $factor), 1);

            $forecast[] = [
                'date' => $dateKey,
                'label' => $date->format('M j'),
                'expected_room_nights' => $expected,
                'expected_occupancy' => min(100.0, max(0.0, round(($expected / max(1, $activeServiceCount)) * 100, 1))),
                'factor' => round($factor, 2),
                'is_weekend' => $isWeekend,
                'is_long_weekend' => $isLongWeekend,
                'season' => $date->month >= 6 && $date->month <= 11 ? 'rainy' : 'dry',
                'holiday' => $holiday,
            ];
        }

        return [
            'forecast' => $forecast,
            'model' => 'fallback',
            'backtest' => null,
            'multipliers' => null,
        ];
    }

    /**
     * Mark long weekends that include a holiday on Monday, Tuesday, Thursday, or Friday.
     *
     * @param  array<string, string>  $holidays
     * @return array<string, true>
     */
    private function longWeekendDateKeys(array $holidays): array
    {
        $dates = [];
        foreach (array_keys($holidays) as $holidayKey) {
            $holiday = Carbon::parse($holidayKey)->startOfDay();
            $weekday = $holiday->dayOfWeekIso;

            if ($weekday === 1) {
                $start = $holiday->copy()->subDays(2);
                $end = $holiday;
            } elseif ($weekday === 2) {
                $start = $holiday->copy()->subDays(3);
                $end = $holiday;
            } elseif ($weekday === 4) {
                $start = $holiday;
                $end = $holiday->copy()->addDays(3);
            } elseif ($weekday === 5) {
                $start = $holiday;
                $end = $holiday->copy()->addDays(2);
            } else {
                continue;
            }

            for ($date = $start->copy(); $date->lte($end); $date->addDay()) {
                $dates[$date->toDateString()] = true;
            }
        }

        return $dates;
    }

    /**
     * @return array<string, string>
     */
    private function philippineHolidays(): array
    {
        $holidays = [];
        $currentYear = (int) now()->year;

        foreach (range($currentYear - 1, $currentYear + 2) as $year) {
            $holidays["{$year}-01-01"] = "New Year's Day";
            $holidays["{$year}-04-09"] = 'Araw ng Kagitingan';
            $holidays["{$year}-05-01"] = 'Labor Day';
            $holidays["{$year}-06-12"] = 'Independence Day';
            $holidays["{$year}-08-21"] = 'Ninoy Aquino Day';
            $holidays["{$year}-08-31"] = 'National Heroes Day';
            $holidays["{$year}-11-30"] = 'Bonifacio Day';
            $holidays["{$year}-12-25"] = 'Christmas Day';
            $holidays["{$year}-12-30"] = 'Rizal Day';
            $holidays["{$year}-12-31"] = "New Year's Eve";

            $easter = $this->easterDate($year);
            $holidays[$easter->copy()->subDays(3)->toDateString()] = 'Maundy Thursday';
            $holidays[$easter->copy()->subDays(2)->toDateString()] = 'Good Friday';
        }

        return $holidays;
    }

    private function easterDate(int $year): Carbon
    {
        $a = $year % 19;
        $b = intdiv($year, 100);
        $c = $year % 100;
        $d = intdiv($b, 4);
        $e = $b % 4;
        $f = intdiv($b + 8, 25);
        $g = intdiv($b - $f + 1, 3);
        $h = (19 * $a + $b - $d - $g + 15) % 30;
        $i = intdiv($c, 4);
        $k = $c % 4;
        $l = (32 + 2 * $e + 2 * $i - $h - $k) % 7;
        $m = intdiv($a + 11 * $h + 22 * $l, 451);
        $month = intdiv($h + $l - 7 * $m + 114, 31);
        $day = (($h + $l - 7 * $m + 114) % 31) + 1;

        return Carbon::createFromDate($year, $month, $day)->startOfDay();
    }

    /**
     * @return array{current: float|int, previous: float|int, delta: float|int, percent: float|null}
     */
    private function delta($current, $previous): array
    {
        $delta = $current - $previous;
        $percent = $previous != 0 ? round(($delta / $previous) * 100, 1) : null;

        return [
            'current' => $current,
            'previous' => $previous,
            'delta' => $delta,
            'percent' => $percent,
        ];
    }
}
