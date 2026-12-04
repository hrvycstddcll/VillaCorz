import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, Megaphone, RefreshCw, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
    fetchPublicUpdates,
    type SiteUpdate,
} from '../../../features/updates/api/updatesApi'
import { getApiErrorMessage } from '../../../shared/lib/apiError'

const dateFormatter = new Intl.DateTimeFormat('en-PH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
})

const formattedDate = (update: SiteUpdate) => {
    const publishedAt = new Date(update.published_at ?? update.created_at)

    return Number.isNaN(publishedAt.getTime())
        ? 'Recently'
        : dateFormatter.format(publishedAt)
}

const HomeUpdates = () => {
    const [update, setUpdate] = useState<SiteUpdate | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [isOpen, setIsOpen] = useState(false)

    const loadUpdate = useCallback(async () => {
        setLoading(true)
        setError('')

        try {
            const response = await fetchPublicUpdates()
            const latestUpdate = response.data.data[0] ?? null
            setUpdate(latestUpdate)
        } catch (loadFailure) {
            setError(
                getApiErrorMessage(
                    loadFailure,
                    'The latest post is temporarily unavailable.',
                ),
            )
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        void Promise.resolve().then(loadUpdate)
    }, [loadUpdate])

    if (loading || !update) {
        if (!error) return null

        return (
            <aside
                aria-label="Latest post"
                className="home-update-preview rounded-2xl bg-white/95 p-4 text-sm text-slate-700 shadow-xl backdrop-blur"
            >
                <p role="alert">{error}</p>
                <button
                    type="button"
                    onClick={() => void loadUpdate()}
                    className="mt-2 inline-flex min-h-9 items-center gap-2 rounded-lg px-2 font-semibold text-[#0058df] hover:bg-blue-50"
                >
                    <RefreshCw className="size-4" aria-hidden="true" />
                    Retry
                </button>
            </aside>
        )
    }

    const date = formattedDate(update)
    const openButtonProps = {
        type: 'button' as const,
        'aria-haspopup': 'dialog' as const,
        'aria-label': `Read post: ${update.title}`,
        onClick: () => setIsOpen(true),
        className:
            'flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-xl bg-[#0066ff] px-4 py-3 text-left font-semibold text-white shadow-lg ring-1 ring-white/40 transition duration-200 hover:-translate-y-0.5 hover:bg-[#0058df] hover:shadow-xl active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white',
    }

    return (
        <>
            <aside
                aria-label="Latest post"
                className="home-update-preview"
            >
                <article className="pointer-events-auto overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-2xl">
                    <button {...openButtonProps}>
                        <Megaphone
                            className="size-5 shrink-0 text-white"
                            aria-hidden="true"
                        />
                        <span
                            role="heading"
                            aria-level={2}
                            className="min-w-0 flex-1 truncate text-sm font-bold leading-snug"
                        >
                            {update.title}
                        </span>
                    </button>
                </article>
            </aside>

            {isOpen && (
                <PostModal
                    update={update}
                    date={date}
                    onClose={() => setIsOpen(false)}
                />
            )}
        </>
    )
}

const ViewServicesLink = ({ className = '' }: { className?: string }) => (
    <Link
        to="/services"
        className={`inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-[#0058df] hover:bg-blue-50 ${className}`}
    >
        View services
        <ArrowRight className="size-3.5" aria-hidden="true" />
    </Link>
)

type PostModalProps = {
    update: SiteUpdate
    date: string
    onClose: () => void
}

const PostModal = ({ update, date, onClose }: PostModalProps) => {
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose()
        }

        const previousOverflow = document.body.style.overflow
        document.body.style.overflow = 'hidden'
        window.addEventListener('keydown', handleKeyDown)
        return () => {
            document.body.style.overflow = previousOverflow
            window.removeEventListener('keydown', handleKeyDown)
        }
    }, [onClose])

    return createPortal(
        <div
            className="fixed inset-0 z-[130] overflow-y-auto overscroll-contain bg-slate-950/55 px-3 pt-[max(5.5rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-sm sm:px-5 sm:pb-5"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) onClose()
            }}
        >
            <div className="flex min-h-full items-center justify-center py-2">
            <article
                role="dialog"
                aria-modal="true"
                aria-labelledby={`site-update-title-`}
                aria-describedby={`site-update-content-`}
                className="flex max-h-[min(calc(100dvh-6.5rem),48rem)] w-full min-w-0 max-w-2xl flex-col overflow-hidden rounded-2xl bg-white text-slate-900 shadow-2xl sm:max-h-[min(calc(100dvh-2.5rem),48rem)]"
            >
                <header className="sticky top-0 z-10 flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 bg-white/95 px-4 py-3 backdrop-blur-sm sm:px-6">
                    <div className="min-w-0">
                        <p className="text-sm font-bold">VillaCorz Beach House</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                            {date} <span aria-hidden="true">·</span> Public
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close post"
                        className="grid size-11 shrink-0 place-items-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0066ff]"
                    >
                        <X className="size-5" aria-hidden="true" />
                    </button>
                </header>

                <div className="min-h-0 overflow-y-auto overscroll-contain">
                    {update.image_url && (
                        <img
                            src={update.image_url}
                            alt={update.title}
                            className="max-h-[55dvh] w-full bg-slate-100 object-contain"
                        />
                    )}

                    <div className="p-5 sm:p-7">
                        <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#0066ff]">
                            {update.category === 'offer' ? 'Special offer' : 'Announcement'}
                        </p>
                        <h2
                            id={`site-update-title-`}
                            className="mt-2 text-2xl font-bold leading-tight sm:text-3xl"
                        >
                            {update.title}
                        </h2>
                        <p
                            id={`site-update-content-`}
                            className="mt-4 whitespace-pre-wrap text-base leading-7 text-slate-700"
                        >
                            {update.content}
                        </p>
                        {update.category === 'offer' && (
                            <ViewServicesLink className="mt-5 min-h-11 rounded-xl bg-blue-50 px-3" />
                        )}
                    </div>
                </div>
            </article>
            </div>
        </div>,
        document.body,
    )
}

export default HomeUpdates
