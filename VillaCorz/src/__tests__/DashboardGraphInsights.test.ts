import { describe, expect, it } from 'vitest'
import {
    createBacktestGraphInsights,
    createOccupancyGraphInsights,
    createOccupancyYieldReport,
    createRevenueMixReport,
    createRevenueGraphInsights,
    resolveDashboardGraphInsight,
} from '../lib/dashboardGraphInsights'
import type { DashboardSummary } from '../services/types'

describe('dashboard graph insight data', () => {
    it('compares selected revenue periods and retains a data-only summary', () => {
        const { descriptors, overview } = createRevenueGraphInsights(
            [
                {
                    label: '11-16',
                    fullLabel: 'November 16, 2026',
                    periodKey: '2026-11-16',
                    values: { revenue: 1000, bookings: 2, visits: 20 },
                },
                {
                    label: '11-17',
                    fullLabel: 'November 17, 2026',
                    periodKey: '2026-11-17',
                    values: { revenue: 1500, bookings: 3, visits: 25 },
                },
            ],
            'day',
            { current: 1500, previous: 1000, delta: 500, percent: 50 },
        )

        expect(descriptors[1].request).toMatchObject({
            chart: 'revenue',
            period: '2026-11-17',
            previous: {
                period: '2026-11-16',
                values: { revenue: 1000, bookings: 2, visits: 20 },
            },
        })
        expect(descriptors[1].fallback).toContain('up 50.0%')
        expect(descriptors[1].fallback).toContain('Possible cause:')
        expect(overview).toContain('The highest period was November 17, 2026')
        expect(overview).toContain('Assessment: Positive')
    })

    it('explains backtest errors against actual paid stay-days', () => {
        const { descriptors, overview } = createBacktestGraphInsights({
            window_days: 7,
            model: 'sarimax',
            folds: 3,
            mae: 1.2,
            mape: null,
            baseline_model: 'weekday_seasonal_naive',
            baseline_mae: 1.8,
            baseline_wape: null,
            points: [
                {
                    date: '2026-11-17',
                    label: 'Nov 17',
                    actual_room_nights: 4,
                    predicted_room_nights: 6,
                    baseline_room_nights: 3,
                },
            ],
        })

        expect(descriptors[0].fallback).toContain('recorded 4 paid stay-days')
        expect(descriptors[0].fallback).toContain('overestimated by 2')
        expect(descriptors[0].fallback).toContain('underestimated by 1')
        expect(overview).toContain('Across 3 rolling windows')
        expect(overview).toContain('Positive for SARIMAX')
    })

    it('includes daily holiday factors and weights monthly occupancy by days', () => {
        const forecast = {
            model: 'sarimax',
            forecast: [
                {
                    date: '2026-12-25',
                    label: 'Dec 25',
                    expected_room_nights: 3,
                    expected_occupancy: 75,
                    factor: 1.2,
                    is_weekend: true,
                    is_long_weekend: true,
                    season: 'dry',
                    holiday: 'Christmas Day',
                },
            ],
            monthly_forecast: [
                {
                    date: '2026-12-01',
                    label: 'Dec 2026',
                    days: 31,
                    expected_room_nights: 45,
                    expected_occupancy: 50,
                },
                {
                    date: '2027-01-01',
                    label: 'Jan 2027',
                    days: 31,
                    expected_room_nights: 75,
                    expected_occupancy: 80,
                },
            ],
            holiday_days: 1,
            long_weekend_days: 1,
            average_forecast_occupancy: 60,
            expected_room_nights: 3,
            peak_day: null,
            accuracy: null,
            factors: [],
        } satisfies DashboardSummary['demand_forecast']
        const daily = createOccupancyGraphInsights(forecast, false, 1)
        const monthly = createOccupancyGraphInsights(forecast, true, 62)

        expect(daily.descriptors[0].request).toMatchObject({
            chart: 'occupancy',
            period: '2026-12-25',
            context: {
                holiday: 'Christmas Day',
                long_weekend: true,
                season: 'dry',
            },
        })
        expect(daily.descriptors[0].fallback).toContain('long weekend')
        expect(monthly.overview).toContain('average occupancy is 65%')
        expect(monthly.descriptors[0].request).toMatchObject({
            period: '2026-12-01',
            grain: 'month',
        })
    })

    it('turns service mix and occupancy metrics into cautious business reports', () => {
        const revenueMix = createRevenueMixReport([
            { service_id: 1, name: 'Room 1', bookings: 150, revenue: 357000 },
            { service_id: 3, name: 'Room 3', bookings: 128, revenue: 327000 },
            { service_id: 2, name: 'Room 2', bookings: 121, revenue: 330000 },
            { service_id: 5, name: 'Room 5', bookings: 118, revenue: 431500 },
            { service_id: 4, name: 'Room 4', bookings: 113, revenue: 419000 },
        ])
        const occupancyYield = createOccupancyYieldReport({
            occupancy: 28.6,
            adr: 3875,
            revpar: 1108,
            booked_forward_revenue: 6500,
        })

        expect(revenueMix[0].text).toContain('Room 5')
        expect(revenueMix[1].text).toContain('Positive for diversification')
        expect(revenueMix[2].text).toContain('despite fewer bookings')
        expect(revenueMix[2].text).toContain('do not confirm why')
        expect(occupancyYield[0].text).toContain('71.4% remained unsold')
        expect(occupancyYield[1].text).toContain('fill opportunity')
        expect(occupancyYield[2].text).toContain('cannot identify which one')
        expect(occupancyYield[3].text).toContain('discounting can lower ADR')
    })

    it('shows the overall summary until a point is explicitly selected', () => {
        const { descriptors } = createRevenueGraphInsights(
            [
                {
                    label: '11-17',
                    periodKey: '2026-11-17',
                    values: { revenue: 1500, bookings: 3, visits: 25 },
                },
            ],
            'day',
        )
        const descriptor = descriptors[0]
        const aiState = {
            key: JSON.stringify(descriptor.request),
            status: 'ready' as const,
            insight: 'Point-specific Ollama insight.',
        }

        expect(
            resolveDashboardGraphInsight(
                descriptor,
                null,
                'Overall graph summary.',
                aiState,
            ),
        ).toEqual({
            insight: 'Overall graph summary.',
            status: 'data',
        })
        expect(
            resolveDashboardGraphInsight(
                descriptor,
                0,
                'Overall graph summary.',
                null,
            ),
        ).toEqual({
            insight: descriptor.fallback,
            status: 'data',
        })
        expect(
            resolveDashboardGraphInsight(
                descriptor,
                0,
                'Overall graph summary.',
                aiState,
            ).insight,
        ).toBe('Point-specific Ollama insight.')
    })
})
