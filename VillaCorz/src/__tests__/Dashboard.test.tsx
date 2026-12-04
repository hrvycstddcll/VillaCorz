import {
    fireEvent,
    render as renderComponent,
    screen,
    waitFor,
    within,
    type RenderOptions,
} from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import Dashboard from '../assets/components/pages/Dashboard'
import { ThemeProvider } from '../services/ThemeProvider'
import {
    getDashboard,
    getDashboardForecast,
    getDashboardGraphInsight,
} from '../services/dashboardService'
import { adjustServicePrice } from '../services/serviceService'
import type { DashboardSummary } from '../services/types'

vi.mock('../services/dashboardService', () => ({
    getDashboard: vi.fn(),
    getDashboardForecast: vi.fn(),
    getDashboardGraphInsight: vi.fn(),
}))
vi.mock('../services/serviceService', () => ({
    adjustServicePrice: vi.fn(),
}))

const render = (ui: ReactNode, options?: RenderOptions) =>
    renderComponent(ui, {
        ...options,
        wrapper: ({ children }) => (
            <ThemeProvider>{children}</ThemeProvider>
        ),
    })

const press = (element: HTMLElement) => {
    fireEvent.pointerDown(element, {
        button: 0,
        pointerId: 1,
        clientX: 10,
        timeStamp: 10,
    })
    fireEvent.pointerUp(element, {
        button: 0,
        pointerId: 1,
        clientX: 10,
        timeStamp: 20,
    })
}

const summary: DashboardSummary = {
    range: 'month',
    start: '2026-11-01',
    end: '2026-11-30',
    metrics: {
        revenue: 12500,
        paid_count: 5,
        check_ins: 3,
        new_bookings: 6,
        new_users: 4,
        website_visits: 120,
        cancelled_bookings: 1,
        expired_payments: 1,
        pending_payments: 1,
        conversion_rate: 83.3,
        churn_rate: 16.7,
        dropoff_rate: 95.8,
    },
    comparison: {
        revenue: { current: 12500, previous: 10000, delta: 2500, percent: 25 },
        check_ins: { current: 3, previous: 2, delta: 1, percent: 50 },
        new_bookings: { current: 6, previous: 5, delta: 1, percent: 20 },
        new_users: { current: 4, previous: 3, delta: 1, percent: 33.3 },
        website_visits: { current: 120, previous: 100, delta: 20, percent: 20 },
        conversion_rate: { current: 83.3, previous: 70, delta: 13.3, percent: 19 },
        churn_rate: { current: 16.7, previous: 20, delta: -3.3, percent: -16.5 },
        dropoff_rate: { current: 95.8, previous: 96, delta: -0.2, percent: -0.2 },
    },
    series: [
        { date: '2026-11-16', bookings: 2, revenue: 5000, visits: 20 },
        { date: '2026-11-17', bookings: 1, revenue: 7500, visits: 25 },
    ],
    top_services: [],
    recent_bookings: Array.from({ length: 6 }, (_, index) => ({
        reference: `VC-REC-${index + 1}`,
        guest: `Guest ${index + 1}`,
        email: `guest${index + 1}@example.com`,
        stay: ['Seaview Room'],
        status: 'confirmed',
        lifecycle: 'booked',
        total: 2500,
        currency: 'PHP',
        payment_status: 'paid',
        created_at: null,
        check_in: null,
        check_out: null,
    })),
    action_center: {
        pending_cancellations: 0,
        unpublished_reviews: 0,
        expired_payments: 0,
        contact_messages: 0,
    },
    revenue_by_weekday: [0, 0, 0, 0, 0, 0, 0],
    offer_metrics: [],
    availability: {},
    operational: {
        occupancy: 35,
        adr: 2500,
        revpar: 875,
        booked_forward_revenue: 5000,
    },
    funnel: {
        visits: 120,
        bookings: 6,
        paid: 5,
        dropoff_total: 115,
        steps: [
            {
                key: 'visits',
                label: 'Site visits',
                count: 120,
                dropoff: null,
                dropoff_rate: null,
            },
            {
                key: 'bookings',
                label: 'Bookings started',
                count: 6,
                dropoff: 114,
                dropoff_rate: 95,
            },
            {
                key: 'paid',
                label: 'Payments completed',
                count: 5,
                dropoff: 1,
                dropoff_rate: 16.7,
            },
        ],
    },
    dropoff_reasons: [],
    demand_forecast: {
        model: 'sarimax',
        forecast_preset: '30',
        forecast_window: { start: '2026-11-18', end: '2026-12-17' },
        forecast: Array.from({ length: 30 }, (_, index) => ({
            date: new Date(Date.UTC(2026, 10, 18 + index))
                .toISOString()
                .slice(0, 10),
            label: `Day ${index + 1}`,
            expected_room_nights: 1.2,
            expected_occupancy: index === 0 ? 72 : 40,
            factor: 1,
            is_weekend: false,
            is_long_weekend: false,
            season: 'dry',
            holiday: null,
        })),
        monthly_forecast: [
            {
                date: '2026-11-01',
                label: 'Nov 2026',
                days: 13,
                expected_room_nights: 15.6,
                expected_occupancy: 42.5,
            },
            {
                date: '2026-12-01',
                label: 'Dec 2026',
                days: 17,
                expected_room_nights: 20.4,
                expected_occupancy: 40,
            },
        ],
        holiday_days: 0,
        long_weekend_days: 0,
        average_forecast_occupancy: 72,
        expected_room_nights: 36,
        peak_day: {
            date: '2026-11-18',
            label: 'Day 1',
            expected_occupancy: 72,
        },
        accuracy: {
            window_days: 7,
            model: 'sarimax',
            folds: 6,
            mae: 0.4,
            mape: 12.5,
            wape: 9.8,
            baseline_model: 'weekday_seasonal_naive',
            baseline_mae: 0.6,
            baseline_wape: 11.2,
            points: [
                {
                    date: '2026-11-17',
                    label: 'Nov 17',
                    actual_room_nights: 2,
                    predicted_room_nights: 1.6,
                    baseline_room_nights: 1.4,
                },
            ],
        },
        factors: [
            {
                key: 'history',
                label: 'Stay history since 2025',
                impact: 'SARIMAX learns from paid-day demand per day',
            },
        ],
    },
    room_recommendations: [
        {
            service_id: 1,
            name: 'Seaview Room',
            current_price: 2500,
            suggested_price: 3000,
            change_percent: 20,
            direction: 'increase',
            confidence: 'high',
            current_occupancy: 70,
            forward_occupancy: 60,
            demand_score: 82,
            reasons: ['Strong forward demand in the 30-day forecast window'],
        },
    ],
}

const getDashboardResponse = {
    data: {
        success: true,
        data: summary,
    },
}

const getDashboardForecastResponse = {
    data: {
        success: true,
        data: {
            demand_forecast: summary.demand_forecast,
            room_recommendations: summary.room_recommendations,
        },
    },
}

const modelOnlyForecastResponse = {
    data: {
        success: true,
        data: {
            ...getDashboardForecastResponse.data.data,
            demand_forecast: {
                ...summary.demand_forecast,
                accuracy: null,
            },
        },
    },
}

describe('Dashboard', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        vi.mocked(getDashboard).mockResolvedValue(
            getDashboardResponse as Awaited<ReturnType<typeof getDashboard>>,
        )
        vi.mocked(getDashboardForecast).mockResolvedValue(
            getDashboardForecastResponse as Awaited<
                ReturnType<typeof getDashboardForecast>
            >,
        )
        vi.mocked(getDashboardGraphInsight).mockResolvedValue({
            data: {
                success: true,
                data: { insight: 'Selected point insight.' },
            },
        } as Awaited<ReturnType<typeof getDashboardGraphInsight>>)
    })

    it('renders dashboard metrics while the detailed forecast is pending', async () => {
        vi.mocked(getDashboardForecast).mockReturnValue(
            new Promise<Awaited<ReturnType<typeof getDashboardForecast>>>(
                () => {},
            ),
        )

        render(
            <MemoryRouter>
                <Dashboard />
            </MemoryRouter>,
        )

        expect(
            await screen.findByRole('group', {
                name: 'Daily revenue for this month',
            }),
        ).toBeInTheDocument()
        expect(getDashboard).toHaveBeenCalledWith(
            'month',
            expect.objectContaining({ includeForecast: false }),
        )
    })

    it('shows forecast summaries while rolling accuracy is still running', async () => {
        vi.mocked(getDashboardForecast)
            .mockResolvedValueOnce(
                modelOnlyForecastResponse as Awaited<
                    ReturnType<typeof getDashboardForecast>
                >,
            )
            .mockReturnValueOnce(
                new Promise<Awaited<ReturnType<typeof getDashboardForecast>>>(
                    () => {},
                ),
            )

        render(
            <MemoryRouter>
                <Dashboard />
            </MemoryRouter>,
        )

        expect(await screen.findByText('Average occupancy')).toBeInTheDocument()
        expect(
            await screen.findByText(
                'Forecast is ready. Rolling accuracy validation is still running.',
            ),
        ).toBeInTheDocument()
        expect(getDashboardForecast).toHaveBeenCalledTimes(2)
    })

    it('keeps the refresh button and header layout stable while reloading', async () => {
        const response =
            getDashboardResponse as Awaited<ReturnType<typeof getDashboard>>
        let resolveRefresh!: (
            value: Awaited<ReturnType<typeof getDashboard>>,
        ) => void
        const pendingRefresh = new Promise<
            Awaited<ReturnType<typeof getDashboard>>
        >((resolve) => {
            resolveRefresh = resolve
        })

        vi.mocked(getDashboard)
            .mockResolvedValueOnce(response)
            .mockReturnValueOnce(pendingRefresh)

        const { container } = render(
            <MemoryRouter>
                <Dashboard />
            </MemoryRouter>,
        )

        const refreshButton = await screen.findByRole('button', {
            name: 'Refresh dashboard',
        })
        await screen.findByRole('heading', { name: 'Demand outlook' })
        await waitFor(() => {
            expect(container.querySelector('time')).toBeInTheDocument()
        })

        fireEvent.click(refreshButton)

        expect(refreshButton).toBeDisabled()
        expect(container.querySelector('time')).toBeInTheDocument()
        expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
        expect(refreshButton).toHaveClass('w-11', 'sm:w-32')

        resolveRefresh(response)
        await waitFor(() => expect(refreshButton).not.toBeDisabled())
    })

    it('keeps the KPI strip to four primary metrics', async () => {
        render(
            <MemoryRouter>
                <Dashboard />
            </MemoryRouter>,
        )

        await screen.findByRole('heading', { name: 'Demand outlook' })
        const metrics = screen.getAllByRole('group', { name: 'Key metrics' })[0]
        expect(within(metrics).getByText('New bookings')).toBeInTheDocument()
        expect(within(metrics).getByText('Occupancy')).toBeInTheDocument()
        expect(within(metrics).getByText('Churn')).toBeInTheDocument()
        expect(within(metrics).getByText('Conversion')).toBeInTheDocument()
        expect(within(metrics).queryByText('Check-ins')).not.toBeInTheDocument()
        expect(within(metrics).queryByText('New guests')).not.toBeInTheDocument()
        expect(within(metrics).queryByText('Drop-off')).not.toBeInTheDocument()
        expect(within(metrics).queryByText('Site visits')).not.toBeInTheDocument()
    })

    it('keeps the action center cards in responsive mobile grids', async () => {
        render(
            <MemoryRouter>
                <Dashboard />
            </MemoryRouter>,
        )

        await screen.findByRole('heading', { name: 'Demand outlook' })

        const grid = screen.getByTestId('action-center-grid')
        expect(grid).toHaveClass(
            'grid-cols-2',
            'min-[560px]:max-[639px]:grid-cols-4',
            'sm:grid-cols-2',
            'lg:grid-cols-4',
        )
        expect(within(grid).getAllByRole('link')).toHaveLength(4)
        expect(
            within(grid).getByRole('link', {
                name: /pending cancellations/i,
            }),
        ).toHaveAttribute('href', '/reports?report=cancellations&status=pending')
        expect(
            within(grid).getByRole('link', { name: /expired payments/i }),
        ).toHaveAttribute('href', '/reports?report=payments&status=expired')
    })

    it('wraps dashboard data cards in glowing bento grids', async () => {
        const { container } = render(
            <MemoryRouter>
                <Dashboard />
            </MemoryRouter>,
        )

        await screen.findByRole('group', {
            name: 'Daily revenue for this month',
        })

        const grids = container.querySelectorAll('.magic-bento--admin')
        expect(grids.length).toBeGreaterThan(1)
        expect(container.querySelector('.magic-bento__card')).toBeInTheDocument()
        expect(container.querySelector('.magic-bento__light')).toBeInTheDocument()
        expect(container.querySelector('.magic-bento__border')).toBeInTheDocument()
        expect(grids[0]).toHaveAttribute('data-motion')
        expect(container.querySelector('.admin-bento--revenue')).toBeInTheDocument()
        expect(container.querySelectorAll('.magic-bento__card').length).toBeGreaterThan(1)
    })

    it('shows the revenue amount in white on a blue hero with a wallet chip', async () => {
        const { container } = render(
            <MemoryRouter>
                <Dashboard />
            </MemoryRouter>,
        )

        await screen.findByRole('group', {
            name: 'Daily revenue for this month',
        })

        const panel = container.querySelector(
            '.admin-bento--revenue [class*="bg-[#0066FF]"]',
        ) as HTMLElement
        expect(panel).toBeInTheDocument()
        expect(panel).toHaveClass('bg-[#0066FF]', 'text-white')
        expect(panel).toHaveClass(
            'h-full',
            'min-h-[280px]',
            'flex',
            'flex-col',
            'justify-between',
            'rounded-2xl',
            'px-7',
            'py-7',
            'sm:px-8',
            'sm:py-8',
        )
        expect(within(panel).getByText('Revenue')).toBeInTheDocument()

        const amount = within(panel).getByRole('link', { name: /₱/ })
        expect(amount).toHaveClass('text-white')
        expect(panel.querySelector('[class*="bg-white/20"] svg')).toBeInTheDocument()

        const chartCard = container.querySelector(
            '.admin-bento--revenue .magic-bento__cell:last-child .magic-bento__content > div',
        )
        expect(chartCard).toHaveClass('h-full')
    })

    it('links the Churn KPI to cancelled bookings for the dashboard period', async () => {
        render(
            <MemoryRouter>
                <Dashboard />
            </MemoryRouter>,
        )

        await screen.findByRole('heading', { name: 'Demand outlook' })
        const metrics = screen.getAllByRole('group', { name: 'Key metrics' })[0]
        const churnLink = await within(metrics).findByRole('link', { name: /Churn/ })

        expect(churnLink).toHaveAttribute(
            'href',
            '/reports?report=bookings&from=2026-11-01&to=2026-11-30&status=cancelled',
        )
    })

    it('shows only five recent reservations until Show more is selected', async () => {
        render(
            <MemoryRouter>
                <Dashboard />
            </MemoryRouter>,
        )

        const table = await screen.findByRole('table', {
            name: 'Recent bookings',
        })
        expect(within(table).getAllByRole('row')).toHaveLength(6)

        fireEvent.click(screen.getByRole('button', { name: 'Show more (1)' }))

        expect(within(table).getAllByRole('row')).toHaveLength(7)
        fireEvent.click(screen.getByRole('button', { name: 'Show fewer' }))

        expect(within(table).getAllByRole('row')).toHaveLength(6)
    })

    it('uses one chart for backtest accuracy and occupancy outlook views', async () => {
        render(
            <MemoryRouter>
                <Dashboard />
            </MemoryRouter>,
        )

        const accuracyChart = await screen.findByRole('group', {
            name: /Actual paid stay-days, SARIMAX forecast, and weekday seasonal baseline/,
        })
        expect(accuracyChart).toBeInTheDocument()
        const accuracyLines = accuracyChart.querySelectorAll(
            'g[clip-path] path',
        )
        expect(
            Array.from(accuracyLines, (line) =>
                line.getAttribute('stroke-width'),
            ),
        ).toEqual(['1.5', '1.5', '2.75'])
        expect(accuracyLines[2]).toHaveAttribute('stroke', '#334155')

        press(screen.getByRole('radio', { name: 'Outlook' }))

        const occupancyChart = await screen.findByRole('group', {
            name: /Daily forecast occupancy/,
        })
        expect(occupancyChart).toBeInTheDocument()
        expect(
            screen.queryByRole('group', {
                name: /Actual paid stay-days, SARIMAX forecast, and weekday seasonal baseline/,
            }),
        ).not.toBeInTheDocument()
        expect(
            screen.getByRole('heading', { name: 'Occupancy forecast' }),
        ).toBeInTheDocument()

        const chartPoint = within(occupancyChart).getByRole('button', {
            name: /November 18, 2026/,
        })
        fireEvent.mouseEnter(chartPoint)

        const tooltip = await screen.findByRole('tooltip')
        expect(tooltip).toHaveTextContent('November 18, 2026')
        expect(tooltip).toHaveTextContent('1.2 paid stay-days')
    })

    it('groups backtest metrics into responsive, readable comparisons', async () => {
        render(
            <MemoryRouter>
                <Dashboard />
            </MemoryRouter>,
        )

        const mae = await screen.findByRole('region', {
            name: 'Mean absolute error comparison',
        })
        const wape = screen.getByRole('region', {
            name: 'Percentage error comparison',
        })
        const rollingWindows = screen.getByRole('region', {
            name: 'Rolling validation windows',
        })

        expect(within(mae).getByText('0.4')).toBeInTheDocument()
        expect(within(mae).getByText('0.6')).toBeInTheDocument()
        expect(within(wape).getByText('9.8%')).toBeInTheDocument()
        expect(within(wape).getByText('11.2%')).toBeInTheDocument()
        expect(within(wape).getByText('SARIMAX MAPE 12.5%')).toBeInTheDocument()
        expect(within(rollingWindows).getByText('6')).toBeInTheDocument()
        expect(mae.parentElement).toHaveClass(
            'grid-cols-1',
            'sm:grid-cols-2',
            'lg:grid-cols-3',
        )
    })

    it('labels the selected weekday seasonal baseline model', async () => {
        vi.mocked(getDashboard).mockResolvedValue({
            ...getDashboardResponse,
            data: {
                ...getDashboardResponse.data,
                data: {
                    ...summary,
                    demand_forecast: {
                        ...summary.demand_forecast,
                        model: 'weekday_seasonal_naive',
                    },
                },
            },
        } as Awaited<ReturnType<typeof getDashboard>>)
        vi.mocked(getDashboardForecast).mockResolvedValue({
            ...getDashboardForecastResponse,
            data: {
                ...getDashboardForecastResponse.data,
                data: {
                    ...getDashboardForecastResponse.data.data,
                    demand_forecast: {
                        ...summary.demand_forecast,
                        model: 'weekday_seasonal_naive',
                    },
                },
            },
        } as Awaited<ReturnType<typeof getDashboardForecast>>)

        render(
            <MemoryRouter>
                <Dashboard />
            </MemoryRouter>,
        )

        expect(
            await screen.findByText('Forecast model: Weekday seasonal naive'),
        ).toBeInTheDocument()
    })

    it('offers 60- and 90-day rolling backtests', async () => {
        render(
            <MemoryRouter>
                <Dashboard />
            </MemoryRouter>,
        )

        const backtest = screen.getByRole('combobox', {
            name: 'Backtest window',
        })
        fireEvent.pointerDown(backtest, { button: 0 })
        for (let step = 0; step < 3; step += 1) {
            fireEvent.keyDown(backtest, { key: 'ArrowDown' })
        }
        fireEvent.keyDown(backtest, { key: 'Enter' })

        await waitFor(() =>
            expect(getDashboard).toHaveBeenLastCalledWith(
                'month',
                expect.objectContaining({ backtestRange: 90 }),
            ),
        )
    })

    it('keeps the 90-day outlook in daily view', async () => {
        render(
            <MemoryRouter>
                <Dashboard />
            </MemoryRouter>,
        )

        press(screen.getByRole('radio', { name: 'Outlook' }))
        const horizon = screen.getByRole('combobox', { name: 'Forecast window' })
        fireEvent.pointerDown(horizon, { button: 0 })
        for (let step = 0; step < 2; step += 1) {
            fireEvent.keyDown(horizon, { key: 'ArrowDown' })
        }
        fireEvent.keyDown(horizon, { key: 'Enter' })

        await waitFor(() =>
            expect(getDashboard).toHaveBeenLastCalledWith(
                'month',
                expect.objectContaining({ forecastPreset: '90' }),
            ),
        )

        expect(
            screen.getByRole('combobox', { name: 'Forecast chart rollup' }),
        ).toBeInTheDocument()
        expect(
            screen.getByRole('group', {
                name: /Daily forecast occupancy over the next 90 days/,
            }),
        ).toBeInTheDocument()
    })

    it('places compact forecast metrics beneath the full-width chart', async () => {
        render(
            <MemoryRouter>
                <Dashboard />
            </MemoryRouter>,
        )

        await screen.findByRole('heading', { name: 'Demand outlook' })

        const layout = screen.getByTestId('forecast-chart-summary-layout')
        const metricGrid = screen.getByText('Average occupancy').closest('.grid')

        expect(layout).toHaveClass('grid-cols-1')
        expect(layout.children).toHaveLength(2)
        expect(metricGrid).toHaveClass('grid-cols-2', 'xl:grid-cols-4')
    })

    it('forces monthly planning projections beyond 90 days', async () => {
        render(
            <MemoryRouter>
                <Dashboard />
            </MemoryRouter>,
        )

        press(screen.getByRole('radio', { name: 'Outlook' }))
        const horizon = screen.getByRole('combobox', { name: 'Forecast window' })
        fireEvent.pointerDown(horizon, { button: 0 })
        for (let step = 0; step < 4; step += 1) {
            fireEvent.keyDown(horizon, { key: 'ArrowDown' })
        }
        fireEvent.keyDown(horizon, { key: 'Enter' })

        await waitFor(() =>
            expect(getDashboard).toHaveBeenLastCalledWith(
                'month',
                expect.objectContaining({ forecastPreset: '365' }),
            ),
        )

        expect(screen.getByText('Monthly planning projection')).toBeInTheDocument()
        expect(
            screen.queryByRole('combobox', { name: 'Forecast chart rollup' }),
        ).not.toBeInTheDocument()
        expect(await screen.findByText('2 months')).toBeInTheDocument()
        expect(
            screen.getByRole('group', {
                name: /Monthly average forecast occupancy over the next 365 days/,
            }),
        ).toBeInTheDocument()
    })

    it('draws analysis charts as solid lines without gradients', async () => {
        render(
            <MemoryRouter>
                <Dashboard />
            </MemoryRouter>,
        )

        const accuracyChart = await screen.findByRole('group', {
            name: /Actual paid stay-days, SARIMAX forecast, and weekday seasonal baseline/,
        })
        expect(accuracyChart.querySelectorAll('linearGradient')).toHaveLength(0)
        expect(
            accuracyChart.querySelector('path[fill^="url(#chart-area-"]'),
        ).toBeNull()
        expect(accuracyChart.querySelectorAll('path[fill="none"]')).toHaveLength(3)

        press(screen.getByRole('radio', { name: 'Outlook' }))

        const occupancyChart = await screen.findByRole('group', {
            name: /Daily forecast occupancy/,
        })
        expect(occupancyChart.querySelectorAll('linearGradient')).toHaveLength(0)
        expect(
            occupancyChart.querySelector('path[fill^="url(#chart-area-"]'),
        ).toBeNull()
    })

    it('reveals a selected revenue day with its existing booking and visit data', async () => {
        render(
            <MemoryRouter>
                <Dashboard />
            </MemoryRouter>,
        )

        const revenueChart = await screen.findByRole('group', {
            name: 'Daily revenue for this month',
        })
        expect(
            screen.getByText(/Select a day for a point-specific Ollama explanation/),
        ).toBeInTheDocument()

        fireEvent.click(
            within(revenueChart).getByRole('button', {
                name: /November 16, 2026, Revenue:/,
            }),
        )

        const panel = screen
            .getByText('Selected day')
            .closest('[aria-live="polite"]') as HTMLElement
        expect(within(panel).getByText('November 16, 2026')).toBeInTheDocument()
        expect(within(panel).getByText('Bookings')).toBeInTheDocument()
        expect(within(panel).getByText('Visits')).toBeInTheDocument()
        expect(within(panel).getByText('2')).toBeInTheDocument()
        expect(within(panel).getByText('20')).toBeInTheDocument()

        fireEvent.click(screen.getByRole('button', { name: 'Close day details' }))
        expect(screen.queryByText('Selected day')).not.toBeInTheDocument()
    }, 30000)

    it('keeps the overall revenue insight until a point is selected', async () => {
        render(
            <MemoryRouter>
                <Dashboard />
            </MemoryRouter>,
        )

        const revenueChart = await screen.findByRole('group', {
            name: 'Daily revenue for this month',
        })
        const point = within(revenueChart).getByRole('button', {
            name: /November 17, 2026, Revenue:/,
        })
        const insight = screen.getAllByLabelText('Performance report')[0]

        fireEvent.click(within(insight).getByRole('button', { name: /Performance report/ }))
        fireEvent.focus(point)

        expect(insight).toHaveTextContent('Across 2 days')
        expect(getDashboardGraphInsight).not.toHaveBeenCalled()

        fireEvent.click(point)

        await within(insight).findByText('Selected point insight.')
        expect(getDashboardGraphInsight).toHaveBeenCalledWith(
            expect.objectContaining({
                chart: 'revenue',
                period: '2026-11-17',
                grain: 'day',
                values: { revenue: 7500, bookings: 1, visits: 25 },
            }),
            expect.any(AbortSignal),
        )

        fireEvent.click(point)
        await waitFor(() => {
            expect(insight).toHaveTextContent('Across 2 days')
        })
        expect(getDashboardGraphInsight).toHaveBeenCalledTimes(1)
    })

    it('keeps the data summary visible when Ollama cannot generate an insight', async () => {
        vi.mocked(getDashboardGraphInsight).mockRejectedValueOnce(
            new Error('Local Ollama is unavailable.'),
        )

        render(
            <MemoryRouter>
                <Dashboard />
            </MemoryRouter>,
        )

        const revenueChart = await screen.findByRole('group', {
            name: 'Daily revenue for this month',
        })
        fireEvent.click(
            within(revenueChart).getByRole('button', {
                name: /November 17, 2026, Revenue:/,
            }),
        )

        const insight = screen.getAllByLabelText('Performance report')[0]
        fireEvent.click(within(insight).getByRole('button', { name: /Performance report/ }))
        await within(insight).findByText('Data summary · AI unavailable')
        expect(insight).toHaveTextContent('₱7,500 in revenue')
        expect(insight).toHaveTextContent('25 visits')
    })

    it('rolls year revenue into monthly points and opens the selected month in reports', async () => {
        const yearSummary: DashboardSummary = {
            ...summary,
            range: 'year',
            start: '2026-01-01',
            end: '2026-12-31',
            series: [
                { date: '2026-01-05', bookings: 1, revenue: 1000, visits: 10 },
                { date: '2026-01-06', bookings: 2, revenue: 2000, visits: 20 },
                { date: '2026-02-10', bookings: 3, revenue: 3000, visits: 30 },
            ],
        }
        vi.mocked(getDashboard).mockResolvedValueOnce({
            data: {
                success: true,
                data: yearSummary,
            },
        } as Awaited<ReturnType<typeof getDashboard>>)

        render(
            <MemoryRouter initialEntries={['/dashboard?range=year']}>
                <Dashboard />
            </MemoryRouter>,
        )

        const revenueChart = await screen.findByRole('group', {
            name: 'Monthly revenue for this year',
        })
        expect(
            screen.getByText(/Select a month for a point-specific Ollama explanation/),
        ).toBeInTheDocument()
        expect(revenueChart.querySelectorAll('linearGradient')).toHaveLength(0)
        expect(revenueChart.querySelectorAll('path')).toHaveLength(1)
        expect(revenueChart.querySelector('path')).toHaveAttribute('fill', 'none')

        const points = within(revenueChart).getAllByRole('button')
        expect(points).toHaveLength(2)
        expect(points[0].getAttribute('aria-label')).toContain(
            'January 2026, Revenue: ₱3,000',
        )

        fireEvent.click(points[0])

        const panel = screen
            .getByText('Selected month')
            .closest('[aria-live="polite"]') as HTMLElement
        expect(within(panel).getByText('January 2026')).toBeInTheDocument()
        expect(within(panel).getByText('₱3,000')).toBeInTheDocument()
        expect(within(panel).getByText('3')).toBeInTheDocument()
        expect(within(panel).getByText('30')).toBeInTheDocument()
        expect(
            within(panel).getByRole('link', { name: 'Open in Reports' }),
        ).toHaveAttribute(
            'href',
            '/reports?report=revenue&from=2026-01-01&to=2026-01-31',
        )
    }, 30000)

    it('switches the dashboard period with the rubber segment', async () => {
        render(
            <MemoryRouter initialEntries={['/dashboard?range=month']}>
                <Dashboard />
            </MemoryRouter>,
        )

        const control = await screen.findByRole('radiogroup', {
            name: 'Dashboard date range',
        })
        const week = within(control).getByRole('radio', { name: 'This week' })

        press(week)

        await waitFor(() => expect(week).toHaveAttribute('aria-checked', 'true'))
        expect(getDashboard).toHaveBeenLastCalledWith('week', expect.any(Object))
    }, 30000)

    it('summarises forecast occupancy and paid days', async () => {
        render(
            <MemoryRouter>
                <Dashboard />
            </MemoryRouter>,
        )

        await screen.findByRole('heading', { name: 'Demand outlook' })

        expect(screen.getByText('72.0%')).toBeInTheDocument()
        expect(screen.getByText('36')).toBeInTheDocument()
        expect(screen.getByText('Day 1')).toBeInTheDocument()
    })

    it('shows room recommendations and only changes a price after confirmation', async () => {
        vi.mocked(adjustServicePrice).mockResolvedValue({
            data: {
                success: true,
                message: 'Offer price updated.',
                data: {},
            },
        } as never)

        render(
            <MemoryRouter>
                <Dashboard />
            </MemoryRouter>,
        )

        await screen.findByRole('heading', { name: 'Price recommendations' })
        const recommendations = screen.getByRole('list', {
            name: 'Room recommendations',
        })
        expect(within(recommendations).getByText('Seaview Room')).toBeInTheDocument()
        expect(within(recommendations).getByText(/₱2,500/)).toBeInTheDocument()
        expect(within(recommendations).getByText(/₱3,000/)).toBeInTheDocument()
        expect(adjustServicePrice).not.toHaveBeenCalled()

        fireEvent.click(
            screen.getByRole('button', { name: 'Review adjustment' }),
        )
        expect(
            screen.getByRole('dialog', { name: 'Adjust Seaview Room base price?' }),
        ).toBeInTheDocument()
        expect(adjustServicePrice).not.toHaveBeenCalled()

        fireEvent.click(
            screen.getByRole('button', { name: 'Confirm price update' }),
        )
        await waitFor(() => {
            expect(adjustServicePrice).toHaveBeenCalledWith(1, 3000)
        })
        expect(await screen.findByText('Offer price updated.')).toBeInTheDocument()
    })
})
