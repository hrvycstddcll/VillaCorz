import { useEffect, useId, type ReactNode } from 'react'
import { AlertTriangle, Loader2, X } from 'lucide-react'

export type ConfirmDialogSummaryItem = {
    label: string
    value: ReactNode
    mono?: boolean
}

type ConfirmDialogProps = {
    title: string
    description: ReactNode
    confirmLabel: string
    cancelLabel?: string
    loadingLabel?: string
    confirmVariant?: 'danger' | 'primary'
    loading?: boolean
    error?: string
    icon?: ReactNode
    summary?: ConfirmDialogSummaryItem[]
    details?: ReactNode
    onCancel: () => void
    onConfirm: () => void
}

const focusRing =
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc]'

const ConfirmDialog = ({
    title,
    description,
    confirmLabel,
    cancelLabel = 'Cancel',
    loadingLabel = 'Working…',
    confirmVariant = 'danger',
    loading = false,
    error,
    icon,
    summary,
    details,
    onCancel,
    onConfirm,
}: ConfirmDialogProps) => {
    const id = useId()
    const titleId = `${id}-title`
    const descriptionId = `${id}-description`
    const confirmButtonTone =
        confirmVariant === 'primary'
            ? 'bg-[#006dfc] hover:bg-[#005bd3]'
            : 'bg-rose-600 hover:bg-rose-700'

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && !loading) {
                onCancel()
            }
        }

        const previousOverflow = document.body.style.overflow
        document.body.style.overflow = 'hidden'
        window.addEventListener('keydown', onKeyDown)

        return () => {
            document.body.style.overflow = previousOverflow
            window.removeEventListener('keydown', onKeyDown)
        }
    }, [loading, onCancel])

    return (
        <div
            className="fixed inset-0 z-[130] flex items-start justify-center overflow-y-auto overscroll-contain bg-slate-950/50 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-[3px] sm:items-center sm:p-4"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget && !loading) {
                    onCancel()
                }
            }}
        >
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                aria-describedby={descriptionId}
                aria-busy={loading}
                className="max-h-[min(90dvh,40rem)] w-full min-w-0 max-w-md overflow-y-auto overscroll-contain rounded-2xl bg-white p-5 shadow-[0_24px_80px_rgba(0,0,0,0.22)] sm:p-6"
            >
                <div className="flex justify-end">
                    <button
                        type="button"
                        onClick={onCancel}
                        disabled={loading}
                        aria-label="Close dialog"
                        className={`inline-grid size-11 shrink-0 place-items-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 disabled:opacity-40 ${focusRing}`}
                    >
                        <X className="size-4" aria-hidden="true" />
                    </button>
                </div>
                <div className="-mt-2 mb-2 flex justify-center">
                    <span
                        className={`grid size-11 shrink-0 place-items-center rounded-full ${
                            confirmVariant === 'primary'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-rose-50 text-rose-600'
                        }`}
                    >
                        {icon ?? (
                            <AlertTriangle
                                className="size-5"
                                aria-hidden="true"
                            />
                        )}
                    </span>
                </div>

                <h2
                    id={titleId}
                    className="mt-4 font-jakarta-serif text-xl font-bold text-[#003079] sm:text-2xl"
                >
                    {title}
                </h2>
                <p
                    id={descriptionId}
                    className="mt-2 font-jakarta-serif text-sm leading-6 text-slate-600"
                >
                    {description}
                </p>

                {summary && summary.length > 0 && (
                    <dl className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/70 px-3">
                        {summary.map((item) => (
                            <div
                                key={item.label}
                                className="flex items-start justify-between gap-3 py-2.5"
                            >
                                <dt className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                                    {item.label}
                                </dt>
                                <dd
                                    className={`min-w-0 break-words text-right text-sm font-medium text-slate-800 ${
                                        item.mono
                                            ? 'font-mono text-xs tabular-nums'
                                            : ''
                                    }`}
                                >
                                    {item.value}
                                </dd>
                            </div>
                        ))}
                    </dl>
                )}

                {details && (
                    <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2.5 text-xs leading-5 text-slate-600">
                        {details}
                    </div>
                )}

                {error && (
                    <p
                        role="alert"
                        className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm leading-6 text-rose-700"
                    >
                        {error}
                    </p>
                )}

                <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    <button
                        type="button"
                        onClick={onCancel}
                        disabled={loading}
                        className={`inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 ${focusRing}`}
                    >
                        {cancelLabel}
                    </button>
                    <button
                        type="button"
                        onClick={onConfirm}
                        disabled={loading}
                        className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-white shadow-sm transition disabled:cursor-not-allowed disabled:opacity-60 ${confirmButtonTone} ${focusRing}`}
                    >
                        {loading && (
                            <Loader2
                                className="size-4 animate-spin"
                                aria-hidden="true"
                            />
                        )}
                        {loading ? loadingLabel : confirmLabel}
                    </button>
                </div>
            </section>
        </div>
    )
}

export default ConfirmDialog
