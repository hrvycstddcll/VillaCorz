/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Star, Trash2, X, MoreVertical, Copy, Check } from 'lucide-react'
import {
    createServiceReview,
    updateServiceReview,
    deleteServiceReview,
    getServiceReviews,
    canReviewService,
} from '../../../../services/serviceService'
import { useAuth } from '../../../../services/useAuth'
import type { ServiceReview } from '../../../../services/types'
import ConfirmDialog from '../../offers/ConfirmDialog'

type Props = {
    serviceId: number
    averageRating: number | null
    reviewsCount: number
    onReviewChange?: () => void
}

const StarRow = ({
    value,
    onChange,
    size = 'md',
}: {
    value: number
    onChange?: (n: number) => void
    size?: 'sm' | 'md'
}) => {
    const cls = size === 'sm' ? 'size-4' : 'size-5'
    return (
        <div className="flex items-center gap-0.5" role="radiogroup" aria-label="Rating">
            {[1, 2, 3, 4, 5].map((n) => (
                <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={value === n}
                    aria-label={`${n} star${n > 1 ? 's' : ''}`}
                    onClick={() => onChange?.(n)}
                    disabled={!onChange}
                    className={`transition ${onChange ? 'cursor-pointer hover:scale-110' : 'cursor-default'}`}
                >
                    <Star
                        className={`${cls} ${n <= value ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`}
                        aria-hidden="true"
                    />
                </button>
            ))}
        </div>
    )
}

const formatDate = (value: string | null) => {
    if (!value) return ''
    const d = new Date(value)
    if (Number.isNaN(d.getTime())) return ''
    return d.toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' })
}

const ReviewCard = ({
    review,
    canManage,
    onDelete,
}: {
    review: ServiceReview
    canManage: boolean
    onDelete: () => void
}) => {
    const [menuOpen, setMenuOpen] = useState(false)
    const [copied, setCopied] = useState(false)
    const menuRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        if (!menuOpen) return
        const handler = (e: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
                setMenuOpen(false)
            }
        }
        document.addEventListener('mousedown', handler)
        return () => document.removeEventListener('mousedown', handler)
    }, [menuOpen])

    const handleCopy = async () => {
        const text = [review.title, review.comment].filter(Boolean).join('\n\n')
        try {
            await navigator.clipboard.writeText(text)
            setCopied(true)
            setTimeout(() => setCopied(false), 1500)
        } catch {
            // ignore
        }
        setMenuOpen(false)
    }

    return (
        <li className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                    <StarRow value={review.rating} size="sm" />
                    <span className="truncate text-xs font-semibold text-slate-800">{review.author}</span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    <span className="text-[10px] text-slate-400">{formatDate(review.created_at)}</span>
                    {canManage && (
                        <div ref={menuRef} className="relative">
                            <button
                                type="button"
                                onClick={() => setMenuOpen((v) => !v)}
                                aria-label="Review actions"
                                aria-haspopup="menu"
                                aria-expanded={menuOpen}
                                className="rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc]"
                            >
                                <MoreVertical className="size-4" />
                            </button>
                            {menuOpen && (
                                <div
                                    role="menu"
                                    className="absolute right-0 top-full z-10 mt-1 w-36 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
                                >
                                    <button
                                        type="button"
                                        role="menuitem"
                                        onClick={() => void handleCopy()}
                                        className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                                    >
                                        {copied ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
                                        {copied ? 'Copied' : 'Copy'}
                                    </button>
                                    <button
                                        type="button"
                                        role="menuitem"
                                        onClick={() => {
                                            setMenuOpen(false)
                                            onDelete()
                                        }}
                                        className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-rose-600 transition hover:bg-rose-50"
                                    >
                                        <Trash2 className="size-3.5" />
                                        Delete
                                    </button>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
            {review.title && (
                <p className="mt-1 text-sm font-semibold text-slate-800">{review.title}</p>
            )}
            {review.comment && (
                <p className="mt-1 text-sm leading-5 text-slate-600">{review.comment}</p>
            )}
            {review.images.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                    {review.images.map((img) => (
                        <img
                            key={img.id}
                            src={img.url}
                            alt=""
                            className="h-20 w-20 rounded-lg object-cover ring-1 ring-slate-200 sm:h-24 sm:w-24"
                        />
                    ))}
                </div>
            )}
        </li>
    )
}

const ServiceReviews = ({ serviceId, averageRating, reviewsCount, onReviewChange }: Props) => {
    const { user } = useAuth()
    const [reviews, setReviews] = useState<ServiceReview[]>([])
    const [page, setPage] = useState(1)
    const [lastPage, setLastPage] = useState(1)
    const [total, setTotal] = useState(reviewsCount)
    const [avg, setAvg] = useState<number | null>(averageRating)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [showForm, setShowForm] = useState(false)
    const [eligible, setEligible] = useState<boolean | null>(null)
    const [reason, setReason] = useState<string | null>(null)
    const [rating, setRating] = useState(5)
    const [title, setTitle] = useState('')
    const [comment, setComment] = useState('')
    const [files, setFiles] = useState<File[]>([])
    const [previews, setPreviews] = useState<string[]>([])
    const [submitting, setSubmitting] = useState(false)
    const [formError, setFormError] = useState('')
    const [deleteTarget, setDeleteTarget] = useState<ServiceReview | null>(null)
    const [deleteError, setDeleteError] = useState('')
    const [deleting, setDeleting] = useState(false)
    const fileInputRef = useRef<HTMLInputElement>(null)

    const myReview = useMemo(
        () => (user ? reviews.find((r) => r.user_id === user.id) : undefined),
        [reviews, user],
    )

    const loadReviews = async (nextPage = 1) => {
        setLoading(true)
        setError('')
        try {
            const res = await getServiceReviews(serviceId, nextPage)
            setReviews(res.data.data)
            setPage(res.data.meta.current_page)
            setLastPage(res.data.meta.last_page)
            setTotal(res.data.meta.total)
            setAvg(res.data.meta.average_rating)
        } catch {
            setError('Unable to load reviews.')
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        void loadReviews(1)
    }, [serviceId])

    useEffect(() => {
        if (!user) {
            setEligible(false)
            setReason('Sign in to leave a review.')
            return
        }
        let active = true
        canReviewService(serviceId)
            .then((res) => {
                if (!active) return
                setEligible(res.data.data.eligible)
                setReason(res.data.data.reason)
            })
            .catch(() => {
                if (active) {
                    setEligible(false)
                    setReason('Unable to check review eligibility.')
                }
            })
        return () => {
            active = false
        }
    }, [serviceId, user])

    useEffect(() => {
        const urls = files.map((f) => URL.createObjectURL(f))
        setPreviews(urls)
        return () => urls.forEach((u) => URL.revokeObjectURL(u))
    }, [files])

    const resetForm = () => {
        setRating(myReview?.rating ?? 5)
        setTitle(myReview?.title ?? '')
        setComment(myReview?.comment ?? '')
        setFiles([])
        setFormError('')
    }

    useEffect(() => {
        if (showForm) resetForm()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [showForm, myReview])

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setFormError('')
        const fd = new FormData()
        fd.append('rating', String(rating))
        if (title.trim()) fd.append('title', title.trim())
        if (comment.trim()) fd.append('comment', comment.trim())
        files.forEach((f) => fd.append('images[]', f))

        setSubmitting(true)
        try {
            if (myReview) {
                await updateServiceReview(myReview.id, fd)
            } else {
                await createServiceReview(serviceId, fd)
            }
            setShowForm(false)
            await loadReviews(1)
            onReviewChange?.()
        } catch (err: unknown) {
            const msg =
                (err as { response?: { data?: { message?: string; errors?: Record<string, string[]> } } })
                    ?.response?.data?.message ||
                Object.values(
                    (err as { response?: { data?: { errors?: Record<string, string[]> } } })?.response?.data?.errors ?? {},
                )[0]?.[0] ||
                'Unable to save review.'
            setFormError(msg)
        } finally {
            setSubmitting(false)
        }
    }

    const handleDelete = async (review: ServiceReview): Promise<boolean> => {
        setDeleteError('')
        setDeleting(true)
        try {
            await deleteServiceReview(review.id)
            await loadReviews(page)
            onReviewChange?.()
            return true
        } catch {
            setDeleteError('Unable to delete review.')
            return false
        } finally {
            setDeleting(false)
        }
    }

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const picked = Array.from(e.target.files ?? [])
        setFiles((prev) => [...prev, ...picked].slice(0, 5))
        if (fileInputRef.current) fileInputRef.current.value = ''
    }

    const removeFile = (index: number) => {
        setFiles((prev) => prev.filter((_, i) => i !== index))
    }

    return (
        <section className="mt-4 border-t border-slate-200 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h3 className="text-sm font-semibold text-slate-800">
                        Guest reviews
                    </h3>
                    <div className="mt-1 flex items-center gap-2">
                        <StarRow value={Math.round(avg ?? 0)} size="sm" />
                        <span className="text-sm font-semibold text-slate-800">
                            {avg ? avg.toFixed(1) : '—'}
                        </span>
                        <span className="text-xs text-slate-500">
                            ({total} review{total === 1 ? '' : 's'})
                        </span>
                    </div>
                </div>
                {user && eligible && (
                    <button
                        type="button"
                        onClick={() => setShowForm((v) => !v)}
                        className="rounded-lg bg-[#006dfc] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc]"
                    >
                        {showForm ? 'Cancel' : myReview ? 'Edit your review' : 'Write a review'}
                    </button>
                )}
            </div>

            {user && !eligible && reason && (
                <p className="mt-2 text-xs text-slate-500">{reason}</p>
            )}

            {showForm && (
                <form onSubmit={handleSubmit} className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div>
                        <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500">
                            Rating
                        </label>
                        <StarRow value={rating} onChange={setRating} />
                    </div>
                    <div>
                        <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500">
                            Title (optional)
                        </label>
                        <input
                            type="text"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            maxLength={120}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#006dfc] focus:ring-2 focus:ring-[#006dfc]/25"
                        />
                    </div>
                    <div>
                        <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500">
                            Your experience
                        </label>
                        <textarea
                            value={comment}
                            onChange={(e) => setComment(e.target.value)}
                            rows={3}
                            maxLength={2000}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#006dfc] focus:ring-2 focus:ring-[#006dfc]/25"
                        />
                    </div>
                    <div>
                        <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500">
                            Photos (optional, up to 5)
                        </label>
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            multiple
                            onChange={handleFileChange}
                            className="text-sm"
                        />
                        {previews.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-2">
                                {previews.map((src, i) => (
                                    <div key={src} className="relative">
                                        <img src={src} alt="" className="h-16 w-16 rounded-lg object-cover" />
                                        <button
                                            type="button"
                                            onClick={() => removeFile(i)}
                                            aria-label="Remove photo"
                                            className="absolute -right-1 -top-1 rounded-full bg-white p-0.5 shadow ring-1 ring-slate-200"
                                        >
                                            <X className="size-3" />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                    {formError && <p className="text-xs text-rose-600">{formError}</p>}
                    <button
                        type="submit"
                        disabled={submitting}
                        className="rounded-lg bg-[#006dfc] px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc]"
                    >
                        {submitting ? 'Saving…' : myReview ? 'Update review' : 'Submit review'}
                    </button>
                </form>
            )}

            {error && <p className="mt-2 text-xs text-rose-600">{error}</p>}

            {loading ? (
                <p className="mt-3 text-xs text-slate-500">Loading reviews…</p>
            ) : reviews.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">No reviews yet. Be the first!</p>
            ) : (
                <ul className="mt-3 space-y-3">
                    {reviews.map((review) => (
                        <ReviewCard
                            key={review.id}
                            review={review}
                            canManage={user?.role === 'admin' || review.user_id === user?.id}
                            onDelete={() => {
                                setDeleteError('')
                                setDeleteTarget(review)
                            }}
                        />
                    ))}
                </ul>
            )}

            {lastPage > 1 && (
                <div className="mt-3 flex items-center justify-center gap-2">
                    <button
                        type="button"
                        disabled={page <= 1}
                        onClick={() => void loadReviews(page - 1)}
                        className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-600 disabled:opacity-40"
                    >
                        Prev
                    </button>
                    <span className="text-xs text-slate-500">
                        {page} / {lastPage}
                    </span>
                    <button
                        type="button"
                        disabled={page >= lastPage}
                        onClick={() => void loadReviews(page + 1)}
                        className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-600 disabled:opacity-40"
                    >
                        Next
                    </button>
                </div>
            )}

            {deleteTarget && (
                <ConfirmDialog
                    title="Delete this review?"
                    description="The review and its photos are permanently removed for everyone. This action cannot be undone."
                    confirmLabel="Delete review"
                    loadingLabel="Deleting…"
                    loading={deleting}
                    error={deleteError}
                    summary={[
                        {
                            label: 'Author',
                            value: deleteTarget.author || 'Guest',
                        },
                        {
                            label: 'Rating',
                            value: `${deleteTarget.rating}/5`,
                            mono: true,
                        },
                        ...(deleteTarget.title
                            ? [
                                  {
                                      label: 'Title',
                                      value: deleteTarget.title,
                                  },
                              ]
                            : []),
                    ]}
                    onCancel={() => {
                        if (!deleting) {
                            setDeleteTarget(null)
                            setDeleteError('')
                        }
                    }}
                    onConfirm={() => {
                        void handleDelete(deleteTarget).then((ok) => {
                            if (ok) setDeleteTarget(null)
                        })
                    }}
                />
            )}
        </section>
    )
}

export default ServiceReviews
