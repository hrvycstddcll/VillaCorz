import { useCallback, useEffect, useId, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
    CalendarClock,
    CalendarCheck,
    ChevronDown,
    CircleAlert,
    CreditCard,
    Info,
    MessageSquareText,
    RefreshCw,
    Star,
    TrendingUp,
    Wallet,
    X,
    BedDouble,
    Sun,
} from 'lucide-react'
import { money } from '../../../lib/format'
import { getApiErrorMessage } from '../../../lib/apiError'
import {
    createBacktestGraphInsights,
    createOccupancyYieldReport,
    createOccupancyGraphInsights,
    createRevenueMixReport,
    createRevenueGraphInsights,
    resolveDashboardGraphInsight,
    type DashboardReportSection,
} from '../../../lib/dashboardGraphInsights'
import {
    getDashboard,
    getDashboardForecast,
    type DashboardForecastOptions,
} from '../../../services/dashboardService'
import { adjustServicePrice } from '../../../services/serviceService'
import { useTheme } from '../../../services/useTheme'
import type { Theme } from '../../../services/theme'
import type {
    AdminReportKind,
    DashboardRange,
    DashboardRecentBooking,
    DashboardSeriesPoint,
    DashboardSummary,
} from '../../../services/types'
import useDashboardGraphInsight from '../../../hooks/useDashboardGraphInsight'
import DashboardLineChart from '../admin/DashboardLineChart'
import type {
    DashboardChartPoint,
    DashboardChartSeries,
} from '../admin/DashboardLineChart'
import AdminBento from '../admin/AdminBento'
import AdminCard from '../admin/AdminCard'
import AdminEmptyState from '../admin/AdminEmptyState'
import AdminStatStrip from '../admin/AdminStatStrip'
import AdminTable, { type AdminTableColumn } from '../admin/AdminTable'
import DashboardGraphInsight from '../admin/DashboardGraphInsight'
import ConfirmDialog from '../offers/ConfirmDialog'
import AdminPageHeader from '../ui/InteractiveComponents/AdminPageHeader'
import ScrollStrip from '../ui/InteractiveComponents/ScrollStrip'
import GlideSelect from '../ui/ReactBits/GlideSelect'
import RubberSegment from '../ui/ReactBits/RubberSegment'
import { adminSegmentTheme } from '../ui/ReactBits/adminSegmentTheme'
import { WarmTooltip } from '../ui/WarmTooltip'

const ranges: DashboardRange[] = ['week', 'month', 'year']
const rangeLabels: Record<DashboardRange, string> = {
    week: 'This week',
    month: 'This month',
    year: 'This year',
}
const forecastPresets = [
    { value: '14', label: '14 days' },
    { value: '30', label: '30 days' },
    { value: '60', label: '60 days' },
    { value: '90', label: '90 days' },
    { value: '180', label: '6 months' },
    { value: '365', label: '1 year' },
    { value: '730', label: '2 years' },
] as const
const backtestRanges = [7, 14, 30, 60, 90] as const
type AnalysisView = 'accuracy' | 'forecast'
type ForecastRollup = 'daily' | 'monthly'
type PriceRecommendation = DashboardSummary['room_recommendations'][number]

const numberFormatter = new Intl.NumberFormat('en-PH')
const chartPrimaryColor = (theme: Theme) =>
    theme === 'dark' ? '#5ea4ff' : '#006dfc'
const buildRevenueChartSeries = (theme: Theme): DashboardChartSeries[] => [
    { key: 'revenue', label: 'Revenue', color: chartPrimaryColor(theme) },
]
const buildAccuracyChartSeries = (theme: Theme): DashboardChartSeries[] => [
    {
        key: 'actual',
        label: 'Actual paid stay-days',
        color: theme === 'dark' ? '#94a3b8' : '#334155',
        strokeWidth: 2.75,
    },
    {
        key: 'predicted',
        label: 'SARIMAX forecast',
        color: chartPrimaryColor(theme),
        strokeDasharray: '6 4',
        strokeWidth: 1.5,
    },
    {
        key: 'baseline',
        label: 'Weekday seasonal baseline',
        color: theme === 'dark' ? '#fbbf24' : '#d97706',
        strokeDasharray: '3 3',
        strokeWidth: 1.5,
    },
]
const buildOccupancyChartSeries = (theme: Theme): DashboardChartSeries[] => [
    {
        key: 'occupancy',
        label: 'Forecast occupancy',
        color: chartPrimaryColor(theme),
        strokeWidth: 2.5,
    },
]
const analysisChartLegendId = 'analysis-chart-legend'
const focusRing =
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc]'

const parseRange = (value: string | null): DashboardRange =>
    ranges.find((item) => item === value) ?? 'month'

const statusTone = (status: string) => {
    if (status === 'confirmed' || status === 'completed' || status === 'paid') {
        return 'bg-emerald-500'
    }
    if (status === 'expired' || status === 'cancelled') return 'bg-rose-500'
    return 'bg-amber-500'
}

const formatPercent = (value: number) => `${value.toFixed(1)}%`
const accuracyFormatter = new Intl.NumberFormat('en-PH', {
    maximumFractionDigits: 2,
})

const formatChartDate = (value: string) => {
    const parsed = new Date(`${value}T00:00:00Z`)
    return Number.isNaN(parsed.getTime())
        ? value
        : new Intl.DateTimeFormat('en-PH', {
              month: 'long',
              day: 'numeric',
              year: 'numeric',
              timeZone: 'UTC',
          }).format(parsed)
}
const shortMonthFormatter = new Intl.DateTimeFormat('en-PH', {
    month: 'short',
    timeZone: 'UTC',
})
const longMonthFormatter = new Intl.DateTimeFormat('en-PH', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
})

const monthEndDate = (monthKey: string) => {
    const [year, month] = monthKey.split('-').map(Number)
    if (!year || !month) return monthKey
    const day = new Date(Date.UTC(year, month, 0)).getUTCDate()
    return `${monthKey}-${String(day).padStart(2, '0')}`
}

const DashboardReport = ({
    label,
    sections,
}: {
    label: string
    sections: DashboardReportSection[]
}) => {
    const [open, setOpen] = useState(false)
    const bodyId = useId()

    return (
        <section
            aria-label={label}
            className="mt-4 rounded-xl border border-[rgba(0,0,0,0.08)] bg-slate-50/80 p-3"
        >
            <button
                type="button"
                onClick={() => setOpen((current) => !current)}
                aria-expanded={open}
                aria-controls={bodyId}
                className="flex w-full items-center gap-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc]"
            >
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-600">
                    Performance report
                </span>
                <ChevronDown
                    className={`ml-auto size-3.5 shrink-0 text-slate-500 transition-transform ${
                        open ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                />
            </button>
            {open && (
                <dl id={bodyId} className="mt-2 space-y-2">
                    {sections.map((section) => (
                        <div key={section.label}>
                            <dt className="text-[10px] font-semibold text-slate-700">
                                {section.label}
                            </dt>
                            <dd className="mt-0.5 text-xs leading-5 text-slate-600">
                                {section.text}
                            </dd>
                        </div>
                    ))}
                </dl>
            )}
        </section>
    )
}

const aggregateYearPoints = (
    series: DashboardSeriesPoint[],
): DashboardChartPoint[] => {
    const buckets = new Map<string, DashboardChartPoint>()

    series.forEach((point) => {
        const monthKey = point.date.slice(0, 7)
        const parsedMonth = new Date(`${monthKey}-01T00:00:00Z`)
        const bucket = buckets.get(monthKey) ?? {
            label: shortMonthFormatter.format(parsedMonth),
            fullLabel: longMonthFormatter.format(parsedMonth),
            periodKey: monthKey,
            values: { revenue: 0, bookings: 0, visits: 0 },
        }

        bucket.values.revenue += point.revenue
        bucket.values.bookings += point.bookings
        bucket.values.visits += point.visits
        buckets.set(monthKey, bucket)
    })

    return Array.from(buckets.entries())
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([, bucket]) => bucket)
}

const modelLabel = (model: string) => {
    const labels: Record<string, string> = {
        sarimax: 'SARIMAX',
        weekday_seasonal_naive: 'Weekday seasonal naive',
        fallback: 'Fallback',
    }

    return labels[model.toLowerCase()] ?? model.replaceAll('_', ' ')
}

const Skeleton = ({ className = '' }: { className?: string }) => (
    <div
        aria-hidden="true"
        className={`animate-pulse rounded bg-slate-200/80 motion-reduce:animate-none ${className}`}
    />
)

const RevenueWalletIcon = () => (
    <span
        aria-hidden="true"
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-white/20 text-white sm:size-10"
    >
        <Wallet className="size-5 sm:size-6" strokeWidth={1.8} />
    </span>
)

const RevenueHeroSkeleton = () => (
    <div
        role="status"
        aria-label="Loading revenue"
        className="flex h-full min-h-[280px] min-w-0 flex-col justify-between rounded-2xl bg-[#0066FF] px-7 py-7 text-white sm:px-8 sm:py-8"
    >
        <span className="sr-only">Loading revenue</span>
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/80">
            Revenue
        </p>
        <div className="flex items-center gap-3">
            <div
                aria-hidden="true"
                className="h-12 w-48 animate-pulse rounded-md bg-white/30 motion-reduce:animate-none sm:h-16 sm:w-64"
            />
            <div
                aria-hidden="true"
                className="size-9 shrink-0 animate-pulse rounded-full bg-white/30 motion-reduce:animate-none sm:size-10"
            />
        </div>
        <div
            aria-hidden="true"
            className="h-3 w-32 animate-pulse rounded-sm bg-white/30 motion-reduce:animate-none"
        />
    </div>
)

const RevenueChartSkeleton = () => (
    <div role="status" aria-label="Loading revenue trend" className="py-2">
        <span className="sr-only">Loading revenue trend</span>
        <div className="relative h-48 w-full sm:h-56" aria-hidden="true">
            <div className="absolute inset-y-2 left-0 flex w-10 flex-col justify-between py-1">
                {Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className="h-2 w-7 rounded-sm" />
                ))}
            </div>
            <div className="absolute inset-y-4 left-12 right-2">
                <div className="flex h-full flex-col justify-between">
                    {Array.from({ length: 4 }).map((_, i) => (
                        <div key={i} className="h-px w-full bg-slate-100" />
                    ))}
                </div>
                <div className="absolute inset-x-0 bottom-6 top-8 flex items-end gap-1 px-1">
                    {Array.from({ length: 12 }).map((_, i) => (
                        <Skeleton key={i} className="h-3/4 flex-1 rounded-sm" />
                    ))}
                </div>
            </div>
            <div className="absolute bottom-0 left-12 right-2 flex justify-between gap-2">
                {Array.from({ length: 6 }).map((_, i) => (
                    <Skeleton key={i} className="h-2 w-6 rounded-sm sm:w-8" />
                ))}
            </div>
        </div>
    </div>
)

const KpiStripSkeleton = ({ className = '' }: { className?: string }) => (
    <div
        role="status"
        aria-label="Loading key metrics"
        className={`flex flex-wrap items-stretch gap-x-4 gap-y-2 ${className}`}
    >
        <span className="sr-only">Loading key metrics</span>
        {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex min-h-11 items-center gap-1.5 px-1" aria-hidden="true">
                <Skeleton className="h-2.5 w-16 rounded-sm sm:w-20" />
                <Skeleton className="h-4 w-12 rounded-sm" />
                <Skeleton className="h-2.5 w-9 rounded-sm" />
            </div>
        ))}
    </div>
)



const AnalysisChartSkeleton = () => (
    <div role="status" aria-label="Loading chart" className="mt-4 py-2">
        <span className="sr-only">Loading chart</span>
        <div className="relative h-56 w-full sm:h-64" aria-hidden="true">
            <div className="absolute inset-y-2 left-0 flex w-12 flex-col justify-between py-1">
                {Array.from({ length: 5 }).map((_, i) => (
                    <Skeleton key={i} className="h-2 w-8 rounded-sm" />
                ))}
            </div>
            <div className="absolute inset-y-6 left-14 right-2">
                <div className="flex h-full flex-col justify-between">
                    {Array.from({ length: 5 }).map((_, i) => (
                        <div key={i} className="h-px w-full bg-slate-100" />
                    ))}
                </div>
                <Skeleton className="absolute inset-x-2 bottom-8 top-10 rounded-md opacity-40" />
            </div>
            <div className="absolute bottom-0 left-14 right-2 flex justify-between gap-2">
                {Array.from({ length: 7 }).map((_, i) => (
                    <Skeleton key={i} className="h-2 w-6 rounded-sm" />
                ))}
            </div>
        </div>
    </div>
)

const ForecastSummarySkeleton = () => (
    <div role="status" aria-label="Loading forecast summary" className="mt-3">
        <span className="sr-only">Loading forecast summary</span>
        <ul className="grid grid-cols-2 gap-3 xl:grid-cols-4" aria-hidden="true">
            {Array.from({ length: 4 }).map((_, i) => (
                <li
                    key={i}
                    className="rounded-xl border border-[rgba(0,0,0,0.06)] bg-white p-3 shadow-sm"
                >
                    <Skeleton className="h-3 w-28 rounded-sm" />
                    <Skeleton className="mt-2 h-7 w-24 rounded-sm" />
                    <Skeleton className="mt-2 h-3 w-4/5 rounded-sm" />
                </li>
            ))}
        </ul>
    </div>
)

const ServiceRevenueSkeleton = () => (
    <ol role="status" aria-label="Loading service revenue" className="mt-4 divide-y divide-[rgba(0,0,0,0.06)]">
        <li className="sr-only">Loading service revenue</li>
        {Array.from({ length: 5 }).map((_, i) => (
            <li key={i} aria-hidden="true" className="flex min-h-12 items-center gap-3 py-2">
                <Skeleton className="h-3.5 min-w-0 flex-1 rounded-sm" />
                <Skeleton className="h-3 w-20 rounded-sm" />
                <Skeleton className="h-3 w-16 rounded-sm" />
            </li>
        ))}
    </ol>
)

const FunnelSkeleton = () => (
    <div role="status" aria-label="Loading booking funnel" className="mt-5">
        <span className="sr-only">Loading booking funnel</span>
        <ol className="space-y-4" aria-hidden="true">
            {Array.from({ length: 3 }).map((_, i) => (
                <li key={i}>
                    <div className="flex items-baseline justify-between gap-3">
                        <Skeleton className="h-3 w-24 rounded-sm" />
                        <Skeleton className="h-3 w-12 rounded-sm" />
                    </div>
                    <Skeleton className={`mt-2 h-2 rounded-full ${i === 0 ? 'w-full' : i === 1 ? 'w-2/3' : 'w-1/3'}`} />
                    {i > 0 && <Skeleton className="mt-1 h-2.5 w-40 rounded-sm" />}
                </li>
            ))}
        </ol>
    </div>
)

const OccupancyStatsSkeleton = () => (
    <div role="status" aria-label="Loading occupancy and yield" className="mt-3">
        <span className="sr-only">Loading occupancy and yield</span>
        <div className="flex flex-wrap items-stretch gap-x-5 gap-y-2" aria-hidden="true">
            {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="flex min-h-11 items-center gap-1.5 px-1">
                    <Skeleton className="h-2.5 w-14 rounded-sm" />
                    <Skeleton className="h-4 w-12 rounded-sm" />
                </div>
            ))}
        </div>
        <div className="mt-3 border-t border-[rgba(0,0,0,0.06)] pt-3" aria-hidden="true">
            <Skeleton className="h-2.5 w-28 rounded-sm" />
            <Skeleton className="mt-2 h-5 w-24 rounded-sm" />
            <Skeleton className="mt-2 h-3 w-full max-w-sm rounded-sm" />
        </div>
    </div>
)

const WeekdaySkeleton = () => (
    <div role="status" aria-label="Loading weekday breakdown" className="mt-4 space-y-3">
        <span className="sr-only">Loading weekday breakdown</span>
        {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="grid grid-cols-[2rem_1fr_auto] items-center gap-3" aria-hidden="true">
                <Skeleton className="h-2.5 w-7 rounded-sm" />
                <Skeleton className={`h-1 rounded-full ${['w-2/3', 'w-1/2', 'w-3/5', 'w-2/5', 'w-4/5', 'w-full', 'w-3/4'][i]}`} />
                <Skeleton className="h-3 w-14 rounded-sm" />
            </div>
        ))}
    </div>
)

const RecentBookingsSkeleton = () => (
    <div role="status" aria-label="Loading recent bookings">
        <span className="sr-only">Loading recent bookings</span>
        <div className="hidden sm:block" aria-hidden="true">
            <ScrollStrip>
                <div className="w-full min-w-[28rem]">
                    <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_6rem_5rem] gap-3 border-b border-[rgba(0,0,0,0.06)] pb-2 pt-1">
                        {Array.from({ length: 4 }).map((_, i) => (
                            <Skeleton key={i} className="h-2.5 w-16 rounded-sm" />
                        ))}
                    </div>
                    {Array.from({ length: 5 }).map((_, i) => (
                        <div key={i} className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_6rem_5rem] items-center gap-3 border-b border-[rgba(0,0,0,0.06)] py-3">
                            <div className="space-y-1.5">
                                <Skeleton className="h-3.5 w-32 rounded-sm" />
                                <Skeleton className="h-2.5 w-24 rounded-sm" />
                            </div>
                            <Skeleton className="h-3 w-28 rounded-sm" />
                            <Skeleton className="h-3 w-16 rounded-sm" />
                            <Skeleton className="ml-auto h-3 w-14 rounded-sm" />
                        </div>
                    ))}
                </div>
            </ScrollStrip>
        </div>
        <ul className="divide-y divide-[rgba(0,0,0,0.06)] sm:hidden" aria-hidden="true">
            {Array.from({ length: 4 }).map((_, i) => (
                <li key={i} className="flex min-h-11 items-center gap-3 py-3">
                    <div className="min-w-0 flex-1 space-y-1.5">
                        <Skeleton className="h-3.5 w-32 rounded-sm" />
                        <Skeleton className="h-2.5 w-24 rounded-sm" />
                    </div>
                    <Skeleton className="h-3 w-14 rounded-sm" />
                </li>
            ))}
        </ul>
    </div>
)

const RecommendationsSkeleton = () => (
    <div role="status" aria-label="Loading recommendations" className="mt-3">
        <span className="sr-only">Loading recommendations</span>
        <ul className="grid gap-4 sm:grid-cols-2" aria-hidden="true">
            {Array.from({ length: 4 }).map((_, i) => (
                <li
                    key={i}
                    className="rounded-xl border border-[rgba(0,0,0,0.06)] bg-white p-4 shadow-sm"
                >
                    <div className="flex items-start justify-between gap-3">
                        <Skeleton className="h-4 w-32 rounded-sm" />
                        <Skeleton className="h-3 w-12 rounded-sm" />
                    </div>
                    <Skeleton className="mt-2 h-3 w-full max-w-xs rounded-sm" />
                    <Skeleton className="mt-1 h-3 w-4/5 max-w-[16rem] rounded-sm" />
                    <div className="mt-3 flex items-center justify-between gap-2">
                        <Skeleton className="h-4 w-36 rounded-sm" />
                        <Skeleton className="h-8 w-28 rounded-lg" />
                    </div>
                </li>
            ))}
        </ul>
    </div>
)

const Dashboard = () => {
    const { theme } = useTheme()
    const revenueChartSeries = useMemo(
        () => buildRevenueChartSeries(theme),
        [theme],
    )
    const accuracyChartSeries = useMemo(
        () => buildAccuracyChartSeries(theme),
        [theme],
    )
    const occupancyChartSeries = useMemo(
        () => buildOccupancyChartSeries(theme),
        [theme],
    )
    const [searchParams, setSearchParams] = useSearchParams()
    const range = parseRange(searchParams.get('range'))
    const [forecastPreset, setForecastPreset] =
        useState<(typeof forecastPresets)[number]['value']>('30')
    const [forecastRollup, setForecastRollup] =
        useState<ForecastRollup>('daily')
    const [backtestRange, setBacktestRange] =
        useState<(typeof backtestRanges)[number]>(14)
    const [includeHolidays, setIncludeHolidays] = useState(true)
    const [includeWeekends, setIncludeWeekends] = useState(true)
    const [refreshToken, setRefreshToken] = useState(0)
    const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null)
    const [result, setResult] = useState<{
        key: string
        data: DashboardSummary
    } | null>(null)
    const [failure, setFailure] = useState<{
        key: string
        message: string
    } | null>(null)
    const [forecastStatus, setForecastStatus] = useState<{
        key: string
        loading: boolean
        accuracyLoading: boolean
        failure: string
        accuracyFailure: string
    }>({
        key: '',
        loading: true,
        accuracyLoading: true,
        failure: '',
        accuracyFailure: '',
    })
    const [analysisView, setAnalysisView] = useState<AnalysisView>('accuracy')
    const [showAllBookings, setShowAllBookings] = useState(false)
    const [selectedPriceRecommendation, setSelectedPriceRecommendation] =
        useState<PriceRecommendation | null>(null)
    const [priceAdjustmentLoading, setPriceAdjustmentLoading] = useState(false)
    const [priceAdjustmentError, setPriceAdjustmentError] = useState('')
    const [priceAdjustmentNotice, setPriceAdjustmentNotice] = useState('')
    const revenueGraphInsight = useDashboardGraphInsight()
    const backtestGraphInsight = useDashboardGraphInsight()
    const occupancyGraphInsight = useDashboardGraphInsight()
    const [analysisSelection, setAnalysisSelection] = useState<{
        key: string
        index: number
    } | null>(null)

    const requestKey = [
        range,
        forecastPreset,
        backtestRange,
        includeHolidays,
        includeWeekends,
        refreshToken,
    ].join('|')
    const analysisStateKey = `${requestKey}|${analysisView}`
    const [revenueSelection, setRevenueSelection] = useState<{
        key: string
        index: number
    } | null>(null)
    const selectedRevenueIndex =
        revenueSelection?.key === requestKey ? revenueSelection.index : null
    const selectRevenueIndex = (index: number | null) => {
        setRevenueSelection(index === null ? null : { key: requestKey, index })
    }
    const selectedAnalysisIndex =
        analysisSelection?.key === analysisStateKey
            ? analysisSelection.index
            : null

    useEffect(() => {
        let active = true
        const forecastController = new AbortController()
        const options: DashboardForecastOptions = {
            forecastPreset,
            backtestRange,
            includeHolidays,
            includeWeekends,
        }
        getDashboard(range, { ...options, includeForecast: false })
            .then(({ data: envelope }) => {
                if (!active) return

                setResult({ key: requestKey, data: envelope.data })
                setFailure(null)
                setLastUpdatedAt(new Date())
                setForecastStatus({
                    key: requestKey,
                    loading: true,
                    accuracyLoading: true,
                    failure: '',
                    accuracyFailure: '',
                })

                void getDashboardForecast(
                    range,
                    { ...options, backtestRange: 0 },
                    forecastController.signal,
                )
                    .then(({ data: forecastEnvelope }) => {
                        if (!active) return
                        setResult((current) =>
                            current?.key === requestKey
                                ? {
                                      key: requestKey,
                                      data: {
                                          ...current.data,
                                          ...forecastEnvelope.data,
                                      },
                                  }
                                : current,
                        )
                        setForecastStatus((current) =>
                            current.key === requestKey
                                ? { ...current, loading: false }
                                : {
                                      key: requestKey,
                                      loading: false,
                                      accuracyLoading: true,
                                      failure: '',
                                      accuracyFailure: '',
                                  },
                        )

                        void getDashboardForecast(
                            range,
                            options,
                            forecastController.signal,
                        )
                            .then(({ data: validatedForecast }) => {
                                if (!active) return
                                setResult((current) =>
                                    current?.key === requestKey
                                        ? {
                                              key: requestKey,
                                              data: {
                                                  ...current.data,
                                                  ...validatedForecast.data,
                                              },
                                          }
                                        : current,
                                )
                                if (
                                    validatedForecast.data.demand_forecast.model ===
                                        'fallback' &&
                                    !validatedForecast.data.demand_forecast.accuracy
                                ) {
                                    setForecastStatus((current) =>
                                        current.key === requestKey
                                            ? {
                                                  ...current,
                                                  accuracyFailure:
                                                      'Rolling accuracy is unavailable; fallback projections are shown.',
                                              }
                                            : current,
                                    )
                                }
                            })
                            .catch((requestFailure) => {
                                if (active && !forecastController.signal.aborted) {
                                    setForecastStatus((current) =>
                                        current.key === requestKey
                                            ? {
                                                  ...current,
                                                  accuracyFailure:
                                                      getApiErrorMessage(
                                                          requestFailure,
                                                          'Unable to load forecast accuracy.',
                                                      ),
                                              }
                                            : current,
                                    )
                                }
                            })
                            .finally(() => {
                                if (active) {
                                    setForecastStatus((current) =>
                                        current.key === requestKey
                                            ? {
                                                  ...current,
                                                  accuracyLoading: false,
                                              }
                                            : current,
                                    )
                                }
                            })
                    })
                    .catch((requestFailure) => {
                        if (active && !forecastController.signal.aborted) {
                            setForecastStatus({
                                key: requestKey,
                                loading: false,
                                accuracyLoading: false,
                                failure: getApiErrorMessage(
                                    requestFailure,
                                    'Unable to load forecast details.',
                                ),
                                accuracyFailure: '',
                            })
                        }
                    })
            })
            .catch((requestFailure) => {
                if (active) {
                    setFailure({
                        key: requestKey,
                        message: getApiErrorMessage(
                            requestFailure,
                            'Unable to load dashboard data.',
                        ),
                    })
                    setForecastStatus({
                        key: requestKey,
                        loading: false,
                        accuracyLoading: false,
                        failure: '',
                        accuracyFailure: '',
                    })
                }
            })

        return () => {
            active = false
            forecastController.abort()
        }
    }, [
        range,
        forecastPreset,
        backtestRange,
        includeHolidays,
        includeWeekends,
        refreshToken,
        requestKey,
    ])

    const data = result?.key === requestKey ? result.data : null
    const loading = data === null && failure?.key !== requestKey
    const error = failure?.key === requestKey ? failure.message : ''
    const currentForecastStatus =
        forecastStatus.key === requestKey ? forecastStatus : null
    const forecastLoading = currentForecastStatus?.loading ?? true
    const forecastFailure = currentForecastStatus?.failure ?? ''
    const accuracyLoading = currentForecastStatus?.accuracyLoading ?? true
    const accuracyFailure = currentForecastStatus?.accuracyFailure ?? ''
    const forecastPending = loading || forecastLoading
    const accuracyPending = loading || accuracyLoading
    const bookings = useMemo(() => data?.recent_bookings ?? [], [data])
    const funnelSteps = data?.funnel.steps ?? []
    const demandForecast = data?.demand_forecast
    const recommendations = data?.room_recommendations ?? []
    const accuracyPoints = useMemo(
        () => demandForecast?.accuracy?.points ?? [],
        [demandForecast],
    )
    const occupancyPoints = useMemo<DashboardChartPoint[]>(
        () =>
            (demandForecast?.forecast ?? [])
                .slice(0, Number(forecastPreset))
                .map((point, index, points) => {
                    const context =
                        point.holiday ??
                        (point.is_long_weekend
                            ? 'Long weekend'
                            : point.season !== points[index - 1]?.season
                              ? `${point.season === 'dry' ? 'Dry' : 'Rainy'} season`
                              : undefined)

                    return {
                        label: point.label,
                        fullLabel: formatChartDate(point.date),
                        annotation: context
                            ? `${numberFormatter.format(point.expected_room_nights)} paid stay-days · ${context}`
                            : `${numberFormatter.format(point.expected_room_nights)} paid stay-days`,
                        values: { occupancy: point.expected_occupancy },
                    }
                }),
        [demandForecast, forecastPreset],
    )
    const monthlyOccupancyPoints = useMemo<DashboardChartPoint[]>(
        () =>
            (demandForecast?.monthly_forecast ?? []).map((point) => ({
                label: point.label,
                annotation: `${point.days} days; ${numberFormatter.format(point.expected_room_nights)} paid stay-days`,
                values: { occupancy: point.expected_occupancy },
            })),
        [demandForecast],
    )
    const useMonthlyRollup =
        Number(forecastPreset) > 90 ||
        (forecastRollup === 'monthly' && Number(forecastPreset) > 60)
    const reportHref = useCallback(
        (
            report: AdminReportKind,
            filters: { status?: string; date_field?: string } = {},
        ) => {
            const params = new URLSearchParams({ report })
            if (data?.start) params.set('from', data.start)
            if (data?.end) params.set('to', data.end)
            if (filters.status) params.set('status', filters.status)
            if (filters.date_field) params.set('date_field', filters.date_field)
            return `/reports?${params.toString()}`
        },
        [data],
    )
    const closePriceAdjustment = () => {
        setSelectedPriceRecommendation(null)
        setPriceAdjustmentError('')
    }
    const confirmPriceAdjustment = useCallback(async () => {
        const recommendation = selectedPriceRecommendation
        if (!recommendation) return

        setPriceAdjustmentLoading(true)
        setPriceAdjustmentError('')
        setPriceAdjustmentNotice('')
        try {
            const { data: envelope } = await adjustServicePrice(
                recommendation.service_id,
                recommendation.suggested_price,
            )
            setPriceAdjustmentNotice(
                envelope.message ?? 'The price was updated.',
            )
            setSelectedPriceRecommendation(null)
            setRefreshToken((token) => token + 1)
        } catch (adjustmentFailure) {
            setPriceAdjustmentError(
                getApiErrorMessage(adjustmentFailure, 'Unable to update the price.'),
            )
        } finally {
            setPriceAdjustmentLoading(false)
        }
    }, [selectedPriceRecommendation])
    const bookingColumns: AdminTableColumn<DashboardRecentBooking>[] = [
        {
            key: 'guest',
            label: 'Guest',
            render: (booking) => (
                <Link
                    to={`/reports?report=bookings&search=${encodeURIComponent(booking.reference)}`}
                    className={`block min-h-11 rounded-sm py-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc]`}
                >
                    <span className="block font-medium text-slate-900">
                        {booking.guest}
                    </span>
                    <span className="font-jakarta-serif text-[11px] tabular-nums text-slate-500">
                        {booking.reference}
                    </span>
                </Link>
            ),
        },
        {
            key: 'stay',
            label: 'Stay',
            className: 'hidden md:table-cell',
            render: (booking) => (
                <span className="text-xs text-slate-600">
                    {booking.stay.length ? booking.stay.join(', ') : '—'}
                </span>
            ),
        },
        {
            key: 'status',
            label: 'Status',
            render: (booking) => (
                <span className="inline-flex min-h-11 items-center gap-2 text-xs capitalize text-slate-700">
                    <span
                        aria-hidden="true"
                        className={`size-1.5 rounded-full ${statusTone(booking.status)}`}
                    />
                    {booking.status.replaceAll('_', ' ')}
                </span>
            ),
        },
        {
            key: 'total',
            label: 'Total',
            align: 'right',
            render: (booking) => (
                <span className="font-jakarta-serif text-xs tabular-nums text-slate-800">
                    {money(booking.total)}
                </span>
            ),
        },
    ]

    const setRange = (next: DashboardRange) => {
        const nextParams = new URLSearchParams(searchParams)
        nextParams.set('range', next)
        setSearchParams(nextParams, { replace: true })
    }

    const metrics = data?.metrics
    const comparison = data?.comparison
    const actionCenter = data?.action_center
    const isYearRange = range === 'year'
    const revenueChartPoints = useMemo<DashboardChartPoint[]>(
        () =>
            isYearRange
                ? aggregateYearPoints(data?.series ?? [])
                : (data?.series ?? []).map((point) => ({
                      label: point.date.slice(5),
                      fullLabel: formatChartDate(point.date),
                      periodKey: point.date,
                      values: {
                          revenue: point.revenue,
                          bookings: point.bookings,
                          visits: point.visits,
                      },
                  })),
        [data, isYearRange],
    )
    const selectedRevenuePoint =
        selectedRevenueIndex === null
            ? null
            : revenueChartPoints[selectedRevenueIndex] ?? null
    const revenueAriaLabel = isYearRange
        ? 'Monthly revenue for this year'
        : `Daily revenue for ${rangeLabels[range].toLowerCase()}`
    const accuracyChartPoints = useMemo<DashboardChartPoint[]>(
        () =>
            accuracyPoints.map((point) => ({
                label: point.label,
                fullLabel: formatChartDate(point.date),
                values: {
                    actual: point.actual_room_nights,
                    predicted: point.predicted_room_nights,
                    baseline: point.baseline_room_nights,
                },
            })),
        [accuracyPoints],
    )
    const kpis = useMemo(
        () => [
            {
                label: 'New bookings',
                value: data
                    ? numberFormatter.format(metrics?.new_bookings ?? 0)
                    : '-',
                delta: data ? comparison?.new_bookings : undefined,
                href: data ? reportHref('bookings') : undefined,
                tooltip: 'Bookings created this period. Click to view.',
            },
            {
                label: 'Occupancy',
                value: data ? formatPercent(data.operational.occupancy) : '-',
                tooltip: 'Share of room-nights booked.',
            },
            {
                label: 'Churn',
                value: data ? formatPercent(metrics?.churn_rate ?? 0) : '-',
                delta: data ? comparison?.churn_rate : undefined,
                deltaDirection: 'lower' as const,
                href: data
                    ? reportHref('bookings', { status: 'cancelled' })
                    : undefined,
                tooltip: 'Share of bookings cancelled (lower is better).',
            },
            {
                label: 'Conversion',
                value: data ? formatPercent(metrics?.conversion_rate ?? 0) : '-',
                delta: data ? comparison?.conversion_rate : undefined,
                href: data ? reportHref('bookings') : undefined,
                tooltip: 'Share of visits that became paid bookings.',
            },
        ],
        [data, metrics, comparison, reportHref],
    )
    const isAccuracy = analysisView === 'accuracy'
    const analysisPending = isAccuracy ? accuracyPending : forecastPending
    const analysisChartPoints = isAccuracy
        ? accuracyChartPoints
        : useMonthlyRollup
          ? monthlyOccupancyPoints
          : occupancyPoints
    const analysisChartSeries = isAccuracy
        ? accuracyChartSeries
        : occupancyChartSeries
    const revenueMixReport = data
        ? createRevenueMixReport(data.top_services)
        : null
    const occupancyYieldReport = data
        ? createOccupancyYieldReport(data.operational)
        : null
    const revenueInsightData = useMemo(
        () =>
            createRevenueGraphInsights(
                revenueChartPoints,
                isYearRange ? 'month' : 'day',
                comparison?.revenue,
            ),
        [revenueChartPoints, isYearRange, comparison?.revenue],
    )
    const backtestInsightData = useMemo(
        () => createBacktestGraphInsights(demandForecast?.accuracy),
        [demandForecast?.accuracy],
    )
    const occupancyInsightData = useMemo(
        () =>
            createOccupancyGraphInsights(
                demandForecast,
                useMonthlyRollup,
                Number(forecastPreset),
            ),
        [demandForecast, forecastPreset, useMonthlyRollup],
    )
    const revenueInsightPresentation = resolveDashboardGraphInsight(
        revenueInsightData.descriptors[selectedRevenueIndex ?? -1],
        selectedRevenueIndex,
        revenueInsightData.overview,
        revenueGraphInsight.state,
    )
    const analysisInsightData = isAccuracy
        ? backtestInsightData
        : occupancyInsightData
    const analysisGraphInsight = resolveDashboardGraphInsight(
        analysisInsightData.descriptors[selectedAnalysisIndex ?? -1],
        selectedAnalysisIndex,
        analysisInsightData.overview,
        isAccuracy
            ? backtestGraphInsight.state
            : occupancyGraphInsight.state,
    )
    const selectRevenuePoint = (index: number | null) => {
        selectRevenueIndex(index)
        if (index === null) {
            revenueGraphInsight.clearInsight()
            return
        }

        const descriptor = revenueInsightData.descriptors[index]
        if (descriptor) {
            void revenueGraphInsight.requestInsight(
                descriptor.request,
                descriptor.fallback,
            )
        }
    }
    const selectAnalysisPoint = (index: number | null) => {
        setAnalysisSelection(
            index === null ? null : { key: analysisStateKey, index },
        )
        const graphInsight = isAccuracy
            ? backtestGraphInsight
            : occupancyGraphInsight

        if (index === null) {
            graphInsight.clearInsight()
            return
        }

        const descriptor = analysisInsightData.descriptors[index]
        if (descriptor) {
            void graphInsight.requestInsight(
                descriptor.request,
                descriptor.fallback,
            )
        }
    }
    const visibleBookings = useMemo(
        () => (showAllBookings ? bookings : bookings.slice(0, 5)),
        [bookings, showAllBookings],
    )
    const actionItems = useMemo(
        () => [
            {
                label: 'Pending cancellations',
                count: actionCenter?.pending_cancellations ?? 0,
                icon: CalendarClock,
                href: '/reports?report=cancellations&status=pending',
                tone: 'amber',
            },
            {
                label: 'Unpublished reviews',
                count: actionCenter?.unpublished_reviews ?? 0,
                icon: Star,
                href: '/reports?report=reviews&status=pending',
                tone: 'amber',
            },
            {
                label: 'Contact messages',
                count: actionCenter?.contact_messages ?? 0,
                icon: MessageSquareText,
                href: '/reports?report=contacts&status=unread',
                tone: 'blue',
            },
            {
                label: 'Expired payments',
                count: actionCenter?.expired_payments ?? 0,
                icon: CreditCard,
                href: '/reports?report=payments&status=expired',
                tone: 'rose',
            },
        ],
        [actionCenter],
    )

    const formattedUpdatedAt = lastUpdatedAt?.toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit',
    })

    const statusMessage = loading
        ? 'Loading dashboard data.'
        : error
          ? error
          : formattedUpdatedAt
            ? `Dashboard updated ${formattedUpdatedAt}.`
            : ''

    return (
        <main className="min-h-screen bg-[#FAF9F6] pb-12 text-slate-900 font-jakarta-serif">
            <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
                <div className="-mx-4 border-b border-[rgba(0,0,0,0.06)] bg-[#FAF9F6] px-4 py-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
                    <AdminPageHeader
                        eyebrow="Administration / Overview"
                        title="Dashboard"
                        subtitle="A working view of stays, guest activity, and cash flow."
                        action={
                            <div className="flex flex-wrap items-center justify-end gap-2">
                                <WarmTooltip
                                    content="Select date range."
                                    side="bottom"
                                    size="sm"
                                >
                                    <span className="inline-flex max-w-full min-w-0">
                                        <RubberSegment
                                            {...adminSegmentTheme}
                                            aria-label="Dashboard date range"
                                            items={ranges.map((value) => ({
                                                value,
                                                label: rangeLabels[value],
                                            }))}
                                            value={range}
                                            onChange={(value) =>
                                                setRange(value as DashboardRange)
                                            }
                                            equalSlots
                                            className="max-w-full"
                                        />
                                    </span>
                                </WarmTooltip>
                                <WarmTooltip
                                    content="Reload data."
                                    side="bottom"
                                    size="sm"
                                >
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setRefreshToken((token) => token + 1)
                                        }
                                        aria-label="Refresh dashboard"
                                        disabled={loading}
                                        className={`inline-flex min-h-11 w-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-[rgba(0,0,0,0.12)] bg-white px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-60 sm:w-32 ${focusRing}`}
                                    >
                                        <RefreshCw
                                            className={`size-4 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`}
                                            aria-hidden="true"
                                        />
                                        <span className="hidden sm:inline">
                                            Refresh
                                        </span>
                                    </button>
                                </WarmTooltip>
                                <WarmTooltip
                                    content="Last updated time."
                                    side="bottom"
                                    size="sm"
                                >
                                    <span className="w-full min-h-4 whitespace-nowrap text-right text-[11px] leading-4 tabular-nums text-slate-500 sm:w-32">
                                        {lastUpdatedAt && formattedUpdatedAt ? (
                                            <time dateTime={lastUpdatedAt.toISOString()}>
                                                Updated {formattedUpdatedAt}
                                            </time>
                                        ) : (
                                            <span
                                                aria-hidden="true"
                                                className="invisible"
                                            >
                                                Updated 00:00 PM
                                            </span>
                                        )}
                                    </span>
                                </WarmTooltip>
                            </div>
                        }
                    />
                    <p className="sr-only" aria-live="polite" aria-atomic="true">
                        {statusMessage}
                    </p>
                </div>

                <div>
                    <div className="flex items-center gap-1.5">
                        <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                            Needs attention
                        </p>
                        <WarmTooltip
                            content="Items that may need your review."
                            side="top"
                            size="sm"
                        >
                            <span className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm text-slate-400 hover:text-slate-600">
                                <Info className="size-3.5" aria-hidden="true" />
                                <span className="sr-only">About action center</span>
                            </span>
                        </WarmTooltip>
                    </div>
                    <h2 className="mt-1 font-jakarta-serif text-xl font-bold tracking-tight">
                        Action center
                    </h2>
                    {loading ? (
                        <div data-testid="action-center-grid" className="mt-3 grid grid-cols-2 gap-2 min-[560px]:max-[639px]:grid-cols-4 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
                            {Array.from({ length: 4 }).map((_, i) => (
                                <div key={i} className="h-full w-full rounded-xl border-2 border-slate-200 bg-white/60 p-3 sm:p-4">
                                    <div className="flex items-center justify-between gap-2 sm:gap-3">
                                        <div className="h-6 w-10 animate-pulse rounded bg-slate-200/80 sm:h-8 sm:w-16" />
                                        <div className="size-5 shrink-0 animate-pulse rounded bg-slate-200/80 sm:size-6" />
                                    </div>
                                    <div className="mt-2 h-3 w-20 animate-pulse rounded bg-slate-200/80 sm:mt-3 sm:h-4 sm:w-32" />
                                </div>
                            ))}
                        </div>
                    ) : !data ? (
                        <div className="mt-3 flex flex-wrap items-center gap-3 py-4">
                            <p className="text-sm text-slate-600">
                                Action items unavailable.
                            </p>
                            <button
                                type="button"
                                onClick={() =>
                                    setRefreshToken((token) => token + 1)
                                }
                                className={`inline-flex min-h-11 items-center justify-center rounded-lg border border-[rgba(0,0,0,0.12)] px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 ${focusRing}`}
                            >
                                Retry
                            </button>
                        </div>
                    ) : (
                        <div data-testid="action-center-grid" className="mt-3 grid grid-cols-2 gap-2 min-[560px]:max-[639px]:grid-cols-4 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
                            {actionItems.map((item, index) => {
                                const Icon = item.icon
                                const colorStyles = 'bg-white border border-gray-200 text-slate-900 shadow-sm'
                                const iconStyles =
                                    index === 0
                                        ? 'bg-[#0066FF]/75 border-white/30'
                                        : index === 1
                                          ? 'bg-[#06b6d4]/75 border-white/30'
                                          : index === 2
                                            ? 'bg-[#5e17eb]/75 border-white/30'
                                            : 'bg-[#ff0072]/75 border-white/50'
                                return (
                                    <Link
                                        key={item.label}
                                        to={item.href}
                                        className={`flex h-full w-full flex-col justify-between rounded-xl p-3 transition-all duration-200 hover:shadow-xl hover:-translate-y-0.5 hover:scale-[1.02] sm:p-4 ${focusRing} ${colorStyles}`}
                                    >
                                        <div className="flex items-start justify-between gap-2 sm:gap-3">
                                            <div className="flex min-w-0 flex-col items-start">
                                                <span className="text-2xl font-bold font-jakarta-serif tabular-nums sm:text-3xl">
                                                    {numberFormatter.format(item.count)}
                                                </span>
                                                <p className="mt-2 text-[11px] leading-tight font-medium text-gray-700 sm:mt-3 sm:text-sm">
                                                    {item.label}
                                                </p>
                                            </div>
                                            <div className={`size-10 shrink-0 rounded-xl backdrop-blur-lg border shadow-md flex items-center justify-center text-white sm:size-12 sm:rounded-2xl ${iconStyles}`}>
                                                <Icon className="size-5 sm:size-6" aria-hidden="true" />
                                            </div>
                                        </div>
                                    </Link>
                                )
                            })}
                        </div>
                    )}
                </div>


                <AdminBento className="admin-bento--revenue" ariaBusy={loading}>


                    {loading ? (


                        <RevenueHeroSkeleton />


                    ) : (


                        <div className="flex h-full min-h-[280px] min-w-0 flex-col justify-between rounded-2xl bg-[#0066FF] px-7 py-7 text-white shadow-sm sm:px-8 sm:py-8">


                            <div className="flex items-center gap-1.5">
                                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/80">
                                    Revenue
                                </p>
                                <WarmTooltip
                                    content="Paid revenue this period."
                                    side="top"
                                    size="sm"
                                >
                                    <span className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm text-white/80 hover:text-white">
                                        <Info className="size-3.5" aria-hidden="true" />
                                        <span className="sr-only">About revenue</span>
                                    </span>
                                </WarmTooltip>
                            </div>
                            {data ? (
                                <WarmTooltip
                                    content="Open revenue report."
                                    side="bottom"
                                    size="sm"
                                >
                                    <span className="inline-flex max-w-full min-w-0 flex-wrap items-center gap-3 align-middle">
                                        <Link
                                            to={reportHref('revenue')}
                                            className="max-w-full rounded-sm font-jakarta-serif text-[clamp(1.75rem,10vw,3.75rem)] font-bold leading-none tracking-tight text-white tabular-nums whitespace-nowrap hover:text-white/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                                        >
                                            {money(metrics?.revenue ?? 0)}
                                        </Link>
                                        <RevenueWalletIcon />
                                    </span>
                                </WarmTooltip>


                            ) : (


                                <span className="inline-flex max-w-full min-w-0 flex-wrap items-center gap-3 align-middle">
                                    <span className="max-w-full font-jakarta-serif text-[clamp(1.75rem,10vw,3.75rem)] font-bold leading-none tracking-tight text-white tabular-nums whitespace-nowrap">
                                        —
                                    </span>
                                    <RevenueWalletIcon />
                                </span>


                            )}


                            {data && comparison?.revenue && (


                                <p


                                    className="font-jakarta-serif text-xs font-medium tabular-nums text-white/90"


                                >


                                    {comparison.revenue.percent !== null


                                        ? `${comparison.revenue.percent > 0 ? '+' : ''}${comparison.revenue.percent}%`


                                        : `${comparison.revenue.delta > 0 ? '+' : ''}${money(comparison.revenue.delta)}`}


                                    <span className="ml-1 text-white/70">


                                        vs prior period


                                    </span>


                                </p>


                            )}
                            <div className="mt-3">
                                <div className="flex justify-between text-[10px] text-white/80 mb-1">
                                    <span>Monthly goal progress</span>
                                    <span>70%</span>
                                </div>
                                <div className="h-2 bg-white/30 rounded-full overflow-hidden">
                                    <div className="h-full bg-white rounded-full" style={{width: '70%'}} />
                                </div>
                            </div>


                        </div>


                    )}



                    <AdminCard className="h-full min-w-0" padding={false}>


                        <div className="px-3 pb-4 pt-3 sm:px-5">


                            {loading ? (


                                <RevenueChartSkeleton />


                            ) : error ? (
                                <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                                    <p className="text-sm text-slate-600">
                                        Revenue trend unavailable.
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setRefreshToken((token) => token + 1)
                                        }
                                        className={`inline-flex min-h-11 items-center justify-center rounded-lg border border-[rgba(0,0,0,0.12)] px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 ${focusRing}`}
                                    >
                                        Retry
                                    </button>
                                </div>
                            ) : revenueChartPoints.length === 0 ? (


                                <AdminEmptyState


                                    icon={CreditCard}


                                    state="empty"


                                    heading="No revenue yet"


                                    subtitle="Paid bookings will appear here as payments are recorded."


                                    ctaLabel="Open revenue report"


                                    href="/reports?report=revenue"


                                />


                            ) : (


                                <>
                                    <ul
                                        className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1"
                                        aria-label="Revenue chart legend"
                                    >
                                        <li className="inline-flex items-center gap-2 text-[10px] text-slate-600">
                                            <span
                                                aria-hidden="true"
                                                className="w-4 border-t-2 border-solid border-[#006dfc]"
                                            />
                                            Revenue
                                        </li>
                                    </ul>
                                    <DashboardLineChart
                                        points={revenueChartPoints}
                                        series={revenueChartSeries}
                                        ariaLabel={revenueAriaLabel}
                                        formatValue={money}
                                        strokeWidth={2}
                                        selectedIndex={selectedRevenueIndex}
                                        onSelectPoint={selectRevenuePoint}
                                        axisLabel={
                                            isYearRange
                                                ? 'Monthly revenue (PHP)'
                                                : 'Daily revenue (PHP)'
                                        }
                                    />

                                    {!selectedRevenuePoint && (
                                        <p className="mt-2 text-center text-[11px] text-slate-500">
                                            {`The insight below summarizes the full chart. Select a ${
                                                isYearRange ? 'month' : 'day'
                                            } for a point-specific Ollama explanation.`}
                                        </p>
                                    )}

                                    {selectedRevenuePoint && (
                                        <div
                                            aria-live="polite"
                                            className="mt-3 rounded-xl border border-[rgba(0,0,0,0.08)] bg-slate-50/70 p-3"
                                        >
                                            <div className="flex items-start justify-between gap-3">
                                                <div>
                                                    <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                                        {isYearRange
                                                            ? 'Selected month'
                                                            : 'Selected day'}
                                                    </p>
                                                    <p className="mt-0.5 font-jakarta-serif text-sm font-semibold text-slate-900">
                                                        {isYearRange
                                                            ? selectedRevenuePoint.fullLabel ??
                                                              selectedRevenuePoint.label
                                                            : formatChartDate(
                                                                  selectedRevenuePoint.periodKey ??
                                                                      '',
                                                              )}
                                                    </p>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => selectRevenuePoint(null)}
                                                    aria-label={
                                                        isYearRange
                                                            ? 'Close month details'
                                                            : 'Close day details'
                                                    }
                                                    className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700 ${focusRing}`}
                                                >
                                                    <X className="size-4" aria-hidden="true" />
                                                </button>
                                            </div>
                                            <dl className="mt-3 grid grid-cols-3 gap-2">
                                                {[
                                                    {
                                                        label: 'Revenue',
                                                        value: money(
                                                            selectedRevenuePoint.values
                                                                .revenue ?? 0,
                                                        ),
                                                    },
                                                    {
                                                        label: 'Bookings',
                                                        value: numberFormatter.format(
                                                            selectedRevenuePoint.values
                                                                .bookings ?? 0,
                                                        ),
                                                    },
                                                    {
                                                        label: 'Visits',
                                                        value: numberFormatter.format(
                                                            selectedRevenuePoint.values
                                                                .visits ?? 0,
                                                        ),
                                                    },
                                                ].map((item) => (
                                                    <div
                                                        key={item.label}
                                                        className="rounded-lg bg-white px-2.5 py-2 shadow-[0_1px_2px_rgba(0,0,0,0.025)]"
                                                    >
                                                        <dt className="text-[10px] font-medium text-slate-500">
                                                            {item.label}
                                                        </dt>
                                                        <dd className="mt-0.5 font-jakarta-serif text-sm font-semibold tabular-nums text-slate-900">
                                                            {item.value}
                                                        </dd>
                                                    </div>
                                                ))}
                                            </dl>
                                            {isYearRange &&
                                                selectedRevenuePoint.periodKey && (
                                                    <Link
                                                        to={`/reports?${new URLSearchParams({
                                                            report: 'revenue',
                                                            from: `${selectedRevenuePoint.periodKey}-01`,
                                                            to: monthEndDate(
                                                                selectedRevenuePoint.periodKey,
                                                            ),
                                                        }).toString()}`}
                                                        className={`mt-3 inline-flex min-h-11 items-center rounded-lg border border-[rgba(0,0,0,0.12)] px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 ${focusRing}`}
                                                    >
                                                        Open in Reports
                                                    </Link>
                                                )}
                                        </div>
                                    )}
                                    <DashboardGraphInsight
                                        insight={revenueInsightPresentation.insight}
                                        status={revenueInsightPresentation.status}
                                    />
                                </>
                            )}


                        </div>


                    </AdminCard>


                </AdminBento>

                {loading ? (
                    <KpiStripSkeleton className="border-b border-[rgba(0,0,0,0.06)] pb-4" />
                ) : (
                    <AdminStatStrip
                        stats={kpis.map((stat) => ({
                            label: stat.label,
                            value: stat.value,
                            delta: stat.delta
                                ? {
                                      value: stat.delta.delta,
                                      percent: stat.delta.percent,
                                  }
                                : undefined,
                            deltaDirection: stat.deltaDirection,
                            href: stat.href,
                            tooltip: stat.tooltip,
                        }))}
                        className="border-b border-[rgba(0,0,0,0.06)] pb-4"
                    />
                )}

                {error && (
                    <div
                        role="alert"
                        className="flex items-center gap-2 text-sm text-rose-700"
                    >
                        <CircleAlert className="size-4" aria-hidden="true" />
                        {error}
                    </div>
                )}


                <section aria-labelledby="forecast-title" className="space-y-4">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                        <div>
                            <div className="flex items-center gap-1.5">
                                <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                    Demand intelligence
                                </p>
                                <WarmTooltip
                                    content="Occupancy forecasts from booking history."
                                    side="top"
                                    size="sm"
                                >
                                    <span className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm text-slate-400 hover:text-slate-600">
                                        <Info className="size-3.5" aria-hidden="true" />
                                        <span className="sr-only">About demand intelligence</span>
                                    </span>
                                </WarmTooltip>
                            </div>
                            <h2
                                id="forecast-title"
                                className="mt-1 font-jakarta-serif text-2xl font-bold tracking-tight"
                            >
                                Occupancy forecast
                            </h2>
                            <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">
                                Forecast paid room-stay days and estimated occupancy,
                                with rolling validation against a weekday baseline.
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap gap-x-5 gap-y-2">
                        {[
                            {
                                label: 'Philippine holidays',
                                checked: includeHolidays,
                                onChange: setIncludeHolidays,
                            },
                            {
                                label: 'Weekend demand',
                                checked: includeWeekends,
                                onChange: setIncludeWeekends,
                            },
                        ].map((option) => (
                            <label
                                key={option.label}
                                className="inline-flex min-h-11 items-center gap-2 text-xs text-slate-700"
                            >
                                <input
                                    type="checkbox"
                                    checked={option.checked}
                                    onChange={(event) =>
                                        option.onChange(event.target.checked)
                                    }
                                    className="size-4 accent-[#006dfc]"
                                />
                                <WarmTooltip
                                    content={
                                        option.label === 'Philippine holidays'
                                            ? 'Include holidays in demand forecasts.'
                                            : 'Include weekends in demand forecasts.'
                                    }
                                    side="top"
                                    size="sm"
                                >
                                    <span>{option.label}</span>
                                </WarmTooltip>
                            </label>
                        ))}
                    </div>

                    <div className="border-b border-[rgba(0,0,0,0.06)] pb-3">
                        <WarmTooltip
                            content={
                                isAccuracy
                                    ? 'Compare actual vs predicted paid days.'
                                    : 'View forecast occupancy by day.'
                            }
                            side="bottom"
                            size="sm"
                        >
                            <span className="inline-flex max-w-full min-w-0">
                                <RubberSegment
                                    {...adminSegmentTheme}
                                    aria-label="Analysis view"
                                    items={[
                                        { value: 'accuracy', label: 'Accuracy' },
                                        { value: 'forecast', label: 'Outlook' },
                                    ]}
                                    value={analysisView}
                                    onChange={(value) =>
                                        setAnalysisView(value as AnalysisView)
                                    }
                                    size="sm"
                                    className="max-w-full"
                                />
                            </span>
                        </WarmTooltip>
                    </div>

                    <div
                        data-testid="forecast-chart-summary-layout"
                        className="grid grid-cols-1 gap-4"
                    >
                        <div className="min-w-0">
                            <AdminCard className="min-w-0 w-full rounded-2xl border border-[rgba(0,0,0,0.08)]">
                                <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                                    <div>
                                        <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                            {isAccuracy ? 'Backtest accuracy' : 'Predictive outlook'}
                                        </p>
                                        <h3 className="mt-1 font-jakarta-serif text-xl font-bold tracking-tight">
                                            {isAccuracy ? 'Actual vs predicted paid days' : 'Forecast occupancy'}
                                        </h3>
                                        <p className="mt-1 max-w-xl text-xs leading-5 text-slate-500">
                                            {isAccuracy
                                                ? 'Solid line: actual demand. Patterned lines: model forecasts. Select a point to inspect it.'
                                                : 'Forecast occupancy is estimated from paid stay-days and available capacity. Select a point for details.'}
                                        </p>
                                    </div>
                                    <div className="flex flex-wrap items-end gap-3">
                                        <div className="grid min-w-0 gap-1 text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                                            <WarmTooltip
                                                content={isAccuracy
                                                    ? 'Past days to compare results. Windows of 60 days or more require at least one year of training history.'
                                                    : 'Daily outlooks are available through 90 days; longer horizons use monthly planning projections.'}
                                                side="top"
                                                size="sm"
                                            >
                                                <span className="inline-flex items-center gap-1">
                                                    {isAccuracy ? 'Backtest window' : 'Forecast window'}
                                                    <Info className="size-3" aria-hidden="true" />
                                                </span>
                                            </WarmTooltip>
                                            <GlideSelect
                                                ariaLabel={isAccuracy ? 'Backtest window' : 'Forecast window'}
                                                value={isAccuracy ? String(backtestRange) : forecastPreset}
                                                onChange={(value) => {
                                                    if (isAccuracy) {
                                                        setBacktestRange(Number(value) as (typeof backtestRanges)[number]);
                                                    } else {
                                                        setForecastPreset(value as (typeof forecastPresets)[number]['value']);
                                                    }
                                                }}
                                                options={isAccuracy
                                                    ? backtestRanges.map((days) => ({ value: String(days), label: `Last ${days} days` }))
                                                    : forecastPresets.map(({ value, label }) => ({ value, label }))}
                                                showTags={false}
                                                size="md"
                                                menuWidth={160}
                                            />
                                        </div>
                                        {!isAccuracy && Number(forecastPreset) > 60 && Number(forecastPreset) <= 90 && (
                                            <div className="grid min-w-0 gap-1 text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                                                <span>Chart rollup</span>
                                                <GlideSelect
                                                    ariaLabel="Forecast chart rollup"
                                                    value={forecastRollup}
                                                    onChange={(value) =>
                                                        setForecastRollup(value as ForecastRollup)
                                                    }
                                                    options={[
                                                        { value: 'daily', label: 'Daily' },
                                                        { value: 'monthly', label: 'Monthly' },
                                                    ]}
                                                    showTags={false}
                                                    size="md"
                                                    menuWidth={160}
                                                />
                                            </div>
                                        )}
                                        {!isAccuracy && Number(forecastPreset) > 90 && (
                                            <span className="pb-2 text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                                                Monthly planning projection
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <div className="mt-4 space-y-3">
                                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                        <span className="w-fit rounded-full bg-slate-50 px-3 py-1.5 font-jakarta-serif text-[10px] font-medium capitalize text-slate-600">
                                            Forecast model: {modelLabel(demandForecast?.model ?? 'sarimax')}
                                        </span>
                                        {!isAccuracy && (
                                            <ul
                                                id={analysisChartLegendId}
                                                className="grid grid-cols-2 gap-x-3 gap-y-2 sm:flex sm:flex-wrap sm:justify-end sm:gap-x-4"
                                                aria-label="Chart legend"
                                            >
                                                {analysisChartSeries.map((series) => (
                                                    <li key={series.key} className="inline-flex min-w-0 items-center gap-2 text-[11px] text-slate-700">
                                                        <span aria-hidden="true" className="w-5 shrink-0 border-t-2" style={{ borderColor: series.color, borderTopStyle: series.strokeDasharray ? 'dashed' : 'solid', borderTopWidth: series.strokeWidth ?? 2 }} />
                                                        <span>{series.label}</span>
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                    </div>

                                    {isAccuracy && demandForecast?.accuracy && (
                                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                            <section
                                                aria-label="Mean absolute error comparison"
                                                className="min-w-0 rounded-xl border border-[rgba(0,0,0,0.06)] bg-slate-50/70 px-3 py-2.5"
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <h4 className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-600">
                                                        MAE
                                                    </h4>
                                                    <span className="text-[10px] text-slate-500">
                                                        Lower is better
                                                    </span>
                                                </div>
                                                <dl className="mt-2 grid grid-cols-2 gap-3">
                                                    <div className="min-w-0">
                                                        <dt className="text-[10px] text-slate-500">
                                                            SARIMAX
                                                        </dt>
                                                        <dd className="mt-0.5 font-jakarta-serif text-base font-semibold tabular-nums text-slate-900">
                                                            {accuracyFormatter.format(demandForecast.accuracy.mae)}
                                                        </dd>
                                                    </div>
                                                    <div className="min-w-0">
                                                        <dt className="text-[10px] text-slate-500">
                                                            Weekday baseline
                                                        </dt>
                                                        <dd className="mt-0.5 font-jakarta-serif text-base font-semibold tabular-nums text-slate-900">
                                                            {accuracyFormatter.format(demandForecast.accuracy.baseline_mae)}
                                                        </dd>
                                                    </div>
                                                </dl>
                                            </section>

                                            <section
                                                aria-label="Percentage error comparison"
                                                className="min-w-0 rounded-xl border border-[rgba(0,0,0,0.06)] bg-slate-50/70 px-3 py-2.5"
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <h4 className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-600">
                                                        WAPE
                                                    </h4>
                                                    <span className="text-[10px] text-slate-500">
                                                        Lower is better
                                                    </span>
                                                </div>
                                                <dl className="mt-2 grid grid-cols-2 gap-3">
                                                    <div className="min-w-0">
                                                        <dt className="text-[10px] text-slate-500">
                                                            SARIMAX
                                                        </dt>
                                                        <dd className="mt-0.5 font-jakarta-serif text-base font-semibold tabular-nums text-slate-900">
                                                            {demandForecast.accuracy.wape != null
                                                                ? formatPercent(demandForecast.accuracy.wape)
                                                                : '—'}
                                                        </dd>
                                                    </div>
                                                    <div className="min-w-0">
                                                        <dt className="text-[10px] text-slate-500">
                                                            Weekday baseline
                                                        </dt>
                                                        <dd className="mt-0.5 font-jakarta-serif text-base font-semibold tabular-nums text-slate-900">
                                                            {demandForecast.accuracy.baseline_wape != null
                                                                ? formatPercent(demandForecast.accuracy.baseline_wape)
                                                                : '—'}
                                                        </dd>
                                                    </div>
                                                </dl>
                                                {demandForecast.accuracy.mape !== null && (
                                                    <p className="mt-2 text-[10px] text-slate-500">
                                                        SARIMAX MAPE {formatPercent(demandForecast.accuracy.mape)}
                                                    </p>
                                                )}
                                            </section>

                                            <section
                                                aria-label="Rolling validation windows"
                                                className="min-w-0 rounded-xl border border-[rgba(0,0,0,0.06)] bg-slate-50/70 px-3 py-2.5"
                                            >
                                                <h4 className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-600">
                                                    Rolling windows
                                                </h4>
                                                <p className="mt-1 font-jakarta-serif text-base font-semibold tabular-nums text-slate-900">
                                                    {demandForecast.accuracy.folds}
                                                </p>
                                                <p className="text-[10px] text-slate-500">
                                                    {demandForecast.accuracy.window_days}-day validation folds
                                                </p>
                                            </section>
                                        </div>
                                    )}

                                    {isAccuracy && (
                                        <ul
                                            id={analysisChartLegendId}
                                            className="grid grid-cols-2 gap-x-3 gap-y-2 sm:flex sm:flex-wrap sm:gap-x-4"
                                            aria-label="Chart legend"
                                        >
                                            {analysisChartSeries.map((series) => (
                                                <li key={series.key} className="inline-flex min-w-0 items-center gap-2 text-[11px] text-slate-700">
                                                    <span aria-hidden="true" className="w-5 shrink-0 border-t-2" style={{ borderColor: series.color, borderTopStyle: series.strokeDasharray ? 'dashed' : 'solid', borderTopWidth: series.strokeWidth ?? 2 }} />
                                                    <span>{series.label}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>

                                {analysisPending && isAccuracy && !forecastPending ? (
                                    <p
                                        role="status"
                                        className="flex min-h-48 items-center justify-center py-16 text-center text-sm text-slate-500"
                                    >
                                        Forecast is ready. Rolling accuracy validation is still running.
                                    </p>
                                ) : analysisPending ? (
                                    <AnalysisChartSkeleton />
                                ) : error ? (
                                    <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
                                        <p className="text-sm text-slate-600">{isAccuracy ? 'Model accuracy unavailable.' : 'Occupancy forecast unavailable.'}</p>
                                        <button type="button" onClick={() => setRefreshToken((token) => token + 1)} className={`inline-flex min-h-11 items-center justify-center rounded-lg border border-[rgba(0,0,0,0.12)] px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 ${focusRing}`}>Retry</button>
                                    </div>
                                ) : (forecastFailure || accuracyFailure) &&
                                  isAccuracy &&
                                  !demandForecast?.accuracy ? (
                                    <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
                                        <p role="status" className="text-sm text-slate-600">
                                            {accuracyFailure || 'Model accuracy is unavailable; the fallback forecast remains available.'}
                                        </p>
                                        <button type="button" onClick={() => setRefreshToken((token) => token + 1)} className={`inline-flex min-h-11 items-center justify-center rounded-lg border border-[rgba(0,0,0,0.12)] px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 ${focusRing}`}>Retry</button>
                                    </div>
                                ) : isAccuracy && accuracyChartPoints.length === 0 ? (
                                    <p className="py-16 text-center text-sm text-slate-500">Not enough stay history to compare a forecast with actual results yet.</p>
                                ) : !isAccuracy && occupancyPoints.length === 0 ? (
                                    <p className="py-16 text-center text-sm text-slate-500">Occupancy projections are unavailable for this forecast window.</p>
                                ) : (
                                    <div className="mt-4">
                                        <DashboardLineChart
                                            points={analysisChartPoints}
                                            series={analysisChartSeries}
                                            ariaLabel={isAccuracy ? `Actual paid stay-days, SARIMAX forecast, and weekday seasonal baseline for the latest holdout; metrics aggregate over ${demandForecast?.accuracy?.folds ?? 0} rolling windows` : `${useMonthlyRollup ? 'Monthly average' : 'Daily'} forecast occupancy over the next ${forecastPreset} days`}
                                            formatValue={isAccuracy ? undefined : formatPercent}
                                            axisLabel={
                                                isAccuracy ? 'Paid stay-days' : 'Occupancy (%)'
                                            }
                                            maxValue={isAccuracy ? undefined : 100}
                                            legendId={analysisChartLegendId}
                                            strokeWidth={2.5}
                                            selectedIndex={selectedAnalysisIndex}
                                            onSelectPoint={selectAnalysisPoint}
                                            height={320}
                                            compactHeight={240}
                                        />
                                    </div>
                                )}
                                {!forecastPending && !error && demandForecast && (
                                    <p className="mt-2 text-center text-[11px] text-slate-500">
                                        {selectedAnalysisIndex === null
                                            ? 'Select a point for a point-specific Ollama explanation.'
                                            : 'Select the point again or click the chart background to return to the overall summary.'}
                                    </p>
                                )}
                                {!forecastPending && !error && demandForecast && (
                                    <DashboardGraphInsight
                                        insight={analysisGraphInsight.insight}
                                        status={analysisGraphInsight.status}
                                    />
                                )}
                            </AdminCard>
                        </div>
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                                <div>
                                    <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">Forecast summary</p>
                                    <h3 className="mt-1 font-jakarta-serif text-lg font-bold tracking-tight">Demand outlook</h3>
                                    <p className="mt-1 text-xs leading-5 text-slate-500">
                                        {demandForecast?.forecast_window ? `${demandForecast.forecast_window.start} to ${demandForecast.forecast_window.end}` : 'Expected demand for the selected window.'}
                                    </p>
                                </div>
                                <span className="font-jakarta-serif text-xs tabular-nums text-slate-500">
                                    {useMonthlyRollup
                                        ? `${demandForecast?.monthly_forecast.length ?? 0} months`
                                        : `${demandForecast?.forecast.length ?? 0} days`}
                                </span>
                            </div>
                            {forecastFailure && !loading && (
                                <p role="status" className="mt-3 text-xs text-amber-700">
                                    Full forecast unavailable; showing fallback results. {forecastFailure}
                                    <button
                                        type="button"
                                        onClick={() => setRefreshToken((token) => token + 1)}
                                        className="ml-2 min-h-11 font-semibold underline underline-offset-2"
                                    >
                                        Retry
                                    </button>
                                </p>
                            )}
                            {forecastPending ? (
                                <ForecastSummarySkeleton />
                            ) : error ? (
                                <div className="flex flex-wrap items-center gap-3 py-8">
                                    <p className="text-sm text-slate-600">Forecast summary unavailable.</p>
                                    <button type="button" onClick={() => setRefreshToken((token) => token + 1)} className={`inline-flex min-h-11 items-center justify-center rounded-lg border border-[rgba(0,0,0,0.12)] px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 ${focusRing}`}>Retry</button>
                                </div>
                            ) : !demandForecast || demandForecast.forecast.length === 0 ? (
                                <p className="py-8 text-sm text-slate-500">No forecast data is available for this window.</p>
                            ) : (
                                <>
                                    <div className="mt-3 grid grid-cols-2 gap-3 xl:grid-cols-4">
                                        <div className="min-w-0 rounded-xl border border-[rgba(0,0,0,0.08)] bg-white p-3 shadow-sm">
                                            <div className="flex items-start justify-between gap-2"><p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">Average occupancy</p><span className="shrink-0 rounded-lg bg-blue-50 p-1.5 text-blue-600"><BedDouble className="size-4" /></span></div>
                                            <p className="mt-1.5 font-jakarta-serif text-2xl font-bold tracking-tight text-slate-900">{formatPercent(demandForecast.average_forecast_occupancy)}</p>
                                            <p className="mt-1 text-[11px] text-slate-500">Across the selected forecast window.</p>
                                        </div>
                                        <div className="min-w-0 rounded-xl border border-[rgba(0,0,0,0.08)] bg-white p-3 shadow-sm">
                                            <div className="flex items-start justify-between gap-2"><p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">Expected paid days</p><span className="shrink-0 rounded-lg bg-blue-50 p-1.5 text-blue-600"><CalendarCheck className="size-4" /></span></div>
                                            <p className="mt-1.5 font-jakarta-serif text-2xl font-bold tracking-tight text-slate-900">{numberFormatter.format(demandForecast.expected_room_nights)}</p>
                                            <p className="mt-1 text-[11px] text-slate-500">Total paid 22-hour stays projected.</p>
                                        </div>
                                        <div className="min-w-0 rounded-xl border border-[rgba(0,0,0,0.08)] bg-white p-3 shadow-sm">
                                            <div className="flex items-start justify-between gap-2"><p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">Peak day</p><span className="shrink-0 rounded-lg bg-blue-50 p-1.5 text-blue-600"><TrendingUp className="size-4" /></span></div>
                                            <p className="mt-1.5 font-jakarta-serif text-2xl font-bold tracking-tight text-slate-900">{demandForecast.peak_day?.label ?? '—'}</p>
                                            <p className="mt-1 text-[11px] text-slate-500">{demandForecast.peak_day ? `${formatPercent(demandForecast.peak_day.expected_occupancy)} projected occupancy` : 'No peak day projected.'}</p>
                                        </div>
                                        <div className="min-w-0 rounded-xl border border-[rgba(0,0,0,0.08)] bg-white p-3 shadow-sm">
                                            <div className="flex items-start justify-between gap-2"><p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">Holiday dates</p><span className="shrink-0 rounded-lg bg-blue-50 p-1.5 text-blue-600"><Sun className="size-4" /></span></div>
                                            <p className="mt-1.5 font-jakarta-serif text-2xl font-bold tracking-tight text-slate-900">{demandForecast.holiday_days}</p>
                                            <p className="mt-1 text-[11px] text-slate-500">
                                                Holidays and {demandForecast.long_weekend_days} long-weekend days.
                                            </p>
                                        </div>
                                    </div>
                                    <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2" aria-label="Forecast factors">
                                        {demandForecast.factors.map((factor) => (
                                            <li key={factor.key}>
                                                <WarmTooltip content={factor.impact} side="top" size="sm">
                                                    <span className="text-[10px] text-slate-600 underline decoration-dotted underline-offset-4">{factor.label}</span>
                                                </WarmTooltip>
                                            </li>
                                        ))}
                                    </ul>
                                </>
                            )}
                        </div>
                    </div>
                </section>
                {priceAdjustmentNotice && (
                    <p role="status" className="text-sm text-emerald-700">
                        {priceAdjustmentNotice}
                    </p>
                )}

                                <section className="rounded-2xl bg-transparent p-0">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                            <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                Suggested actions
                            </p>
                            <h3 className="mt-1 font-jakarta-serif text-xl font-bold tracking-tight">
                                Price recommendations
                            </h3>
                            <p className="mt-1 text-xs leading-5 text-slate-500">
                                Increases are at least ₱500; no price changes without confirmation.
                            </p>
                        </div>
                        <span className="font-jakarta-serif text-xs tabular-nums text-slate-500">
                            {recommendations.length} offers
                        </span>
                    </div>
                    {forecastPending ? (
                        <RecommendationsSkeleton />
                    ) : error ? (
                        <div className="flex flex-wrap items-center gap-3 py-8">
                            <p className="text-sm text-slate-600">
                                Recommendations unavailable.
                            </p>
                            <button
                                type="button"
                                onClick={() =>
                                    setRefreshToken((token) => token + 1)
                                }
                                className={`inline-flex min-h-11 items-center justify-center rounded-lg border border-[rgba(0,0,0,0.12)] px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 ${focusRing}`}
                            >
                                Retry
                            </button>
                        </div>
                    ) : recommendations.length === 0 ? (
                        <p className="py-8 text-sm text-slate-500">
                            No active offers are available to price.
                        </p>
                    ) : (
                        <ul
                            aria-label="Room recommendations"
                            className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2"
                        >
                            {recommendations.map((recommendation) => (
                                <li
                                    key={recommendation.service_id}
                                    className="rounded-2xl bg-white border-[1.5px] border-blue-600 p-4 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all"
                                >
                                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                                        <p className="text-sm font-semibold text-slate-900">
                                            {recommendation.name}
                                        </p>
                                        <span
                                            className={`font-jakarta-serif text-[10px] font-medium uppercase tracking-wide ${recommendation.direction === 'increase'
                                                    ? 'text-emerald-700'
                                                    : recommendation.direction === 'decrease'
                                                        ? 'text-amber-700'
                                                        : 'text-slate-500'
                                                }`}
                                        >
                                            {recommendation.direction === 'hold'
                                                ? 'Hold'
                                                : `${recommendation.change_percent > 0 ? '+' : ''}${recommendation.change_percent}%`}
                                        </span>
                                    </div>
                                    <p className="mt-1 text-[11px] leading-5 text-slate-500">
                                        {recommendation.reasons.join(' · ')}
                                    </p>
                                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                                        <p className="font-jakarta-serif text-xs tabular-nums text-slate-800">
                                            {money(recommendation.current_price)}
                                            <span className="mx-1.5 text-slate-400">
                                                →
                                            </span>
                                            <strong>
                                                {money(recommendation.suggested_price)}
                                            </strong>
                                            <span className="ml-2 text-[9px] uppercase tracking-wide text-slate-500">
                                                {recommendation.confidence}{' '}
                                                confidence
                                            </span>
                                        </p>
                                        {recommendation.direction === 'hold' ? (
                                            <span className="text-[10px] text-slate-500">
                                                No adjustment suggested
                                            </span>
                                        ) : (
                                            <WarmTooltip
                                                content="Review before applying to new bookings."
                                                side="top"
                                                size="sm"
                                            >
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setPriceAdjustmentError('')
                                                        setSelectedPriceRecommendation(
                                                            recommendation,
                                                        )
                                                    }}
                                                    className={`inline-flex min-h-11 items-center rounded-lg px-3 text-xs font-semibold text-[#006dfc] hover:bg-slate-50 ${focusRing}`}
                                                >
                                                    Review adjustment
                                                </button>
                                            </WarmTooltip>
                                        )}
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>

                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    <AdminCard>
                        <div className="flex items-center gap-1.5">
                            <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                Revenue mix
                            </p>
                            <WarmTooltip
                                content="Top services by revenue. Click to manage."
                                side="top"
                                size="sm"
                            >
                                <span className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm text-slate-400 hover:text-slate-600">
                                    <Info className="size-3.5" aria-hidden="true" />
                                    <span className="sr-only">About revenue by service</span>
                                </span>
                            </WarmTooltip>
                        </div>
                        <h2 className="mt-1 font-jakarta-serif text-xl font-bold tracking-tight">
                            By service
                        </h2>
                        {loading ? (
                            <ServiceRevenueSkeleton />
                        ) : error ? (
                            <div className="mt-4 flex flex-wrap items-center gap-3 py-4">
                                <p className="text-sm text-slate-600">
                                    Service revenue unavailable.
                                </p>
                                <button
                                    type="button"
                                    onClick={() => setRefreshToken((token) => token + 1)}
                                    className={`inline-flex min-h-11 items-center justify-center rounded-lg border border-[rgba(0,0,0,0.12)] px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 ${focusRing}`}
                                >
                                    Retry
                                </button>
                            </div>
                        ) : (
                            <>
                                {data?.top_services.length ? (
                                    <ol className="mt-4 divide-y divide-[rgba(0,0,0,0.06)]">
                                        {data.top_services.map((service) => (
                                            <li key={service.service_id}>
                                                <Link
                                                    to={`/websiteManager?search=${encodeURIComponent(service.name)}`}
                                                    className={`flex min-h-12 items-center gap-3 py-2 ${focusRing}`}
                                                >
                                                    <span className="min-w-0 flex-1 truncate text-sm font-medium">
                                                        {service.name}
                                                    </span>
                                                    <span className="font-jakarta-serif text-xs tabular-nums text-slate-500">
                                                        {service.bookings} bookings
                                                    </span>
                                                    <span className="font-jakarta-serif text-xs tabular-nums">
                                                        {money(service.revenue)}
                                                    </span>
                                                </Link>
                                            </li>
                                        ))}
                                    </ol>
                                ) : (
                                    <p className="mt-4 py-4 text-sm text-slate-500">
                                        No service revenue in this period.
                                    </p>
                                )}
                                {revenueMixReport && (
                                    <DashboardReport
                                        label="Revenue mix report"
                                        sections={revenueMixReport}
                                    />
                                )}
                            </>
                        )}
                    </AdminCard>

                    <AdminCard>
                        <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                            Conversion
                        </p>
                        <h2 className="mt-1 font-jakarta-serif text-xl font-bold tracking-tight">
                            Booking funnel
                        </h2>
                        <p className="mt-1 text-xs leading-5 text-slate-500">
                            Visitors → booking starts → paid reservations
                        </p>
                        {loading ? (
                            <FunnelSkeleton />
                        ) : error ? (
                            <div className="flex flex-wrap items-center gap-3 py-8">
                                <p className="text-sm text-slate-600">
                                    Funnel data unavailable.
                                </p>
                                <button
                                    type="button"
                                    onClick={() => setRefreshToken((token) => token + 1)}
                                    className={`inline-flex min-h-11 items-center justify-center rounded-lg border border-[rgba(0,0,0,0.12)] px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 ${focusRing}`}
                                >
                                    Retry
                                </button>
                            </div>
                        ) : funnelSteps.every((step) => step.count === 0) ? (
                            <p className="py-8 text-sm text-slate-500">
                                No visitor or booking activity in this period.
                            </p>
                        ) : (
                            <>
                                <ol className="mt-5 space-y-4" aria-label="Visitor to paid booking funnel">
                                    {funnelSteps.map((step) => {
                                        const firstCount = funnelSteps[0]?.count ?? 0;
                                        const width = firstCount > 0
                                            ? Math.max(step.count > 0 ? 2 : 0, Math.min(100, (step.count / firstCount) * 100))
                                            : 0;
                                        return (
                                            <li key={step.key}>
                                                <div className="flex items-baseline justify-between gap-3">
                                                    <span className="text-xs font-medium text-slate-700">{step.label}</span>
                                                    <span className="font-jakarta-serif text-xs font-semibold tabular-nums text-slate-900">{numberFormatter.format(step.count)}</span>
                                                </div>
                                                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={`${step.label}: ${width.toFixed(1)}% of visitors`}>
                                                    <div className="h-full rounded-full bg-[#006dfc]" style={{ width: `${width}%` }} />
                                                </div>
                                                {step.dropoff !== null && step.dropoff_rate !== null && (
                                                    <p className="mt-1 text-[10px] text-slate-500">{numberFormatter.format(step.dropoff)} dropped off · {formatPercent(step.dropoff_rate)}</p>
                                                )}
                                            </li>
                                        );
                                    })}
                                </ol>
                                <p className="mt-4 border-t border-[rgba(0,0,0,0.06)] pt-3 text-[10px] leading-5 text-slate-500">
                                    Stage totals are period counts, not a user-level cohort. {numberFormatter.format(data?.funnel.dropoff_total ?? 0)} total stage drop-offs.
                                </p>
                            </>
                        )}
                    </AdminCard>
                </div>

                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    <AdminCard>
                        <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                            Stay performance
                        </p>
                        <h2 className="mt-1 font-jakarta-serif text-xl font-bold tracking-tight">
                            Occupancy and yield
                        </h2>
                        {loading ? (
                            <OccupancyStatsSkeleton />
                        ) : (
                            <>
                                <AdminStatStrip
                                    className="mt-3 gap-x-5"
                                    stats={[
                                        { label: 'Occupancy', value: data ? data.operational.occupancy + '%' : '-', tooltip: 'Share of room-nights booked.' },
                                        { label: 'ADR', value: data ? money(data.operational.adr) : '-', tooltip: 'Average revenue per sold room-night.' },
                                        { label: 'RevPAR', value: data ? money(data.operational.revpar) : '-', tooltip: 'Revenue per available room-night.' },
                                    ]}
                                />
                                <div className="mt-3 border-t border-[rgba(0,0,0,0.06)] pt-3">
                                    <WarmTooltip content="Value of confirmed bookings in the next 30 days." side="top" size="sm">
                                        <p className="inline-flex items-center gap-1 text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                            Booked next 30 days
                                            <Info className="size-3" aria-hidden="true" />
                                        </p>
                                    </WarmTooltip>
                                    <p className="mt-1 font-jakarta-serif text-lg font-semibold tabular-nums">
                                        {data ? money(data.operational.booked_forward_revenue) : '—'}
                                    </p>
                                    <p className="mt-1 text-xs leading-5 text-slate-500">
                                        Confirmed reservations already on the books; not a predictive estimate.
                                    </p>
                                </div>
                                {occupancyYieldReport && (
                                    <DashboardReport
                                        label="Occupancy and yield report"
                                        sections={occupancyYieldReport}
                                    />
                                )}
                            </>
                        )}
                    </AdminCard>

                    <AdminCard>
                        <div className="flex items-center gap-1.5">
                            <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                Weekly pattern
                            </p>
                            <WarmTooltip content="Revenue by day of week." side="top" size="sm">
                                <span className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm text-slate-400 hover:text-slate-600">
                                    <Info className="size-3.5" aria-hidden="true" />
                                    <span className="sr-only">About revenue by day of week</span>
                                </span>
                            </WarmTooltip>
                        </div>
                        <h2 className="mt-1 font-jakarta-serif text-xl font-bold tracking-tight">
                            Revenue by day of week
                        </h2>
                        <div className="mt-4 space-y-3">
                            {loading && <WeekdaySkeleton />}
                            {!loading && error && (
                                <div className="flex flex-wrap items-center gap-3 py-4">
                                    <p className="text-sm text-slate-600">Weekday breakdown unavailable.</p>
                                    <button type="button" onClick={() => setRefreshToken((token) => token + 1)} className={`inline-flex min-h-11 items-center justify-center rounded-lg border border-[rgba(0,0,0,0.12)] px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 ${focusRing}`}>Retry</button>
                                </div>
                            )}
                            {!loading && !error && (data?.revenue_by_weekday ?? []).map((amount, index) => {
                                const labels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
                                const max = Math.max(1, ...(data?.revenue_by_weekday ?? []));
                                return (
                                    <div key={labels[index]} className="grid grid-cols-[2rem_1fr_auto] items-center gap-3">
                                        <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">{labels[index]}</span>
                                        <div className="h-1 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={`${labels[index]} revenue ${money(amount)}`}>
                                            <div className="h-full rounded-full bg-[#006dfc]" style={{ width: `${(amount / max) * 100}%` }} />
                                        </div>
                                        <span className="font-jakarta-serif text-xs tabular-nums">{money(amount)}</span>
                                    </div>
                                );
                            })}
                            {!loading && !error && data?.revenue_by_weekday.length === 0 && (
                                <p className="py-4 text-sm text-slate-500">No weekday breakdown available.</p>
                            )}
                        </div>
                    </AdminCard>
                </div>

                <AdminBento>
                    <AdminCard padding={false}>
                        <div className="px-5 pt-5">
                            <div className="flex items-center gap-1.5">
                                <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                    Reservations
                                </p>
                                <WarmTooltip
                                    content="Latest bookings. Click to view details."
                                    side="top"
                                    size="sm"
                                >
                                    <span className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm text-slate-400 hover:text-slate-600">
                                        <Info className="size-3.5" aria-hidden="true" />
                                        <span className="sr-only">About recent bookings</span>
                                    </span>
                                </WarmTooltip>
                            </div>
                            <h2 className="mt-1 font-jakarta-serif text-xl font-bold tracking-tight">
                                Recent bookings
                            </h2>
                            <WarmTooltip
                                content="Open full bookings report."
                                side="bottom"
                                size="sm"
                            >
                                <Link
                                    to="/reports?report=bookings"
                                    className={`mt-2 inline-flex min-h-11 items-center text-xs font-semibold text-[#006dfc] ${focusRing}`}
                                >
                                    View bookings report
                                </Link>
                            </WarmTooltip>
                        </div>
                        <div className="px-5 pb-4 pt-2">
                            {loading ? (
                                <RecentBookingsSkeleton />
                            ) : error ? (
                                <div className="flex flex-wrap items-center gap-3 py-6">
                                    <p className="text-sm text-slate-600">
                                        Recent bookings unavailable.
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setRefreshToken((token) => token + 1)
                                        }
                                        className={`inline-flex min-h-11 items-center justify-center rounded-lg border border-[rgba(0,0,0,0.12)] px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 ${focusRing}`}
                                    >
                                        Retry
                                    </button>
                                </div>
                            ) : bookings.length === 0 ? (
                                <AdminEmptyState
                                    icon={CalendarClock}
                                    state="empty"
                                    heading="No bookings yet"
                                    subtitle="New reservations will appear here as guests book."
                                    ctaLabel="Open bookings report"
                                    href="/reports?report=bookings"
                                />
                            ) : (
                                <>
                                    <div className="hidden sm:block">
                                        <AdminTable
                                            label="Recent bookings"
                                            columns={bookingColumns}
                                            rows={visibleBookings}
                                            rowKey={(booking) => booking.reference}
                                        />
                                    </div>
                                    <ul className="divide-y divide-[rgba(0,0,0,0.06)] sm:hidden">
                                        {visibleBookings.map((booking) => (
                                            <li key={booking.reference} className="py-2">
                                                <Link
                                                    to={`/reports?report=bookings&search=${encodeURIComponent(booking.reference)}`}
                                                    className={`flex min-h-11 items-center gap-3 rounded-sm ${focusRing}`}
                                                >
                                                    <span className="min-w-0 flex-1">
                                                        <span className="block truncate text-sm font-medium">{booking.guest}</span>
                                                        <span className="font-jakarta-serif text-[10px] tabular-nums text-slate-500">{booking.reference}</span>
                                                    </span>
                                                    <span className="font-jakarta-serif text-xs tabular-nums">{money(booking.total)}</span>
                                                </Link>
                                            </li>
                                        ))}
                                    </ul>
                                    {bookings.length > 5 && (
                                        <div className="mt-3 flex justify-center border-t border-[rgba(0,0,0,0.06)] pt-2">
                                            <button
                                                type="button"
                                                aria-expanded={showAllBookings}
                                                onClick={() =>
                                                    setShowAllBookings(
                                                        (showAll) => !showAll,
                                                    )
                                                }
                                                className={`inline-flex min-h-11 items-center rounded-sm px-3 text-xs font-semibold text-[#006dfc] hover:bg-slate-50 ${focusRing}`}
                                            >
                                                {showAllBookings
                                                    ? 'Show fewer'
                                                    : `Show more (${bookings.length - visibleBookings.length})`}
                                            </button>
                                        </div>
                                    )}
                                </>
                            )}
                        </div>
                    </AdminCard>
                </AdminBento>
            </div>
            {selectedPriceRecommendation && (
                <ConfirmDialog
                    title={`Adjust ${selectedPriceRecommendation.name} base price?`}
                    description={`Change the base price from ${money(selectedPriceRecommendation.current_price)} to ${money(selectedPriceRecommendation.suggested_price)} (${selectedPriceRecommendation.change_percent > 0 ? '+' : ''}${selectedPriceRecommendation.change_percent}%). This only affects new reservations; existing bookings remain unchanged. The update will not be made unless you confirm.`}
                    confirmLabel="Confirm price update"
                    loadingLabel="Saving price…"
                    confirmVariant="primary"
                    loading={priceAdjustmentLoading}
                    error={priceAdjustmentError}
                    onCancel={closePriceAdjustment}
                    onConfirm={() => void confirmPriceAdjustment()}
                />
            )}
        </main>
    )
}

export default Dashboard
