import { useId, useState } from 'react'
import { ChevronDown, Sparkles } from 'lucide-react'

type DashboardGraphInsightProps = {
    insight: string
    status: 'data' | 'loading' | 'ready' | 'unavailable'
}

const statusLabels = {
    data: 'Data summary',
    loading: 'Ollama is analyzing',
    ready: 'Ollama insight',
    unavailable: 'Data summary · AI unavailable',
} as const
const reportLabels = new Set([
    'What happened',
    'Assessment',
    'Possible cause',
    'Impact',
])

const DashboardGraphInsight = ({
    insight,
    status,
}: DashboardGraphInsightProps) => {
    const lines = insight.split('\n').filter(Boolean)
    const [open, setOpen] = useState(false)
    const bodyId = useId()

    return (
        <section
            aria-label="Performance report"
            aria-live={status === 'data' ? 'off' : 'polite'}
            aria-busy={status === 'loading'}
            className="mt-3 rounded-xl border border-[rgba(0,0,0,0.08)] bg-slate-50/80 p-3"
        >
            <button
                type="button"
                onClick={() => setOpen((current) => !current)}
                aria-expanded={open}
                aria-controls={bodyId}
                className="flex w-full items-center gap-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc]"
            >
                <Sparkles
                    className="size-4 shrink-0 text-blue-600"
                    aria-hidden="true"
                />
                <span className="text-xs font-semibold text-slate-800">
                    Performance report
                </span>
                <span className="ml-auto text-[10px] text-slate-500">
                    {statusLabels[status]}
                </span>
                <ChevronDown
                    className={`size-3.5 shrink-0 text-slate-500 transition-transform ${
                        open ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                />
            </button>
            {open && (
                <div
                    id={bodyId}
                    className="mt-1.5 space-y-1.5 text-xs leading-5 text-slate-700"
                >
                    {lines.map((line, index) => {
                        const separator = line.indexOf(':')
                        const label = separator === -1
                            ? ''
                            : line.slice(0, separator)

                        return (
                            <p key={`${index}-${line}`}>
                                {reportLabels.has(label) ? (
                                    <>
                                        <span className="font-semibold text-slate-800">
                                            {label}:
                                        </span>{' '}
                                        {line.slice(separator + 1).trim()}
                                    </>
                                ) : (
                                    line
                                )}
                            </p>
                        )
                    })}
                    {status === 'unavailable' && (
                        <p className="mt-1 text-[10px] text-slate-500">
                            Ollama could not generate a response; this summary uses chart data only.
                        </p>
                    )}
                </div>
            )}
        </section>
    )
}

export default DashboardGraphInsight
