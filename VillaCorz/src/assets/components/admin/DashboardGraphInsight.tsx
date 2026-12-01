import { Sparkles } from 'lucide-react'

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

const DashboardGraphInsight = ({
    insight,
    status,
}: DashboardGraphInsightProps) => (
    <section
        aria-label="Graph insight"
        aria-live={status === 'data' ? 'off' : 'polite'}
        aria-busy={status === 'loading'}
        className="mt-3 rounded-xl border border-[rgba(0,0,0,0.08)] bg-slate-50/80 p-3"
    >
        <div className="flex items-center gap-2">
            <Sparkles
                className="size-4 shrink-0 text-blue-600"
                aria-hidden="true"
            />
            <p className="text-xs font-semibold text-slate-800">
                Graph insight
            </p>
            <span className="ml-auto text-[10px] text-slate-500">
                {statusLabels[status]}
            </span>
        </div>
        <p className="mt-1.5 text-xs leading-5 text-slate-700">{insight}</p>
        {status === 'unavailable' && (
            <p className="mt-1 text-[10px] text-slate-500">
                Ollama could not generate a response; this summary uses chart data only.
            </p>
        )}
    </section>
)

export default DashboardGraphInsight
