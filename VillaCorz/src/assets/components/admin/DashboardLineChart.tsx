import { useEffect, useId, useRef, useState } from 'react'
import type {
    KeyboardEvent as ReactKeyboardEvent,
    MouseEvent as ReactMouseEvent,
    PointerEvent as ReactPointerEvent,
} from 'react'

export type DashboardChartPoint = {
    label: string
    fullLabel?: string
    periodKey?: string
    values: Record<string, number>
    annotation?: string
}

export type DashboardChartSeries = {
    key: string
    label: string
    color: string
    strokeDasharray?: string
    strokeWidth?: number
}

type DashboardLineChartProps = {
    points: DashboardChartPoint[]
    series: DashboardChartSeries[]
    ariaLabel: string
    formatValue?: (value: number) => string
    maxValue?: number
    strokeWidth?: number
    selectedIndex?: number | null
    onSelectPoint?: (index: number | null) => void
    axisLabel?: string
    xTickFormatter?: (point: DashboardChartPoint, index: number) => string
    tickCount?: number
    pageStep?: number
    legendId?: string
    height?: number
    compactHeight?: number
}

const fallbackWidth = 760
const numberFormatter = new Intl.NumberFormat('en-PH', {
    maximumFractionDigits: 1,
})

type ChartCoordinate = { x: number; y: number }

const clamp = (value: number, min: number, max: number) =>
    Math.min(max, Math.max(min, value))

const niceMaximum = (value: number) => {
    const safe = Math.max(1, value)
    const magnitude = 10 ** Math.floor(Math.log10(safe))
    const normalized = safe / magnitude
    const step =
        normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10
    return step * magnitude
}

const buildStraightPath = (coordinates: ChartCoordinate[]) => {
    if (coordinates.length === 0) return ''

    return coordinates
        .map((point, index) =>
            index === 0 ? `M${point.x},${point.y}` : `L${point.x},${point.y}`,
        )
        .join(' ')
}

const DashboardLineChart = ({
    points,
    series,
    ariaLabel,
    formatValue = (value) => numberFormatter.format(value),
    maxValue: maxValueOverride,
    strokeWidth = 1,
    selectedIndex = null,
    onSelectPoint,
    axisLabel,
    xTickFormatter,
    tickCount = 4,
    pageStep = 1,
    legendId,
    height,
    compactHeight,
}: DashboardLineChartProps) => {
    const containerRef = useRef<HTMLDivElement>(null)
    const pointRefs = useRef<Array<SVGRectElement | null>>([])
    const tooltipId = useId()
    const clipId = `chart-clip-${tooltipId.replace(/:/g, '')}`
    const [chartWidth, setChartWidth] = useState(fallbackWidth)
    const [hoverIndex, setHoverIndex] = useState<number | null>(null)
    const [focusedIndex, setFocusedIndex] = useState<number | null>(null)

    useEffect(() => {
        const element = containerRef.current
        if (!element || typeof ResizeObserver === 'undefined') return

        const observer = new ResizeObserver((entries) => {
            const width = entries[0]?.contentRect.width
            if (width && width > 0) setChartWidth(Math.round(width))
        })
        observer.observe(element)
        return () => observer.disconnect()
    }, [])

    const compact = chartWidth < 480
    const chartHeight = compact ? (compactHeight ?? 220) : (height ?? 260)
    const padding = {
        top: 20,
        right: compact ? 8 : 16,
        bottom: compact ? 30 : 34,
        left: compact ? 56 : 64,
    }
    const plotWidth = Math.max(1, chartWidth - padding.left - padding.right)
    const plotHeight = chartHeight - padding.top - padding.bottom
    const values = points.flatMap((point) =>
        series.map((item) => point.values[item.key] ?? 0),
    )
    const maxValue = niceMaximum(
        Math.max(1, maxValueOverride ?? 0, ...values),
    )
    const resolvedTickCount = clamp(Math.round(tickCount), 2, 6)
    const baselineY = chartHeight - padding.bottom

    const getCenterX = (index: number) =>
        padding.left +
        (points.length > 1
            ? (index / (points.length - 1)) * plotWidth
            : plotWidth / 2)
    const getY = (value: number) =>
        padding.top + plotHeight - (value / maxValue) * plotHeight
    const getCoordinates = (value: number, index: number) => ({
        x: getCenterX(index),
        y: getY(value),
    })
    const getSeriesCoordinates = (key: string) =>
        points.map((point, index) =>
            getCoordinates(point.values[key] ?? 0, index),
        )
    const lineSeries = [...series].sort(
        (left, right) =>
            (left.strokeWidth ?? strokeWidth) -
            (right.strokeWidth ?? strokeWidth),
    )
    const getPointBounds = (index: number) => {
        const center = getCenterX(index)
        const left =
            index === 0 ? padding.left : (getCenterX(index - 1) + center) / 2
        const right =
            index === points.length - 1
                ? chartWidth - padding.right
                : (center + getCenterX(index + 1)) / 2
        return { x: left, width: right - left }
    }
    const maxXLabels = Math.max(3, Math.floor(plotWidth / 64))
    const visibleLabelStep = Math.max(1, Math.ceil(points.length / maxXLabels))
    const canSelect = typeof onSelectPoint === 'function'
    const focusTarget =
        focusedIndex === null
            ? 0
            : clamp(focusedIndex, 0, Math.max(0, points.length - 1))
    const animationKey = [
        ariaLabel,
        ...points.map(
            (point) =>
                `${point.label}:${series
                    .map((item) => point.values[item.key] ?? 0)
                    .join(',')}`,
        ),
    ].join('|')

    const displayedIndex = selectedIndex ?? hoverIndex ?? focusedIndex ?? null
    const displayedPoint =
        displayedIndex === null ? null : points[displayedIndex] ?? null
    const displayedYs =
        displayedPoint === null || displayedIndex === null
            ? []
            : series.map((item) => getY(displayedPoint.values[item.key] ?? 0))
    const displayedCoordinates =
        displayedPoint === null || displayedIndex === null
            ? null
            : {
                  x: getCenterX(displayedIndex),
                  y: displayedYs.length ? Math.min(...displayedYs) : baselineY,
              }
    const describedBy =
        [legendId, displayedIndex !== null ? tooltipId : null]
            .filter(Boolean)
            .join(' ') || undefined

    const toggleSelection = (index: number) => {
        if (!canSelect) return
        onSelectPoint?.(selectedIndex === index ? null : index)
    }

    const pointLabel = (point: DashboardChartPoint) =>
        point.fullLabel ?? point.label

    const pointAccessibleLabel = (point: DashboardChartPoint) =>
        `${pointLabel(point)}, ${series
            .map(
                (item) =>
                    `${item.label}: ${formatValue(
                        point.values[item.key] ?? 0,
                    )}`,
            )
            .join(', ')}`

    const moveFocus = (nextIndex: number) => {
        if (points.length === 0) return
        const bounded = clamp(nextIndex, 0, points.length - 1)
        setFocusedIndex(bounded)
        setHoverIndex(bounded)
        pointRefs.current[bounded]?.focus()
    }

    const handlePointerMove = (
        event: ReactMouseEvent<SVGSVGElement> | ReactPointerEvent<SVGSVGElement>,
    ) => {
        const rect = event.currentTarget.getBoundingClientRect()
        const x = (event.clientX - rect.left) * (chartWidth / rect.width)
        let nearestIndex = 0
        let minDistance = Infinity

        points.forEach((_, index) => {
            const distance = Math.abs(getCenterX(index) - x)
            if (distance < minDistance) {
                minDistance = distance
                nearestIndex = index
            }
        })

        if (points[nearestIndex]) setHoverIndex(nearestIndex)
    }

    const handlePointKeyDown = (
        event: ReactKeyboardEvent<SVGRectElement>,
        index: number,
    ) => {
        if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
            event.preventDefault()
            toggleSelection(index)
            return
        }

        if (event.key === 'Escape') {
            onSelectPoint?.(null)
            setHoverIndex(null)
            return
        }

        if (event.key === 'ArrowRight') {
            event.preventDefault()
            moveFocus(index + 1)
        } else if (event.key === 'ArrowLeft') {
            event.preventDefault()
            moveFocus(index - 1)
        } else if (event.key === 'Home') {
            event.preventDefault()
            moveFocus(0)
        } else if (event.key === 'End') {
            event.preventDefault()
            moveFocus(points.length - 1)
        } else if (event.key === 'PageUp' || event.key === 'PageDown') {
            event.preventDefault()
            moveFocus(index + (event.key === 'PageDown' ? pageStep : -pageStep))
        }
    }

    return (
        <div ref={containerRef} className="relative w-full">
            <svg
                viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                width="100%"
                height={chartHeight}
                className="block"
                role="group"
                aria-label={ariaLabel}
                aria-describedby={describedBy}
                onMouseMove={handlePointerMove}
                onPointerMove={handlePointerMove}
                onKeyDown={(event: ReactKeyboardEvent<SVGSVGElement>) => {
                    if (event.key === 'Escape') {
                        onSelectPoint?.(null)
                        setHoverIndex(null)
                    }
                }}
                onMouseLeave={() => setHoverIndex(null)}
                onPointerLeave={() => setHoverIndex(null)}
            >
                <defs>
                    <clipPath id={clipId}>
                        <rect
                            key={animationKey}
                            className="chart-line-reveal"
                            x="0"
                            y="0"
                            width={chartWidth}
                            height={chartHeight}
                        />
                    </clipPath>
                </defs>
                {canSelect && (
                    <rect
                        x="0"
                        y="0"
                        width={chartWidth}
                        height={chartHeight}
                        fill="transparent"
                        aria-hidden="true"
                        onClick={() => onSelectPoint?.(null)}
                    />
                )}
                <rect
                    x={padding.left}
                    y={padding.top}
                    width={plotWidth}
                    height={plotHeight}
                    fill="none"
                    stroke="var(--vc-chart-grid-major)"
                    pointerEvents="none"
                />
                {Array.from(
                    { length: resolvedTickCount + 1 },
                    (_, index) => index / resolvedTickCount,
                ).map((tick) => {
                    const y = padding.top + plotHeight * (1 - tick)
                    return (
                        <g key={tick} aria-hidden="true" pointerEvents="none">
                            <line
                                x1={padding.left}
                                x2={chartWidth - padding.right}
                                y1={y}
                                y2={y}
                                stroke="var(--vc-chart-grid)"
                            />
                            <text
                                x={padding.left - 8}
                                y={y + 3}
                                textAnchor="end"
                                className="fill-[var(--vc-text-secondary)] font-mono text-[11px] tabular-nums"
                            >
                                {formatValue(maxValue * tick)}
                            </text>
                        </g>
                    )
                })}
                {axisLabel && (
                    <text
                        x={padding.left}
                        y={padding.top - 6}
                        className="fill-[var(--vc-text-secondary)] font-jakarta-serif text-[11px] font-semibold"
                        pointerEvents="none"
                    >
                        {axisLabel}
                    </text>
                )}
                <g clipPath={`url(#${clipId})`}>
                    {lineSeries.map((item) => (
                        <path
                            key={item.key}
                            d={buildStraightPath(getSeriesCoordinates(item.key))}
                            fill="none"
                            stroke={item.color}
                            strokeDasharray={item.strokeDasharray}
                            strokeWidth={item.strokeWidth ?? strokeWidth}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            pointerEvents="none"
                        />
                    ))}
                </g>
                {displayedCoordinates && (
                    <line
                        x1={displayedCoordinates.x}
                        x2={displayedCoordinates.x}
                        y1={padding.top}
                        y2={baselineY}
                        stroke="var(--vc-chart-crosshair)"
                        strokeWidth="1"
                        strokeDasharray="3 3"
                        pointerEvents="none"
                    />
                )}
                {points.map((point, index) => {
                    const showLabel =
                        index === 0 ||
                        index === points.length - 1 ||
                        index % visibleLabelStep === 0
                    const xLabel = xTickFormatter
                        ? xTickFormatter(point, index)
                        : point.label

                    return (
                        <g key={`${point.label}-${index}`}>
                            {showLabel && (
                                <text
                                    x={getCenterX(index)}
                                    y={chartHeight - 8}
                                    textAnchor="middle"
                                    className="fill-[var(--vc-text-secondary)] font-mono text-[11px] tabular-nums"
                                    aria-hidden="true"
                                    pointerEvents="none"
                                >
                                    {xLabel}
                                </text>
                            )}
                            <rect
                                ref={(node) => {
                                    pointRefs.current[index] = node
                                }}
                                {...getPointBounds(index)}
                                y={padding.top}
                                height={plotHeight}
                                fill="transparent"
                                tabIndex={focusTarget === index ? 0 : -1}
                                role={canSelect ? 'button' : undefined}
                                aria-pressed={
                                    canSelect ? selectedIndex === index : undefined
                                }
                                aria-label={pointAccessibleLabel(point)}
                                aria-describedby={describedBy}
                                className={`${canSelect ? 'cursor-pointer' : 'cursor-crosshair'} focus:outline-none`}
                                onMouseEnter={() => setHoverIndex(index)}
                                onMouseLeave={() => setHoverIndex(null)}
                                onPointerEnter={() => setHoverIndex(index)}
                                onFocus={() => setFocusedIndex(index)}
                                onBlur={() => setFocusedIndex(null)}
                                onClick={() => toggleSelection(index)}
                                onKeyDown={(event: ReactKeyboardEvent<SVGRectElement>) =>
                                    handlePointKeyDown(event, index)
                                }
                            />
                            {displayedIndex === index &&
                                series.map((item) => {
                                    const x = getCenterX(index)
                                    const y = getY(point.values[item.key] ?? 0)
                                    const selected = selectedIndex === index
                                    const focused =
                                        focusedIndex === index && !selected

                                    return (
                                        <g key={item.key} pointerEvents="none">
                                            {(selected || focused) && (
                                                <circle
                                                    cx={x}
                                                    cy={y}
                                                    r="8"
                                                    fill="white"
                                                    stroke={
                                                        selected
                                                            ? item.color
                                                            : '#0f172a'
                                                    }
                                                    strokeWidth="2"
                                                />
                                            )}
                                            <circle
                                                cx={x}
                                                cy={y}
                                                r={selected || focused ? 3.5 : 5}
                                                fill={
                                                    selected || focused
                                                        ? item.color
                                                        : 'white'
                                                }
                                                stroke={
                                                    selected || focused
                                                        ? 'white'
                                                        : item.color
                                                }
                                                strokeWidth="2"
                                            />
                                        </g>
                                    )
                                })}
                        </g>
                    )
                })}
            </svg>

            {displayedPoint && displayedCoordinates && (
                <div
                    id={tooltipId}
                    role="tooltip"
                    className="pointer-events-none absolute z-10 min-w-36 rounded-lg border border-[rgba(0,0,0,0.08)] bg-white px-3 py-2 shadow-[0_4px_14px_rgba(0,0,0,0.12)]"
                    style={{
                        left: `${clamp(
                            (displayedCoordinates.x / chartWidth) * 100,
                            14,
                            86,
                        )}%`,
                        top: `${clamp(
                            (displayedCoordinates.y / chartHeight) * 100,
                            22,
                            76,
                        )}%`,
                        transform: 'translate(-50%, calc(-100% - 8px))',
                    }}
                >
                    <p className="font-mono text-[11px] font-semibold tabular-nums text-slate-700">
                        {pointLabel(displayedPoint)}
                    </p>
                    {displayedPoint.annotation && (
                        <p className="mt-1 text-[11px] text-slate-600">
                            {displayedPoint.annotation}
                        </p>
                    )}
                    <ul className="mt-1 space-y-0.5">
                        {series.map((item) => (
                            <li
                                key={item.key}
                                className="flex items-center justify-between gap-4 text-[11px]"
                            >
                                <span className="flex items-center gap-1.5 text-slate-600">
                                    <span
                                        aria-hidden="true"
                                        className="size-1.5 rounded-full"
                                        style={{ backgroundColor: item.color }}
                                    />
                                    {item.label}
                                </span>
                                <span className="font-mono font-semibold tabular-nums text-slate-900">
                                    {formatValue(
                                        displayedPoint.values[item.key] ?? 0,
                                    )}
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    )
}

export default DashboardLineChart
