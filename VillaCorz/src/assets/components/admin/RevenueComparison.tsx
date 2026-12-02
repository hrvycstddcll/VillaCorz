import { useEffect, useMemo, useRef, useState } from 'react'
import { LoaderCircle, Sparkles, TrendingDown, TrendingUp } from 'lucide-react'
import { sendAssistantMessage } from '../../../services/assistantService'
import { getRevenueComparison } from '../../../services/dashboardService'
import type {
    RevenueComparisonResponse,
} from '../../../services/types'
import { money } from '../../../lib/format'
import AdminCard from './AdminCard'
import DashboardLineChart, {
    type DashboardChartPoint,
    type DashboardChartSeries,
} from './DashboardLineChart'
import AssistantRichText from '../ui/AssistantRichText'

type DatePeriod = {
    from: string
    to: string
}

type PeriodPair = {
    current: DatePeriod
    previous: DatePeriod
}

type ComparisonState = {
    draft: PeriodPair
    applied: PeriodPair
    requestVersion: number
}

const dayMilliseconds = 24 * 60 * 60 * 1000
const focusRing =
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc]'
const dateFormatter = new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium',
    timeZone: 'Asia/Manila',
})
const numberFormatter = new Intl.NumberFormat('en-PH')
const presets = [7, 30, 90] as const

const todayValue = () => {
    const now = new Date()
    return new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
        .toISOString()
        .slice(0, 10)
}

const shiftDate = (value: string, days: number) => {
    const timestamp = Date.parse(`${value}T00:00:00Z`)
    if (!Number.isFinite(timestamp)) return ''
    return new Date(timestamp + days * dayMilliseconds).toISOString().slice(0, 10)
}

const daysInPeriod = ({ from, to }: DatePeriod) => {
    const start = Date.parse(`${from}T00:00:00Z`)
    const end = Date.parse(`${to}T00:00:00Z`)
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return 0
    return Math.floor((end - start) / dayMilliseconds) + 1
}

const makePeriodPair = (days: number, endDate = todayValue()): PeriodPair => {
    const currentFrom = shiftDate(endDate, 1 - days)
    const previousTo = shiftDate(currentFrom, -1)

    return {
        current: { from: currentFrom, to: endDate },
        previous: {
            from: shiftDate(previousTo, 1 - days),
            to: previousTo,
        },
    }
}

const formatDate = (value: string) => {
    const timestamp = Date.parse(`${value}T12:00:00Z`)
    return Number.isFinite(timestamp)
        ? dateFormatter.format(new Date(timestamp))
        : value
}

const formatPeriod = ({ from, to }: DatePeriod) =>
    `${formatDate(from)} – ${formatDate(to)}`

const isSamePeriodPair = (left: PeriodPair, right: PeriodPair) =>
    left.current.from === right.current.from &&
    left.current.to === right.current.to &&
    left.previous.from === right.previous.from &&
    left.previous.to === right.previous.to

const isMatchingPeriodPair = ({ current, previous }: PeriodPair) => {
    const currentDays = daysInPeriod(current)
    return currentDays > 0 && currentDays <= 366 && currentDays === daysInPeriod(previous)
}

const signedPercent = (current: number, previous: number) => {
    if (previous === 0) return current > 0 ? null : 0
    return ((current - previous) / Math.abs(previous)) * 100
}

const seriesForChart = (
    data: RevenueComparisonResponse,
): DashboardChartPoint[] =>
    data.current.series.map((point, index) => {
        const previousPoint = data.previous.series[index]
        return {
            label: numberFormatter.format(index + 1),
            fullLabel: `Day ${index + 1} · ${formatDate(point.date)} vs ${formatDate(previousPoint.date)}`,
            values: {
                current: point.revenue,
                previous: previousPoint.revenue,
            },
        }
    })

const chartSeries = (
    currentPeriod: DatePeriod,
    previousPeriod: DatePeriod,
): DashboardChartSeries[] => [
    {
        key: 'current',
        label: `Period A · ${formatPeriod(currentPeriod)}`,
        color: '#006dfc',
        strokeWidth: 2,
    },
    {
        key: 'previous',
        label: `Period B · ${formatPeriod(previousPeriod)}`,
        color: '#94a3b8',
        strokeDasharray: '5 5',
    },
]

const PeriodFields = ({
    label,
    period,
    onChange,
}: {
    label: string
    period: DatePeriod
    onChange: (field: keyof DatePeriod, value: string) => void
}) => (
    <fieldset className="min-w-0">
        <legend className="mb-2 text-xs font-semibold text-slate-800">{label}</legend>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(['from', 'to'] as const).map((field) => (
                <label key={field} className="min-w-0">
                    <span className="mb-1 block text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                        {field}
                    </span>
                    <input
                        type="date"
                        aria-label={`${label} ${field}`}
                        value={period[field]}
                        min={field === 'to' ? period.from : undefined}
                        max={field === 'from' ? period.to : undefined}
                        onChange={(event) => onChange(field, event.target.value)}
                        className={`h-11 w-full min-w-0 rounded-xl border border-[rgba(0,0,0,0.1)] bg-white px-3 text-sm tabular-nums outline-none focus:border-[#0066FF] focus:ring-2 focus:ring-[#0066FF]/20 ${focusRing}`}
                    />
                </label>
            ))}
        </div>
    </fieldset>
)

const RevenueComparison = () => {
    const [state, setState] = useState<ComparisonState>(() => {
        const periods = makePeriodPair(30)
        return { draft: periods, applied: periods, requestVersion: 0 }
    })
    const [data, setData] = useState<RevenueComparisonResponse | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [retryVersion, setRetryVersion] = useState(0)
    const [aiDescription, setAiDescription] = useState('')
    const [aiError, setAiError] = useState('')
    const [aiLoading, setAiLoading] = useState(false)
    const aiRun = useRef(0)
    const { draft, applied, requestVersion } = state
    const currentDays = daysInPeriod(draft.current)
    const previousDays = daysInPeriod(draft.previous)
    const canCompare = isMatchingPeriodPair(draft)

    const points = useMemo(() => (data ? seriesForChart(data) : []), [data])
    const series = chartSeries(applied.current, applied.previous)

    useEffect(() => {
        const controller = new AbortController()
        let active = true
        aiRun.current += 1

        getRevenueComparison(
            {
                current_from: applied.current.from,
                current_to: applied.current.to,
                previous_from: applied.previous.from,
                previous_to: applied.previous.to,
            },
            controller.signal,
        )
            .then((response) => {
                if (active) setData(response.data.data)
            })
            .catch(() => {
                if (active && !controller.signal.aborted) {
                    setError('Unable to load paid revenue for these dates. Please retry.')
                }
            })
            .finally(() => {
                if (active) setLoading(false)
            })

        return () => {
            active = false
            controller.abort()
        }
    }, [applied, requestVersion, retryVersion])

    useEffect(
        () => () => {
            aiRun.current += 1
        },
        [],
    )

    const updateDraft = (
        period: keyof PeriodPair,
        field: keyof DatePeriod,
        value: string,
    ) => {
        setState((current) => ({
            ...current,
            draft: {
                ...current.draft,
                [period]: { ...current.draft[period], [field]: value },
            },
        }))
    }

    const prepareComparisonRequest = () => {
        aiRun.current += 1
        setData(null)
        setError('')
        setAiDescription('')
        setAiError('')
        setAiLoading(false)
        setLoading(true)
    }

    const applyPeriods = (periods: PeriodPair) => {
        prepareComparisonRequest()
        setState((current) => ({
            ...current,
            draft: periods,
            applied: periods,
            requestVersion: current.requestVersion + 1,
        }))
    }

    const applyDraft = () => {
        if (!canCompare) return
        prepareComparisonRequest()
        setState((current) => ({
            ...current,
            applied: current.draft,
            requestVersion: current.requestVersion + 1,
        }))
    }

    const retryComparison = () => {
        prepareComparisonRequest()
        setRetryVersion((version) => version + 1)
    }

    const generateDescription = async () => {
        if (!data || aiLoading) return
        const run = ++aiRun.current
        setAiLoading(true)
        setAiError('')
        setAiDescription('')

        try {
            const response = await sendAssistantMessage({
                message:
                    'Briefly compare the paid revenue in the main report window and selected_comparison. State both date windows, the revenue difference, and percentage change when it can be calculated. Do not infer causes, profit, or forecasts.',
                context: {
                    page: 'reports',
                    report: 'revenue',
                    from: applied.current.from,
                    to: applied.current.to,
                    comparison: {
                        from: applied.previous.from,
                        to: applied.previous.to,
                    },
                },
                history: [],
            })

            if (run === aiRun.current) {
                setAiDescription(response.data.data.answer)
            }
        } catch {
            if (run === aiRun.current) {
                setAiError('AI could not describe this comparison. Please try again.')
            }
        } finally {
            if (run === aiRun.current) setAiLoading(false)
        }
    }

    const currentRevenue = data?.current.revenue ?? 0
    const previousRevenue = data?.previous.revenue ?? 0
    const difference = currentRevenue - previousRevenue
    const percent = signedPercent(currentRevenue, previousRevenue)
    const differenceColor =
        difference > 0
            ? 'text-emerald-700'
            : difference < 0
              ? 'text-rose-700'
              : 'text-slate-700'
    const trendLabel =
        percent === null
            ? 'No prior paid revenue'
            : percent === 0
              ? 'No change'
              : `${percent > 0 ? '+' : ''}${percent.toFixed(1)}%`
    const validationMessage =
        currentDays === 0 || previousDays === 0
            ? 'Choose valid start and end dates for both periods.'
            : currentDays > 366 || previousDays > 366
              ? 'Each period can include up to 366 days.'
              : currentDays !== previousDays
                ? 'Both periods need the same number of days for an apples-to-apples comparison.'
                : ''

    return (
        <AdminCard className="min-w-0">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                    <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                        Paid transactions · PHP
                    </p>
                    <h2 className="mt-1 font-jakarta-serif text-xl font-bold tracking-tight text-slate-900">
                        Revenue comparison
                    </h2>
                    <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">
                        Compare paid revenue across two equal-length date windows. This is collected
                        revenue, not profit.
                    </p>
                </div>
                <div className="flex flex-wrap gap-2" aria-label="Comparison presets">
                    {presets.map((days) => {
                        const preset = makePeriodPair(days)
                        return (
                            <button
                                key={days}
                                type="button"
                                aria-pressed={isSamePeriodPair(draft, preset)}
                                onClick={() => applyPeriods(preset)}
                                className={`min-h-11 rounded-lg border px-3 text-xs font-semibold transition-colors ${focusRing} ${
                                    isSamePeriodPair(draft, preset)
                                        ? 'border-[#0066FF]/30 bg-[#0066FF]/5 text-[#0057c9]'
                                        : 'border-[rgba(0,0,0,0.08)] bg-white text-slate-600 hover:bg-slate-50'
                                }`}
                            >
                                {days} days
                            </button>
                        )
                    })}
                </div>
            </div>

            <div className="mt-5 grid min-w-0 grid-cols-1 gap-4 rounded-xl bg-slate-50/70 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end">
                <PeriodFields
                    label="Period A"
                    period={draft.current}
                    onChange={(field, value) => updateDraft('current', field, value)}
                />
                <PeriodFields
                    label="Period B"
                    period={draft.previous}
                    onChange={(field, value) => updateDraft('previous', field, value)}
                />
                <button
                    type="button"
                    onClick={applyDraft}
                    disabled={!canCompare || loading}
                    className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#0066FF] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0057c9] disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`}
                >
                    {loading && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
                    Compare
                </button>
                <p className="text-xs leading-5 text-slate-500 lg:col-span-3">
                    {validationMessage ||
                        `Each period contains ${numberFormatter.format(currentDays)} days. Choose matching windows for a fair trend comparison.`}
                </p>
            </div>

            {loading ? (
                <div role="status" className="flex min-h-64 items-center justify-center gap-2 text-sm text-slate-500">
                    <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                    Loading paid revenue…
                </div>
            ) : error ? (
                <div className="flex min-h-48 flex-col items-center justify-center gap-3 text-center">
                    <p role="alert" className="text-sm text-rose-700">{error}</p>
                    <button
                        type="button"
                        onClick={retryComparison}
                        className={`min-h-11 rounded-lg border border-[rgba(0,0,0,0.08)] px-4 text-sm font-semibold hover:bg-slate-50 ${focusRing}`}
                    >
                        Retry comparison
                    </button>
                </div>
            ) : data ? (
                <>
                    <div className="mt-6 grid grid-cols-1 gap-5 border-b border-[rgba(0,0,0,0.06)] pb-5 sm:grid-cols-3">
                        <PeriodMetric
                            label={`Period A · ${formatPeriod(applied.current)}`}
                            amount={data.current.revenue}
                            paidCount={data.current.paid_count}
                        />
                        <div className="sm:px-5 sm:text-center">
                            <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                Change
                            </p>
                            <div className={`mt-1 inline-flex items-center gap-1.5 font-mono text-2xl font-semibold tabular-nums ${differenceColor}`}>
                                {difference > 0 ? (
                                    <TrendingUp className="size-5" aria-hidden="true" />
                                ) : difference < 0 ? (
                                    <TrendingDown className="size-5" aria-hidden="true" />
                                ) : null}
                                <span>{trendLabel}</span>
                            </div>
                            <p className="mt-1 text-xs text-slate-500">
                                {percent === null
                                    ? 'Compared with zero paid revenue'
                                    : `${difference > 0 ? '+' : difference < 0 ? '−' : ''}${money(Math.abs(difference))} vs Period B`}
                            </p>
                        </div>
                        <PeriodMetric
                            label={`Period B · ${formatPeriod(applied.previous)}`}
                            amount={data.previous.revenue}
                            paidCount={data.previous.paid_count}
                        />
                    </div>

                    <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2" aria-label="Chart legend">
                        {series.map((item, index) => (
                            <span key={item.key} className="inline-flex min-h-8 items-center gap-2 text-xs text-slate-600">
                                <span
                                    aria-hidden="true"
                                    className={`w-5 border-t-2 ${index === 0 ? 'border-[#006dfc]' : 'border-dashed border-slate-400'}`}
                                />
                                {item.label}
                            </span>
                        ))}
                    </div>
                    <div className="mt-2 min-w-0">
                        <DashboardLineChart
                            points={points}
                            series={series}
                            ariaLabel="Daily paid revenue comparison between Period A and Period B"
                            axisLabel="Paid revenue (PHP)"
                            formatValue={money}
                            tickCount={5}
                            legendId="revenue-comparison-legend"
                            xTickFormatter={(_, index) =>
                                index === 0 || index === points.length - 1
                                    ? `Day ${index + 1}`
                                    : numberFormatter.format(index + 1)
                            }
                            height={280}
                            compactHeight={240}
                        />
                    </div>

                    <div className="mt-5 rounded-xl bg-slate-50/80 p-4 sm:p-5">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                                <p className="inline-flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                    <Sparkles className="size-3.5 text-[#006dfc]" aria-hidden="true" />
                                    AI description
                                </p>
                                <p className="mt-1 text-sm leading-6 text-slate-600">
                                    A concise read of the selected periods, grounded in paid transaction totals.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => void generateDescription()}
                                disabled={aiLoading}
                                className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-[#0066FF]/25 bg-white px-4 text-xs font-semibold text-[#0057c9] transition-colors hover:bg-[#0066FF]/5 disabled:cursor-wait disabled:opacity-60 ${focusRing}`}
                            >
                                {aiLoading ? (
                                    <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                                ) : (
                                    <Sparkles className="size-4" aria-hidden="true" />
                                )}
                                {aiLoading ? 'Analyzing…' : aiDescription ? 'Regenerate description' : 'Generate description'}
                            </button>
                        </div>
                        {aiError && (
                            <p role="alert" className="mt-3 text-sm text-rose-700">{aiError}</p>
                        )}
                        {aiLoading && (
                            <p role="status" className="mt-3 text-sm text-slate-500">
                                Analyzing the selected revenue windows…
                            </p>
                        )}
                        {aiDescription && (
                            <div className="mt-4 border-t border-[rgba(0,0,0,0.06)] pt-4 text-sm leading-6 text-slate-700">
                                <AssistantRichText content={aiDescription} linkSet="admin" />
                            </div>
                        )}
                    </div>
                </>
            ) : null}
        </AdminCard>
    )
}

const PeriodMetric = ({
    label,
    amount,
    paidCount,
}: {
    label: string
    amount: number
    paidCount: number
}) => (
    <div className="min-w-0">
        <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">
            {label}
        </p>
        <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900">
            {money(amount)}
        </p>
        <p className="mt-1 text-xs text-slate-500">
            {numberFormatter.format(paidCount)} paid {paidCount === 1 ? 'transaction' : 'transactions'}
        </p>
    </div>
)

export default RevenueComparison
