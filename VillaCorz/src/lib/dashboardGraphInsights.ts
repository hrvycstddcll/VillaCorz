import type { DashboardChartPoint } from '../assets/components/admin/DashboardLineChart'
import { money } from './format'
import type {
    DashboardGraphInsightRequest,
    DashboardSummary,
} from '../services/types'

export type DashboardGraphInsightDescriptor = {
    request: DashboardGraphInsightRequest
    fallback: string
}

export type DashboardGraphInsightPresentation = {
    insight: string
    status: 'data' | 'loading' | 'ready' | 'unavailable'
}

type InsightRequestState = {
    key: string
    status: 'loading' | 'ready' | 'unavailable'
    insight: string
} | null

type ForecastData = DashboardSummary['demand_forecast']
type AccuracyData = NonNullable<ForecastData['accuracy']>

const insightNumber = new Intl.NumberFormat('en-PH', {
    maximumFractionDigits: 1,
})
const insightDate = new Intl.DateTimeFormat('en-PH', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
})

const formatNumber = (value: number) => insightNumber.format(value)
const formatDate = (value: string) => {
    const parsed = new Date(`${value}T00:00:00Z`)
    return Number.isNaN(parsed.getTime()) ? value : insightDate.format(parsed)
}
const pointLabel = (point: DashboardChartPoint) =>
    point.fullLabel ?? point.label
const insightPeriod = (period: string, grain: 'day' | 'month') =>
    grain === 'month' ? `${period.slice(0, 7)}-01` : period.slice(0, 10)
const describeForecastError = (estimate: number, actual: number) =>
    estimate === actual
        ? 'matched actual demand'
        : `${estimate > actual ? 'overestimated' : 'underestimated'} by ${formatNumber(Math.abs(estimate - actual))} paid stay-days`

const revenueValues = (point: DashboardChartPoint) => ({
    revenue: point.values.revenue ?? 0,
    bookings: point.values.bookings ?? 0,
    visits: point.values.visits ?? 0,
})

export const createRevenueGraphInsights = (
    points: DashboardChartPoint[],
    grain: 'day' | 'month',
) => {
    const descriptors = points.map((point, index): DashboardGraphInsightDescriptor => {
        const values = revenueValues(point)
        const previousPoint = points[index - 1]
        const previousValues = previousPoint
            ? revenueValues(previousPoint)
            : null
        let comparison = ''

        if (previousValues) {
            if (previousValues.revenue === 0) {
                comparison =
                    values.revenue === 0
                        ? ' Revenue was unchanged from the previous period.'
                        : ' Revenue increased from zero in the previous period.'
            } else {
                const change =
                    ((values.revenue - previousValues.revenue) /
                        previousValues.revenue) *
                    100
                comparison = ` Revenue was ${change >= 0 ? 'up' : 'down'} ${Math.abs(change).toFixed(1)}% from ${pointLabel(previousPoint)}.`
            }
        }

        return {
            request: {
                chart: 'revenue',
                period: insightPeriod(point.periodKey ?? point.label, grain),
                grain,
                values,
                ...(previousPoint
                    ? {
                          previous: {
                              period: insightPeriod(
                                  previousPoint.periodKey ?? previousPoint.label,
                                  grain,
                              ),
                              values: previousValues!,
                          },
                      }
                    : {}),
            },
            fallback: `${pointLabel(point)}: ${money(values.revenue)} revenue from ${formatNumber(values.bookings)} paid bookings and ${formatNumber(values.visits)} visits.${comparison}`,
        }
    })

    const total = points.reduce(
        (sum, point) => {
            const values = revenueValues(point)
            return {
                revenue: sum.revenue + values.revenue,
                bookings: sum.bookings + values.bookings,
                visits: sum.visits + values.visits,
            }
        },
        { revenue: 0, bookings: 0, visits: 0 },
    )
    const peak = points.reduce<DashboardChartPoint | null>(
        (highest, point) =>
            highest === null ||
            (point.values.revenue ?? 0) > (highest.values.revenue ?? 0)
                ? point
                : highest,
        null,
    )
    const overview =
        points.length === 0
            ? 'There is not enough revenue data to summarize this chart.'
            : `Across ${points.length} ${grain === 'month' ? 'months' : 'days'}, revenue totaled ${money(total.revenue)} from ${formatNumber(total.bookings)} paid bookings and ${formatNumber(total.visits)} visits. The highest period was ${pointLabel(peak!)} at ${money(peak!.values.revenue ?? 0)}.`

    return { descriptors, overview }
}

export const createBacktestGraphInsights = (
    accuracy: AccuracyData | null | undefined,
) => {
    const points = accuracy?.points ?? []
    const descriptors = points.map(
        (point): DashboardGraphInsightDescriptor => ({
            request: {
                chart: 'backtest',
                period: point.date,
                grain: 'day',
                values: {
                    actual: point.actual_room_nights,
                    sarimax: point.predicted_room_nights,
                    baseline: point.baseline_room_nights,
                },
            },
            fallback: `${formatDate(point.date)}: actual demand was ${formatNumber(point.actual_room_nights)} paid stay-days. SARIMAX ${describeForecastError(point.predicted_room_nights, point.actual_room_nights)}; the weekday baseline ${describeForecastError(point.baseline_room_nights, point.actual_room_nights)}.`,
        }),
    )

    const overview = accuracy
        ? `Across ${accuracy.folds} rolling windows, ${accuracy.mae <= accuracy.baseline_mae ? 'SARIMAX' : 'the weekday baseline'} had the lower average absolute error: ${formatNumber(accuracy.mae)} versus ${formatNumber(accuracy.baseline_mae)} paid stay-days per day. The chart compares actual demand with both estimates in the latest ${accuracy.window_days} days.`
        : 'There is not enough stay history to summarize backtest accuracy.'

    return { descriptors, overview }
}

export const createOccupancyGraphInsights = (
    forecast: ForecastData | null | undefined,
    monthly: boolean,
    horizon: number,
) => {
    const dailyPoints = (forecast?.forecast ?? []).slice(0, horizon)
    const monthlyPoints = forecast?.monthly_forecast ?? []
    const descriptors: DashboardGraphInsightDescriptor[] = monthly
        ? monthlyPoints.map((point) => ({
              request: {
                  chart: 'occupancy',
                  period: insightPeriod(point.date, 'month'),
                  grain: 'month',
                  values: {
                      occupancy: point.expected_occupancy,
                      paid_stay_days: point.expected_room_nights,
                  },
              },
              fallback: `${point.label}: average occupancy is ${formatNumber(point.expected_occupancy)}% across ${point.days} days, with ${formatNumber(point.expected_room_nights)} paid stay-days projected.`,
          }))
        : dailyPoints.map((point) => {
              const conditions = [
                  ...(point.holiday ? [`holiday: ${point.holiday}`] : []),
                  ...(point.is_long_weekend ? ['long weekend'] : []),
                  ...(point.is_weekend ? ['weekend'] : []),
                  `${point.season} season`,
              ]

              return {
                  request: {
                      chart: 'occupancy',
                      period: insightPeriod(point.date, 'day'),
                      grain: 'day',
                      values: {
                          occupancy: point.expected_occupancy,
                          paid_stay_days: point.expected_room_nights,
                      },
                      context: {
                          holiday: point.holiday,
                          long_weekend: point.is_long_weekend,
                          season: point.season,
                      },
                  },
                  fallback: `${formatDate(point.date)}: expected occupancy is ${formatNumber(point.expected_occupancy)}%, with ${formatNumber(point.expected_room_nights)} paid stay-days projected. Context: ${conditions.join(', ')}.`,
              }
          })
    const summaryPoints: Array<{
        label: string
        days?: number
        expected_room_nights: number
        expected_occupancy: number
    }> = monthly ? monthlyPoints : dailyPoints
    const summary = summaryPoints.reduce(
        (total, point) => {
            const days = point.days ?? 1
            const isPeak =
                total.peakLabel === '' ||
                point.expected_occupancy > total.peakOccupancy

            return {
                days: total.days + days,
                weightedOccupancy:
                    total.weightedOccupancy +
                    point.expected_occupancy * days,
                paidStayDays: total.paidStayDays + point.expected_room_nights,
                peakOccupancy: isPeak
                    ? point.expected_occupancy
                    : total.peakOccupancy,
                peakLabel: isPeak ? point.label : total.peakLabel,
            }
        },
        {
            days: 0,
            weightedOccupancy: 0,
            paidStayDays: 0,
            peakOccupancy: 0,
            peakLabel: '',
        },
    )
    const averageOccupancy =
        summary.days === 0 ? 0 : summary.weightedOccupancy / summary.days
    const overview =
        summaryPoints.length === 0
            ? 'There is not enough forecast data to summarize occupancy.'
            : `Across ${summary.days} forecast days, average occupancy is ${formatNumber(averageOccupancy)}% with ${formatNumber(summary.paidStayDays)} paid stay-days projected. The highest occupancy is ${formatNumber(summary.peakOccupancy)}% in ${summary.peakLabel}.`

    return { descriptors, overview }
}

export const resolveDashboardGraphInsight = (
    descriptor: DashboardGraphInsightDescriptor | undefined,
    selectedIndex: number | null,
    overview: string,
    state: InsightRequestState,
): DashboardGraphInsightPresentation => {
    if (selectedIndex === null || !descriptor) {
        return { insight: overview, status: 'data' }
    }

    const key = JSON.stringify(descriptor.request)
    if (state?.key === key) {
        return { insight: state.insight, status: state.status }
    }

    return { insight: descriptor.fallback, status: 'data' }
}
