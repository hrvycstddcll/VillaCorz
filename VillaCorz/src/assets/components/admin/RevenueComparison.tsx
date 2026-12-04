import { useEffect, useMemo, useRef, useState } from 'react'
import { LoaderCircle, Sparkles, TrendingDown, TrendingUp } from 'lucide-react'
import { sendAssistantMessage } from '../../../services/assistantService'
import { getRevenueComparison } from '../../../services/dashboardService'
import type {
    RevenueComparisonPeriod,
    RevenueComparisonResponse,
} from '../../../services/types'
import { money } from '../../../lib/format'
import {
    buildRevenueComparisonInsight,
    buildRevenueViewInsight,
    formatRevenuePeriod,
} from '../../../lib/revenueComparisonInsight'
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

type ComparisonMode = 'view' | 'compare'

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
    formatRevenuePeriod({ from, to })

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

const averageValue = (period: RevenueComparisonPeriod) =>
    period.paid_count > 0 ? period.revenue / period.paid_count : 0

const seriesForChart = (
    data: RevenueComparisonResponse,
    mode: ComparisonMode,
): DashboardChartPoint[] =>
    data.current.series.map((point, index) => {
        const previousPoint =
            mode === 'compare' ? data.previous?.series[index] : undefined

        return {
            label: numberFormatter.format(index + 1),
            fullLabel: previousPoint
                ? `Day ${index + 1} - ${formatDate(point.date)} vs ${formatDate(previousPoint.date)}`
                : `Day ${index + 1} - ${formatDate(point.date)}`,
            values: {
                current: point.revenue,
                ...(previousPoint ? { previous: previousPoint.revenue } : {}),
            },
        }
    })

const chartSeries = (
    mode: ComparisonMode,
    currentPeriod: DatePeriod,
    previousPeriod: DatePeriod,
): DashboardChartSeries[] => {
    if (mode === 'view') {
        return [
            {
                key: 'current',
                label: `Paid revenue - ${formatPeriod(currentPeriod)}`,
                color: '#006dfc',
                strokeWidth: 2,
            },
        ]
    }

    return [
        {
            key: 'current',
            label: `Period A - ${formatPeriod(currentPeriod)}`,
            color: '#006dfc',
            strokeWidth: 2,
        },
        {
            key: 'previous',
            label: `Period B - ${formatPeriod(previousPeriod)}`,
            color: '#94a3b8',
            strokeDasharray: '5 5',
        },
    ]
}

const verdictTone = (verdict?: string) => {
    if (verdict === 'good') {
        return {
            text: 'text-emerald-700',
            badge: 'border-emerald-200 bg-emerald-50 text-emerald-800',
        }
    }
    if (verdict === 'bad') {
        return {
            text: 'text-rose-700',
            badge: 'border-rose-200 bg-rose-50 text-rose-800',
        }
    }
    if (verdict === 'mixed') {
        return {
            text: 'text-amber-700',
            badge: 'border-amber-200 bg-amber-50 text-amber-800',
        }
    }
    return {
        text: 'text-slate-700',
        badge: 'border-slate-200 bg-slate-50 text-slate-700',
    }
}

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
    const [mode, setMode] = useState<ComparisonMode>('compare')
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
    const canApply =
        mode === 'compare'
            ? isMatchingPeriodPair(draft)
            : currentDays > 0 && currentDays <= 366

    const points = useMemo(
        () => (data ? seriesForChart(data, mode) : []),
        [data, mode],
    )
    const series = chartSeries(mode, applied.current, applied.previous)
    const insight =
        mode === 'compare' && data?.previous
            ? buildRevenueComparisonInsight(data.current, data.previous)
            : null
    const viewInsight =
        mode === 'view' && data ? buildRevenueViewInsight(data.current) : null
    const tone = verdictTone(insight?.verdict)

    useEffect(() => {
        const controller = new AbortController()
        let active = true
        aiRun.current += 1

        getRevenueComparison(
            {
                current_from: applied.current.from,
                current_to: applied.current.to,
                ...(mode === 'compare'
                    ? {
                          previous_from: applied.previous.from,
                          previous_to: applied.previous.to,
                      }
                    : {}),
            },
            controller.signal,
        )
            .then((response) => {
                if (active) setData(response.data.data)
            })
            .catch(() => {
                if (active && !controller.signal.aborted) {
                    setError(
                        mode === 'compare'
                            ? 'Unable to load paid revenue for these dates. Please retry.'
                            : 'Unable to load paid revenue for this period. Please retry.',
                    )
                }
            })
            .finally(() => {
                if (active) setLoading(false)
            })

        return () => {
            active = false
            controller.abort()
        }
    }, [applied, mode, requestVersion, retryVersion])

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

    const changeMode = (next: ComparisonMode) => {
        if (next === mode) return
        prepareComparisonRequest()
        setMode(next)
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
        if (!canApply) return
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
                    mode === 'compare'
                        ? 'Write a short admin insight for this paid-revenue comparison. Start with "We can see..." and state both date windows, amounts, difference, and percentage. Explicitly say whether the result is good, bad, mixed, or unclear for paid revenue. Explain the possible driver using only paid transaction count and average paid transaction value, say what it may mean, and end with 1-2 concrete recommended next steps. Mark causes as possible and do not claim profit or forecast.'
                        : 'Write a short admin summary for the selected paid-revenue period. State the date window, total paid revenue, paid transaction count, and average paid transaction value. Do not claim a trend, cause, or whether the period is good or bad because no comparison was selected. End with one neutral operational next step.',
                context: {
                    page: 'reports',
                    report: 'revenue',
                    from: applied.current.from,
                    to: applied.current.to,
                    ...(mode === 'compare'
                        ? {
                              comparison: {
                                  from: applied.previous.from,
                                  to: applied.previous.to,
                              },
                          }
                        : {}),
                },
                history: [],
            })

            if (run === aiRun.current) {
                setAiDescription(response.data.data.answer)
            }
        } catch {
            if (run === aiRun.current) {
                setAiError('AI could not summarize this revenue view. Please try again.')
            }
        } finally {
            if (run === aiRun.current) setAiLoading(false)
        }
    }

    const currentRevenue = data?.current.revenue ?? 0
    const previousRevenue = data?.previous?.revenue ?? 0
    const difference = currentRevenue - previousRevenue
    const percent =
        mode === 'compare' ? signedPercent(currentRevenue, previousRevenue) : null
    const trendLabel =
        percent === null
            ? currentRevenue > 0 && previousRevenue === 0
                ? 'New paid revenue'
                : 'No percentage baseline'
            : percent === 0
              ? '0.0%'
              : `${percent > 0 ? '+' : ''}${percent.toFixed(1)}%`
    const validationMessage =
        currentDays === 0
            ? 'Choose valid start and end dates.'
            : currentDays > 366
              ? 'Each period can include up to 366 days.'
              : mode === 'compare' && (previousDays === 0 || previousDays > 366)
                ? 'Choose valid start and end dates for Period B.'
                : mode === 'compare' && currentDays !== previousDays
                  ? 'Both periods need the same number of days for an apples-to-apples comparison.'
                  : ''

    return (
        <div className="min-w-0">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                    <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                        Paid transactions · PHP
                    </p>
                    <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">
                        {mode === 'compare'
                            ? 'Compare paid revenue across two equal-length date windows. This is collected revenue, not profit.'
                            : 'View paid revenue for one date window. This is collected revenue, not profit.'}
                    </p>
                </div>
                <div className="flex flex-col gap-3 sm:items-end">
                    <div
                        className="inline-flex rounded-lg border border-[rgba(0,0,0,0.08)] bg-slate-50 p-1"
                        role="group"
                        aria-label="Revenue view mode"
                    >
                        {[
                            { value: 'view', label: 'View only' },
                            { value: 'compare', label: 'Compare periods' },
                        ].map((option) => (
                            <button
                                key={option.value}
                                type="button"
                                aria-pressed={mode === option.value}
                                onClick={() => changeMode(option.value as ComparisonMode)}
                                className={`min-h-9 rounded-md px-3 text-xs font-semibold transition-colors ${focusRing} ${
                                    mode === option.value
                                        ? 'bg-white text-slate-900 shadow-sm'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                {option.label}
                            </button>
                        ))}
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
            </div>

            <div
                className={`mt-5 grid min-w-0 grid-cols-1 gap-4 rounded-xl bg-slate-50/70 p-4 ${
                    mode === 'compare'
                        ? 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]'
                        : 'lg:grid-cols-[minmax(0,1fr)_auto]'
                } lg:items-end`}
            >
                <PeriodFields
                    label="Period A"
                    period={draft.current}
                    onChange={(field, value) => updateDraft('current', field, value)}
                />
                {mode === 'compare' && (
                    <PeriodFields
                        label="Period B"
                        period={draft.previous}
                        onChange={(field, value) => updateDraft('previous', field, value)}
                    />
                )}
                <button
                    type="button"
                    onClick={applyDraft}
                    disabled={!canApply || loading}
                    className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#0066FF] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0057c9] disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`}
                >
                    {loading && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
                    {mode === 'compare' ? 'Compare' : 'View period'}
                </button>
                <p className="text-xs leading-5 text-slate-500 lg:col-span-3">
                    {validationMessage ||
                        (mode === 'compare'
                            ? `Each period contains ${numberFormatter.format(currentDays)} days. Choose matching windows for a fair trend comparison.`
                            : `The selected period contains ${numberFormatter.format(currentDays)} days.`)}
                </p>
            </div>

            {loading ? (
                <div role="status" className="flex min-h-64 items-center justify-center gap-2 text-sm text-slate-500">
                    <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                    Loading paid revenue...
                </div>
            ) : error ? (
                <div className="flex min-h-48 flex-col items-center justify-center gap-3 text-center">
                    <p role="alert" className="text-sm text-rose-700">{error}</p>
                    <button
                        type="button"
                        onClick={retryComparison}
                        className={`min-h-11 rounded-lg border border-[rgba(0,0,0,0.08)] px-4 text-sm font-semibold hover:bg-slate-50 ${focusRing}`}
                    >
                        Retry
                    </button>
                </div>
            ) : data ? (
                <>
                    {mode === 'compare' && data.previous ? (
                        <div className="mt-6 grid grid-cols-1 gap-5 border-b border-[rgba(0,0,0,0.06)] pb-5 sm:grid-cols-3">
                            <PeriodMetric
                                label={`Period A - ${formatPeriod(applied.current)}`}
                                amount={data.current.revenue}
                                paidCount={data.current.paid_count}
                            />
                            <div className="sm:px-5 sm:text-center">
                                <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                    Result
                                </p>
                                <div className={`mt-1 inline-flex items-center gap-1.5 font-mono text-2xl font-semibold tabular-nums ${tone.text}`}>
                                    {difference > 0 ? (
                                        <TrendingUp className="size-5" aria-hidden="true" />
                                    ) : difference < 0 ? (
                                        <TrendingDown className="size-5" aria-hidden="true" />
                                    ) : null}
                                    <span>{trendLabel}</span>
                                </div>
                                <span className={`mt-2 inline-flex rounded-full border px-2.5 py-1 text-[10px] font-semibold ${tone.badge}`}>
                                    {insight?.verdictLabel}
                                </span>
                                <p className="mt-2 text-xs text-slate-500">
                                    {insight?.differenceLabel}
                                </p>
                            </div>
                            <PeriodMetric
                                label={`Period B - ${formatPeriod(applied.previous)}`}
                                amount={data.previous.revenue}
                                paidCount={data.previous.paid_count}
                            />
                        </div>
                    ) : (
                        <div className="mt-6 grid grid-cols-1 gap-5 border-b border-[rgba(0,0,0,0.06)] pb-5 sm:grid-cols-3">
                            <PeriodMetric
                                label={`Period A - ${formatPeriod(applied.current)}`}
                                amount={data.current.revenue}
                                paidCount={data.current.paid_count}
                            />
                            <StatMetric
                                label="Paid transactions"
                                value={numberFormatter.format(data.current.paid_count)}
                                detail="Completed paid payments"
                            />
                            <StatMetric
                                label="Average paid transaction"
                                value={money(averageValue(data.current))}
                                detail="Per paid transaction"
                            />
                        </div>
                    )}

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
                            ariaLabel={
                                mode === 'compare'
                                    ? 'Daily paid revenue comparison between Period A and Period B'
                                    : 'Daily paid revenue for Period A'
                            }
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

                    {insight && (
                        <div className="mt-5 rounded-xl border border-[rgba(0,0,0,0.06)] bg-white p-4 sm:p-5">
                            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                    <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                        Business read
                                    </p>
                                    <p className="mt-1 text-xs text-slate-500">
                                        {insight.magnitudeLabel}
                                    </p>
                                </div>
                                <span className={`inline-flex w-fit rounded-full border px-2.5 py-1 text-[10px] font-semibold ${tone.badge}`}>
                                    {insight.verdictLabel}
                                </span>
                            </div>
                            <div className="mt-4 grid gap-4 sm:grid-cols-2">
                                <InsightRow label="What happened" text={insight.whatChanged} />
                                <InsightRow label="Why it may have happened" text={insight.why} />
                                <InsightRow label="What this may mean" text={insight.meaning} />
                                <InsightRow label="Recommended next step" text={insight.recommendation} />
                            </div>
                        </div>
                    )}

                    {viewInsight && (
                        <div className="mt-5 rounded-xl border border-[rgba(0,0,0,0.06)] bg-white p-4 sm:p-5">
                            <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                Period summary
                            </p>
                            <div className="mt-4 grid gap-4 sm:grid-cols-2">
                                <InsightRow label="What happened" text={viewInsight.summary} />
                                <InsightRow label="Is this good or bad?" text={viewInsight.assessment} />
                                <InsightRow label="What this may mean" text={viewInsight.meaning} />
                                <InsightRow label="Recommended next step" text={viewInsight.recommendation} />
                            </div>
                        </div>
                    )}

                    <div className="mt-5 rounded-xl bg-slate-50/80 p-4 sm:p-5">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                                <p className="inline-flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                    <Sparkles className="size-3.5 text-[#006dfc]" aria-hidden="true" />
                                    AI admin summary
                                </p>
                                <p className="mt-1 text-sm leading-6 text-slate-600">
                                    Ask the assistant to turn these figures into a short, plain-language narrative.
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
                                {aiLoading
                                    ? 'Analyzing...'
                                    : aiDescription
                                      ? 'Regenerate summary'
                                      : 'Generate admin summary'}
                            </button>
                        </div>
                        {aiError && (
                            <p role="alert" className="mt-3 text-sm text-rose-700">{aiError}</p>
                        )}
                        {aiLoading && (
                            <p role="status" className="mt-3 text-sm text-slate-500">
                                Analyzing the selected revenue window...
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
        </div>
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

const StatMetric = ({
    label,
    value,
    detail,
}: {
    label: string
    value: string
    detail: string
}) => (
    <div className="min-w-0">
        <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">
            {label}
        </p>
        <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900">
            {value}
        </p>
        <p className="mt-1 text-xs text-slate-500">{detail}</p>
    </div>
)

const InsightRow = ({ label, text }: { label: string; text: string }) => (
    <div className="rounded-lg bg-slate-50/80 p-3">
        <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-500">
            {label}
        </p>
        <p className="mt-1 text-sm leading-6 text-slate-700">{text}</p>
    </div>
)

export default RevenueComparison
