import type { DashboardChartPoint } from '../assets/components/admin/DashboardLineChart'
import { money } from './format'
import type {
    DashboardGraphInsightRequest,
    DashboardSummary,
} from '../services/types'

export type DashboardReportSection = {
    label: 'What happened' | 'Assessment' | 'Possible cause' | 'Impact'
    text: string
}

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
const accuracyNumber = new Intl.NumberFormat('en-PH', {
    maximumFractionDigits: 2,
})
const insightDate = new Intl.DateTimeFormat('en-PH', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
})

const formatNumber = (value: number) => insightNumber.format(value)
const formatAccuracy = (value: number) => accuracyNumber.format(value)
const formatPercent = (value: number) => `${formatNumber(value)}%`
const countText = (value: number, singular: string, plural: string) =>
    `${formatNumber(value)} ${value === 1 ? singular : plural}`
const formatDate = (value: string) => {
    const parsed = new Date(`${value}T00:00:00Z`)
    return Number.isNaN(parsed.getTime()) ? value : insightDate.format(parsed)
}
const pointLabel = (point: DashboardChartPoint) =>
    point.fullLabel ?? point.label
const formatReport = (sections: DashboardReportSection[]) =>
    sections.map(({ label, text }) => `${label}: ${text}`).join('\n')
const insightPeriod = (period: string, grain: 'day' | 'month') =>
    grain === 'month' ? `${period.slice(0, 7)}-01` : period.slice(0, 10)
const describeForecastError = (estimate: number, actual: number) => {
    const difference = Math.abs(estimate - actual)

    return difference < 0.005
        ? 'matched actual demand'
        : `${estimate > actual ? 'overestimated' : 'underestimated'} by ${formatAccuracy(difference)} paid stay-days`
}

const revenueValues = (point: DashboardChartPoint) => ({
    revenue: point.values.revenue ?? 0,
    bookings: point.values.bookings ?? 0,
    visits: point.values.visits ?? 0,
})

export const createRevenueMixReport = (
    services: DashboardSummary['top_services'],
): DashboardReportSection[] => {
    const displayedRevenue = services.reduce(
        (total, service) => total + service.revenue,
        0,
    )
    const revenueLeader = services.reduce<DashboardSummary['top_services'][number] | null>(
        (leader, service) =>
            leader === null || service.revenue > leader.revenue
                ? service
                : leader,
        null,
    )
    const bookingLeader = services.reduce<DashboardSummary['top_services'][number] | null>(
        (leader, service) =>
            leader === null || service.bookings > leader.bookings
                ? service
                : leader,
        null,
    )

    if (!revenueLeader || displayedRevenue <= 0) {
        return [
            {
                label: 'What happened',
                text: 'There is no service revenue to compare in this period.',
            },
            {
                label: 'Assessment',
                text: 'There is not enough service data to call the mix strong or weak.',
            },
            {
                label: 'Possible cause',
                text: 'No service-level revenue is available to identify a driver.',
            },
            {
                label: 'Impact',
                text: 'Review this report again after paid service bookings are recorded.',
            },
        ]
    }

    const leaderShare = revenueLeader.revenue / displayedRevenue
    const shareText = formatPercent(leaderShare * 100)
    const revenuePerBooking =
        revenueLeader.bookings > 0
            ? revenueLeader.revenue / revenueLeader.bookings
            : null
    const possibleCause =
        bookingLeader &&
        bookingLeader.service_id !== revenueLeader.service_id &&
        bookingLeader.bookings > revenueLeader.bookings &&
        revenuePerBooking !== null
            ? `${revenueLeader.name} leads revenue despite fewer bookings than ${bookingLeader.name}; its average revenue per booking is ${money(revenuePerBooking)} versus ${money(bookingLeader.revenue / bookingLeader.bookings)}. Rate or stay-length mix could explain the gap, but these totals do not confirm why.`
            : `${revenueLeader.name} leads both revenue and booking count, so booking volume may contribute. Prices and stay lengths are not shown here, so the cause is not confirmed.`

    return [
        {
            label: 'What happened',
            text: `${revenueLeader.name} led the displayed services with ${money(revenueLeader.revenue)} from ${countText(revenueLeader.bookings, 'booking', 'bookings')} (${shareText} of the displayed service revenue).`,
        },
        {
            label: 'Assessment',
            text:
                leaderShare >= 0.5
                    ? `Mixed: ${revenueLeader.name} contributes most of the displayed service revenue. That is a strong seller, but it also increases reliance on one offer.`
                    : `Positive for diversification: no single displayed service provides half of the service revenue. This does not measure profit.`,
        },
        { label: 'Possible cause', text: possibleCause },
        {
            label: 'Impact',
            text: 'Keep the leading service available, and compare occupancy, rates, and booking conversion before changing prices or promotions.',
        },
    ]
}

export const createOccupancyYieldReport = (
    operational: DashboardSummary['operational'],
): DashboardReportSection[] => {
    const occupancy = Math.min(100, Math.max(0, operational.occupancy))
    const remainingCapacity = 100 - occupancy

    return [
        {
            label: 'What happened',
            text: `${formatPercent(occupancy)} of available room-nights were booked; ${formatPercent(remainingCapacity)} remained unsold. ADR was ${money(operational.adr)} and RevPAR was ${money(operational.revpar)}.`,
        },
        {
            label: 'Assessment',
            text:
                occupancy < 50
                    ? 'Mixed: more room-night capacity remained open than sold. That is a fill opportunity, not automatically poor performance; compare it with the same season and your target.'
                    : 'Context-dependent: more than half of capacity sold, but a seasonal target is needed to judge whether that is good or bad.',
        },
        {
            label: 'Possible cause',
            text: 'Seasonality, room availability, pricing, and booking conversion are factors to check; these summary metrics cannot identify which one drove occupancy.',
        },
        {
            label: 'Impact',
            text: 'Unsold nights limit revenue per available room. Filling them may lift RevPAR, while discounting can lower ADR; compare like-for-like periods before changing rates.',
        },
    ]
}

export const createRevenueGraphInsights = (
    points: DashboardChartPoint[],
    grain: 'day' | 'month',
    comparison?: DashboardSummary['comparison']['revenue'],
) => {
    const descriptors = points.map((point, index): DashboardGraphInsightDescriptor => {
        const values = revenueValues(point)
        const previousPoint = points[index - 1]
        const previousValues = previousPoint
            ? revenueValues(previousPoint)
            : null
        let comparisonText = ''

        if (previousValues) {
            if (previousValues.revenue === 0) {
                comparisonText =
                    values.revenue === 0
                        ? ' Revenue was unchanged from the previous period.'
                        : ' Revenue increased from zero in the previous period.'
            } else {
                const change =
                    ((values.revenue - previousValues.revenue) /
                        previousValues.revenue) *
                    100
                comparisonText = ` Revenue was ${change >= 0 ? 'up' : 'down'} ${Math.abs(change).toFixed(1)}% from ${pointLabel(previousPoint)}.`
            }
        }
        const revenueChange = previousValues
            ? values.revenue - previousValues.revenue
            : null
        const bookingsChange = previousValues
            ? values.bookings - previousValues.bookings
            : null
        const direction = revenueChange === null
            ? 'unclear'
            : revenueChange > 0
              ? 'positive'
              : revenueChange < 0
                ? 'negative'
                : 'unchanged'
        const possibleCause =
            bookingsChange !== null &&
            revenueChange !== null &&
            Math.sign(bookingsChange) === Math.sign(revenueChange) &&
            bookingsChange !== 0
                ? 'Paid booking volume moved in the same direction as revenue, so it may contribute; this comparison does not prove cause.'
                : 'Booking volume, average booking value, and visits may affect revenue; these totals do not establish which factor changed.'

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
            fallback: formatReport([
                {
                    label: 'What happened',
                    text: `${pointLabel(point)} recorded ${money(values.revenue)} in revenue from ${countText(values.bookings, 'paid booking', 'paid bookings')} and ${countText(values.visits, 'visit', 'visits')}.${comparisonText}`,
                },
                {
                    label: 'Assessment',
                    text:
                        direction === 'positive'
                            ? 'Positive for paid revenue versus the prior period; this does not show profit.'
                            : direction === 'negative'
                              ? 'A decline in paid revenue versus the prior period; check booking value and volume before deciding why.'
                              : direction === 'unchanged'
                                ? 'Revenue was unchanged versus the prior period.'
                                : 'There is no previous chart period to determine whether revenue improved or declined.',
                },
                { label: 'Possible cause', text: possibleCause },
                {
                    label: 'Impact',
                    text: 'Use bookings, average booking value, and costs to decide whether an operational change is needed.',
                },
            ]),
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
            : formatReport([
                  {
                      label: 'What happened',
                      text: `Across ${countText(points.length, grain === 'month' ? 'month' : 'day', grain === 'month' ? 'months' : 'days')}, revenue totaled ${money(total.revenue)} from ${countText(total.bookings, 'paid booking', 'paid bookings')} and ${countText(total.visits, 'visit', 'visits')}. The highest period was ${pointLabel(peak!)} at ${money(peak!.values.revenue ?? 0)}.`,
                  },
                  {
                      label: 'Assessment',
                      text: comparison
                          ? comparison.delta > 0
                              ? `Positive: revenue rose ${comparison.percent === null ? `by ${money(comparison.delta)}` : `${formatNumber(comparison.percent)}%`} versus the previous period. This measures paid revenue, not profit.`
                              : comparison.delta < 0
                                ? `Watch: revenue fell ${comparison.percent === null ? `by ${money(Math.abs(comparison.delta))}` : `${formatNumber(Math.abs(comparison.percent))}%`} versus the previous period.`
                                : 'Revenue was unchanged versus the previous period.'
                          : 'No previous-period comparison is available to judge whether revenue improved or declined.',
                  },
                  {
                      label: 'Possible cause',
                      text: 'Paid booking volume and average booking value can both affect revenue; the chart does not confirm which one drove the change.',
                  },
                  {
                      label: 'Impact',
                      text: 'A rise adds paid income and a fall reduces it; compare booking counts, average booking value, and costs before choosing an action.',
                  },
              ])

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
            fallback: formatReport([
                {
                    label: 'What happened',
                    text: `${formatDate(point.date)} recorded ${formatNumber(point.actual_room_nights)} paid stay-days. SARIMAX ${describeForecastError(point.predicted_room_nights, point.actual_room_nights)}; the weekday baseline ${describeForecastError(point.baseline_room_nights, point.actual_room_nights)}.`,
                },
                {
                    label: 'Assessment',
                    text:
                        Math.abs(point.predicted_room_nights - point.actual_room_nights) <
                        Math.abs(point.baseline_room_nights - point.actual_room_nights)
                            ? 'SARIMAX was closer on this date; one day does not establish overall accuracy.'
                            : Math.abs(point.predicted_room_nights - point.actual_room_nights) >
                                Math.abs(point.baseline_room_nights - point.actual_room_nights)
                              ? 'The weekday baseline was closer on this date; one day does not establish overall accuracy.'
                              : 'Both estimates were equally close on this date.',
                },
                {
                    label: 'Possible cause',
                    text: 'This point has no weekday, holiday, or booking-context details to confirm why the estimates differed.',
                },
                {
                    label: 'Impact',
                    text: 'Use the rolling-window scores, rather than one selected date, when judging which method to trust.',
                },
            ]),
        }),
    )

    const overview = accuracy
        ? formatReport([
              {
                  label: 'What happened',
                text: `Across ${countText(accuracy.folds, 'rolling window', 'rolling windows')}, SARIMAX missed by an average of ${formatAccuracy(accuracy.mae)} paid stay-days per day; the weekday baseline missed by ${formatAccuracy(accuracy.baseline_mae)}.`,
              },
              {
                  label: 'Assessment',
                  text:
                      Math.abs(accuracy.mae - accuracy.baseline_mae) < 0.005
                          ? 'No clear winner at the displayed precision; both performed similarly on these historical holdouts.'
                          : accuracy.mae < accuracy.baseline_mae
                            ? `Positive for SARIMAX: it made ${formatAccuracy(accuracy.baseline_mae - accuracy.mae)} fewer stay-day errors per day in these holdouts.`
                            : `Caution: the weekday baseline made ${formatAccuracy(accuracy.mae - accuracy.baseline_mae)} fewer stay-day errors per day, so it was more reliable in these holdouts.`
              },
              {
                  label: 'Possible cause',
                  text: 'The scores compare historical predictions but cannot explain why one method performed better; sparse bookings and weekly patterns may affect the result.',
              },
              {
                  label: 'Impact',
                  text: `Use the lower-error method as a planning signal, not a guarantee. The chart shows both estimates against actual demand over the latest ${accuracy.window_days} days.`,
              },
          ])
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
              fallback: formatReport([
                  {
                      label: 'What happened',
                      text: `${point.label} is forecast at ${formatPercent(point.expected_occupancy)} average occupancy across ${countText(point.days, 'day', 'days')}, with ${countText(point.expected_room_nights, 'paid stay-day', 'paid stay-days')} projected.`,
                  },
                  {
                      label: 'Assessment',
                      text: `${formatPercent(Math.max(0, 100 - point.expected_occupancy))} of capacity is not projected to be booked; whether this is good or bad depends on season and target.`,
                  },
                  {
                      label: 'Possible cause',
                      text: 'The forecast includes known season and calendar factors, but does not prove which one drives demand.',
                  },
                  {
                      label: 'Impact',
                      text: 'Use the estimate to review availability and staffing; filling open nights may lift revenue per available room.',
                  },
              ]),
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
                  fallback: formatReport([
                      {
                          label: 'What happened',
                          text: `${formatDate(point.date)} is forecast at ${formatPercent(point.expected_occupancy)} occupancy, with ${countText(point.expected_room_nights, 'paid stay-day', 'paid stay-days')} projected. Context: ${conditions.join(', ')}.`,
                      },
                      {
                          label: 'Assessment',
                          text: `${formatPercent(Math.max(0, 100 - point.expected_occupancy))} of capacity is not projected to be booked; compare with the same season before judging the result.`,
                      },
                      {
                          label: 'Possible cause',
                          text: 'The listed calendar and season factors are forecast context, not proof of why demand will change.',
                      },
                      {
                          label: 'Impact',
                          text: 'Check availability and staffing for this date; filling open nights may improve revenue per available room.',
                      },
                  ]),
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
            : formatReport([
                  {
                      label: 'What happened',
                      text: `Across ${countText(summary.days, 'forecast day', 'forecast days')}, average occupancy is ${formatPercent(averageOccupancy)} with ${countText(summary.paidStayDays, 'paid stay-day', 'paid stay-days')} projected. The highest occupancy is ${formatPercent(summary.peakOccupancy)} in ${summary.peakLabel}.`,
                  },
                  {
                      label: 'Assessment',
                      text: `${formatPercent(Math.max(0, 100 - averageOccupancy))} of capacity is not projected to be booked on average. This is a fill opportunity, but not automatically poor performance without a seasonal target.`,
                  },
                  {
                      label: 'Possible cause',
                      text: 'The forecast uses available season, weekend, and holiday patterns; those factors provide context but do not prove a single cause.',
                  },
                  {
                      label: 'Impact',
                      text: 'Use the outlook to check room availability and staffing. Filling open nights may lift revenue per available room, while discounts may lower average room rates.',
                  },
              ])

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
