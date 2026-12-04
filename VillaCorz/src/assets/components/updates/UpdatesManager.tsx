import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import {
    Eye,
    EyeOff,
    ImagePlus,
    Loader2,
    Megaphone,
    Pencil,
    Plus,
    Trash2,
    X,
} from 'lucide-react'
import {
    createSiteUpdate,
    deleteSiteUpdate,
    fetchAdminUpdates,
    saveSiteUpdate,
    setSiteUpdatePublished,
} from '../../../features/updates/api/updatesApi'
import type {
    SiteUpdate,
    SiteUpdateCategory,
    SiteUpdateInput,
} from '../../../features/updates/api/updatesApi'
import { getApiErrorMessage } from '../../../shared/lib/apiError'
import ConfirmDialog from '../offers/ConfirmDialog'
import { adminModalOverlayClassName } from '../ui/ModalComponents/adminModalStyles'

type UpdatesManagerProps = {
    onClose: () => void
}

const focusRing =
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc]'
const inputClass =
    'mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-[#006dfc] focus:ring-4 focus:ring-[#006dfc]/10'

const emptyForm = {
    title: '',
    category: 'update' as SiteUpdateCategory,
    content: '',
    is_published: true,
}

const UpdatesManager = ({ onClose }: UpdatesManagerProps) => {
    const [updates, setUpdates] = useState<SiteUpdate[]>([])
    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState('')
    const [notice, setNotice] = useState('')
    const [form, setForm] = useState(emptyForm)
    const [image, setImage] = useState<File | null>(null)
    const [editing, setEditing] = useState<SiteUpdate | null>(null)
    const [submitting, setSubmitting] = useState(false)
    const [busyUpdateId, setBusyUpdateId] = useState<number | null>(null)
    const [statusTarget, setStatusTarget] = useState<SiteUpdate | null>(null)
    const [deleteTarget, setDeleteTarget] = useState<SiteUpdate | null>(null)
    const [actionError, setActionError] = useState('')
    const [actionBusy, setActionBusy] = useState(false)

    const loadUpdates = useCallback(async () => {
        setLoading(true)
        setLoadError('')

        try {
            const response = await fetchAdminUpdates()
            setUpdates(response.data.data)
        } catch (error) {
            setLoadError(
                getApiErrorMessage(error, 'Unable to load updates. Please try again.'),
            )
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        void Promise.resolve().then(loadUpdates)
    }, [loadUpdates])

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (
                event.key === 'Escape' &&
                !submitting &&
                !statusTarget &&
                !deleteTarget
            ) {
                onClose()
            }
        }
        const previousOverflow = document.body.style.overflow
        document.body.style.overflow = 'hidden'
        window.addEventListener('keydown', handleKeyDown)

        return () => {
            document.body.style.overflow = previousOverflow
            window.removeEventListener('keydown', handleKeyDown)
        }
    }, [deleteTarget, onClose, statusTarget, submitting])

    const resetForm = () => {
        setEditing(null)
        setForm(emptyForm)
        setImage(null)
    }

    const beginEdit = (update: SiteUpdate) => {
        setEditing(update)
        setForm({
            title: update.title,
            category: update.category,
            content: update.content,
            is_published: update.is_published,
        })
        setImage(null)
        setNotice('')
    }

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        setSubmitting(true)
        setNotice('')
        setLoadError('')

        const input: SiteUpdateInput = {
            ...form,
            title: form.title.trim(),
            content: form.content.trim(),
            image,
        }

        try {
            const response = editing
                ? await saveSiteUpdate(editing.id, input)
                : await createSiteUpdate(input)
            setNotice(response.data.message ?? 'Update saved successfully.')
            resetForm()
            await loadUpdates()
        } catch (error) {
            setLoadError(
                getApiErrorMessage(error, 'Unable to save this update. Please try again.'),
            )
        } finally {
            setSubmitting(false)
        }
    }

    const togglePublished = async (
        update: SiteUpdate,
    ): Promise<boolean> => {
        setBusyUpdateId(update.id)
        setActionBusy(true)
        setActionError('')
        setNotice('')

        try {
            const response = await setSiteUpdatePublished(
                update.id,
                !update.is_published,
            )
            setNotice(response.data.message ?? 'Update status changed.')
            await loadUpdates()
            return true
        } catch (error) {
            setActionError(
                getApiErrorMessage(error, 'Unable to change the update status.'),
            )
            return false
        } finally {
            setBusyUpdateId(null)
            setActionBusy(false)
        }
    }

    const removeUpdate = async (update: SiteUpdate): Promise<boolean> => {
        setBusyUpdateId(update.id)
        setActionBusy(true)
        setActionError('')
        setNotice('')

        try {
            const response = await deleteSiteUpdate(update.id)
            setNotice(response.data.message ?? 'Update deleted.')
            if (editing?.id === update.id) resetForm()
            await loadUpdates()
            return true
        } catch (error) {
            setActionError(
                getApiErrorMessage(error, 'Unable to delete this update.'),
            )
            return false
        } finally {
            setBusyUpdateId(null)
            setActionBusy(false)
        }
    }

    return createPortal(
        <>
            <div
                className={`${adminModalOverlayClassName} z-[2147483647]`}
            onMouseDown={(event) => {
                if (
                    event.target === event.currentTarget &&
                    !submitting &&
                    !statusTarget &&
                    !deleteTarget
                ) {
                    onClose()
                }
            }}
        >
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="updates-manager-title"
                className="my-auto max-h-[min(calc(100dvh-var(--navbar-height,4rem)-1.5rem),48rem)] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white shadow-2xl sm:max-h-[min(calc(100dvh-var(--navbar-height,4rem)-2rem),48rem)]"
            >
                <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-100 bg-white px-5 py-4 sm:px-7">
                    <div className="flex items-center gap-3">
                        <span className="grid size-10 place-items-center rounded-xl bg-blue-50 text-[#0066ff]">
                            <Megaphone className="size-5" aria-hidden="true" />
                        </span>
                        <div>
                            <h2
                                id="updates-manager-title"
                                className="font-jakarta-serif text-xl font-bold text-slate-900"
                            >
                                Website updates
                            </h2>
                            <p className="mt-0.5 text-xs text-slate-500">
                                Publish offers and announcements on the home page.
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close updates manager"
                        className={`grid size-11 shrink-0 place-items-center rounded-full text-slate-500 hover:bg-slate-100 ${focusRing}`}
                    >
                        <X className="size-5" aria-hidden="true" />
                    </button>
                </header>

                <div className="grid gap-7 p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div className="flex items-center justify-between gap-3">
                            <h3 className="font-semibold text-slate-900">
                                {editing ? 'Edit update' : 'Create a post'}
                            </h3>
                            {editing && (
                                <button
                                    type="button"
                                    onClick={resetForm}
                                    className={`text-sm font-medium text-slate-500 hover:text-slate-800 ${focusRing}`}
                                >
                                    Cancel edit
                                </button>
                            )}
                        </div>

                        <label className="block text-sm font-medium text-slate-700">
                            Title
                            <input
                                className={inputClass}
                                value={form.title}
                                onChange={(event) =>
                                    setForm((current) => ({
                                        ...current,
                                        title: event.target.value,
                                    }))
                                }
                                maxLength={120}
                                required
                                placeholder="e.g. Summer weekend offer"
                            />
                        </label>

                        <label className="block text-sm font-medium text-slate-700">
                            Post type
                            <select
                                className={inputClass}
                                value={form.category}
                                onChange={(event) =>
                                    setForm((current) => ({
                                        ...current,
                                        category: event.target.value as SiteUpdateCategory,
                                    }))
                                }
                            >
                                <option value="update">Announcement</option>
                                <option value="offer">Special offer</option>
                            </select>
                        </label>

                        <label className="block text-sm font-medium text-slate-700">
                            Details
                            <textarea
                                className={`${inputClass} min-h-32 resize-y`}
                                value={form.content}
                                onChange={(event) =>
                                    setForm((current) => ({
                                        ...current,
                                        content: event.target.value,
                                    }))
                                }
                                maxLength={5000}
                                required
                                placeholder="Share the details with your guests..."
                            />
                        </label>

                        <label className="block text-sm font-medium text-slate-700">
                            Cover image <span className="font-normal text-slate-400">(optional, max 5 MB)</span>
                            <span className="mt-1.5 flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 px-3.5 py-2.5 text-sm text-slate-600 hover:border-blue-400">
                                <ImagePlus className="size-4 shrink-0 text-[#0066ff]" aria-hidden="true" />
                                <span className="truncate">
                                    {image?.name ??
                                        (editing?.image_url
                                            ? 'Choose a new image (current image is kept)'
                                            : 'Choose an image')}
                                </span>
                                <input
                                    type="file"
                                    accept="image/*"
                                    className="sr-only"
                                    onChange={(event) =>
                                        setImage(event.target.files?.[0] ?? null)
                                    }
                                />
                            </span>
                        </label>

                        <label className="flex min-h-11 items-center gap-2 text-sm text-slate-700">
                            <input
                                type="checkbox"
                                checked={form.is_published}
                                onChange={(event) =>
                                    setForm((current) => ({
                                        ...current,
                                        is_published: event.target.checked,
                                    }))
                                }
                                className="size-4 accent-[#0066ff]"
                            />
                            Publish on the home page
                        </label>

                        <button
                            type="submit"
                            disabled={submitting}
                            className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0066ff] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0058df] disabled:cursor-not-allowed disabled:opacity-60 ${focusRing}`}
                        >
                            {submitting ? (
                                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                            ) : editing ? (
                                <Pencil className="size-4" aria-hidden="true" />
                            ) : (
                                <Plus className="size-4" aria-hidden="true" />
                            )}
                            {submitting
                                ? 'Saving...'
                                : editing
                                  ? 'Save changes'
                                  : form.is_published
                                    ? 'Publish update'
                                    : 'Save draft'}
                        </button>
                    </form>

                    <section aria-labelledby="existing-updates-title">
                        <div className="flex items-center justify-between gap-3">
                            <h3
                                id="existing-updates-title"
                                className="font-semibold text-slate-900"
                            >
                                Existing posts
                            </h3>
                            <span className="text-xs text-slate-500">
                                {updates.length} total
                            </span>
                        </div>

                        {notice && (
                            <p role="status" className="mt-3 text-sm text-emerald-700">
                                {notice}
                            </p>
                        )}
                        {loadError && (
                            <div
                                role="alert"
                                className="mt-3 flex items-center justify-between gap-3 text-sm text-rose-700"
                            >
                                <span>{loadError}</span>
                                <button
                                    type="button"
                                    onClick={() => void loadUpdates()}
                                    className={`shrink-0 font-semibold underline ${focusRing}`}
                                >
                                    Retry
                                </button>
                            </div>
                        )}

                        {loading ? (
                            <p role="status" className="py-8 text-center text-sm text-slate-500">
                                Loading posts...
                            </p>
                        ) : updates.length === 0 ? (
                            <p className="py-8 text-center text-sm text-slate-500">
                                No posts yet. Create your first update.
                            </p>
                        ) : (
                            <ul className="mt-3 max-h-[30rem] space-y-3 overflow-y-auto pr-1">
                                {updates.map((update) => (
                                    <li
                                        key={update.id}
                                        className="rounded-xl border border-slate-200 p-3"
                                    >
                                        <div className="flex gap-3">
                                            {update.image_url ? (
                                                <img
                                                    src={update.image_url}
                                                    alt=""
                                                    className="size-16 shrink-0 rounded-lg object-cover"
                                                />
                                            ) : (
                                                <span className="grid size-16 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-blue-100 to-indigo-200 text-[#0066ff]">
                                                    <Megaphone className="size-6" aria-hidden="true" />
                                                </span>
                                            )}
                                            <div className="min-w-0 flex-1">
                                                <p className="truncate text-sm font-semibold text-slate-900">
                                                    {update.title}
                                                </p>
                                                <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">
                                                    {update.content}
                                                </p>
                                                <span
                                                    className={`mt-2 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                                                        update.is_published
                                                            ? 'bg-emerald-50 text-emerald-700'
                                                            : 'bg-slate-100 text-slate-600'
                                                    }`}
                                                >
                                                    {update.is_published ? 'Published' : 'Draft'}
                                                </span>
                                            </div>
                                        </div>
                                        <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-2">
                                            <button
                                                type="button"
                                                onClick={() => beginEdit(update)}
                                                className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-100 ${focusRing}`}
                                            >
                                                <Pencil className="size-3.5" aria-hidden="true" />
                                                Edit
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setActionError('')
                                                    setStatusTarget(update)
                                                }}
                                                disabled={busyUpdateId === update.id}
                                                className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[#0058df] hover:bg-blue-50 disabled:opacity-50 ${focusRing}`}
                                            >
                                                {busyUpdateId === update.id ? (
                                                    <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                                                ) : update.is_published ? (
                                                    <EyeOff className="size-3.5" aria-hidden="true" />
                                                ) : (
                                                    <Eye className="size-3.5" aria-hidden="true" />
                                                )}
                                                {update.is_published ? 'Hide' : 'Publish'}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setActionError('')
                                                    setDeleteTarget(update)
                                                }}
                                                disabled={busyUpdateId === update.id}
                                                className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50 ${focusRing}`}
                                            >
                                                <Trash2 className="size-3.5" aria-hidden="true" />
                                                Delete
                                            </button>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                </div>
            </section>
        </div>

            {statusTarget && (
                <ConfirmDialog
                    title={
                        statusTarget.is_published
                            ? `Hide "${statusTarget.title}"`
                            : `Publish "${statusTarget.title}"`
                    }
                    description={
                        statusTarget.is_published
                            ? 'This removes the post from the public home page. You can publish it again at any time.'
                            : 'This makes the post visible on the public home page immediately.'
                    }
                    confirmLabel={
                        statusTarget.is_published
                            ? 'Hide from site'
                            : 'Publish post'
                    }
                    loadingLabel={
                        statusTarget.is_published
                            ? 'Hiding...'
                            : 'Publishing...'
                    }
                    confirmVariant={
                        statusTarget.is_published ? 'danger' : 'primary'
                    }
                    loading={actionBusy}
                    error={actionError}
                    icon={
                        statusTarget.is_published ? (
                            <EyeOff className="size-5" aria-hidden="true" />
                        ) : (
                            <Eye className="size-5" aria-hidden="true" />
                        )
                    }
                    summary={[
                        {
                            label: 'Post type',
                            value:
                                statusTarget.category === 'offer'
                                    ? 'Special offer'
                                    : 'Announcement',
                        },
                        {
                            label: 'Visibility',
                            value: statusTarget.is_published
                                ? 'Published'
                                : 'Draft',
                        },
                    ]}
                    onCancel={() => {
                        if (!actionBusy) {
                            setStatusTarget(null)
                            setActionError('')
                        }
                    }}
                    onConfirm={() => {
                        void togglePublished(statusTarget).then((ok) => {
                            if (ok) setStatusTarget(null)
                        })
                    }}
                />
            )}

            {deleteTarget && (
                <ConfirmDialog
                    title={`Delete “${deleteTarget.title}”?`}
                    description="This permanently removes the post and its cover image. This action cannot be undone."
                    confirmLabel="Delete permanently"
                    loadingLabel="Deleting…"
                    loading={actionBusy}
                    error={actionError}
                    summary={[
                        {
                            label: 'Post type',
                            value:
                                deleteTarget.category === 'offer'
                                    ? 'Special offer'
                                    : 'Announcement',
                        },
                        {
                            label: 'Status',
                            value: deleteTarget.is_published
                                ? 'Published'
                                : 'Draft',
                        },
                    ]}
                    onCancel={() => {
                        if (!actionBusy) {
                            setDeleteTarget(null)
                            setActionError('')
                        }
                    }}
                    onConfirm={() => {
                        void removeUpdate(deleteTarget).then((ok) => {
                            if (ok) setDeleteTarget(null)
                        })
                    }}
                />
            )}
        </>,
        document.body,
    )
}

export default UpdatesManager
