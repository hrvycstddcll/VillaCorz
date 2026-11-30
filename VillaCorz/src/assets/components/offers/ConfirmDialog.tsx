import { useEffect } from 'react'
import { AlertTriangle, Loader2, X } from 'lucide-react'

type ConfirmDialogProps = {
    title: string
    description: string
    confirmLabel: string
    cancelLabel?: string
    loadingLabel?: string
    confirmVariant?: 'danger' | 'primary'
    loading?: boolean
    error?: string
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
    onCancel,
    onConfirm,
}: ConfirmDialogProps) => {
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
            className="fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto overscroll-contain bg-slate-950/50 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-[3px] sm:items-center sm:p-4"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget && !loading) {
                    onCancel()
                }
            }}
        >
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="confirm-dialog-title"
                aria-describedby="confirm-dialog-description"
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
                <div className="flex justify-center -mt-2 mb-2">
                    <span
                        className={`grid size-11 shrink-0 place-items-center rounded-full ${
                            confirmVariant === 'primary'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-rose-50 text-rose-600'
                        }`}
                    >
                        <AlertTriangle className="size-5" aria-hidden="true" />
                    </span>
                </div>

                <h2
                    id="confirm-dialog-title"
                    className="mt-4 font-jakarta-serif text-xl font-bold text-[#003079] sm:text-2xl"
                >
                    {title}
                </h2>
                <p
                    id="confirm-dialog-description"
                    className="mt-2 text-sm leading-6 text-slate-600 font-jakarta-serif"
                >
                    {description}
                </p>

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
                            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                        )}
                        {loading ? loadingLabel : confirmLabel}
                    </button>
                </div>
            </section>
        </div>
    )
}

export default ConfirmDialog
