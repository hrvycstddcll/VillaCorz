import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
    CircleAlert,
    Eye,
    EyeOff,
    MoreVertical,
    Plus,
    RefreshCw,
    Search,
    Trash2,
    X,
} from 'lucide-react'
import { money } from '../../../lib/format'
import { getApiErrorMessage } from '../../../lib/apiError'
import {
    createActivity,
    deleteActivity,
    getAdminActivities,
    updateActivity,
    updateActivityStatus,
} from '../../../services/activityService'
import type { Activity, ActivityPayload } from '../../../services/types'
import AdminSearchInput from '../admin/AdminSearchInput'
import ConfirmDialog from '../offers/ConfirmDialog'
import BackButton from '../ui/InteractiveComponents/BackButton'
import {
    adminModalBodyClassName,
    adminModalOverlayClassName,
    adminModalPanelClassName,
} from '../ui/ModalComponents/adminModalStyles'
import { stateMascots } from '../ui/ModalComponents/stateModalConfig'

const focusRing =
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc]'

const fallbackImage =
    'https://res.cloudinary.com/ql4hruc3/image/upload/v1795364279/villacorz/ui/src/assets/images/wholevilla.png'

type Notice = { tone: 'success' | 'error'; message: string }

type ActivityModalProps = {
    activity: Activity | null
    onClose: () => void
    onSaved: (message: string) => void
}

export const ActivityModal = ({
    activity,
    onClose,
    onSaved,
}: ActivityModalProps) => {
    const isEditing = activity !== null
    const [name, setName] = useState(activity?.name ?? '')
    const [description, setDescription] = useState(activity?.description ?? '')
    const [price, setPrice] = useState(
        activity ? String(Number(activity.price)) : '',
    )
    const [isActive, setIsActive] = useState(activity?.is_active ?? true)
    const [image, setImage] = useState<File | null>(null)
    const objectUrl = useMemo(
        () => (image ? URL.createObjectURL(image) : null),
        [image],
    )
    const preview = objectUrl ?? activity?.image_url ?? null
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')
    const inputRef = useRef<HTMLInputElement>(null)

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && !saving) onClose()
        }
        document.addEventListener('keydown', onKeyDown)
        return () => document.removeEventListener('keydown', onKeyDown)
    }, [onClose, saving])

    useEffect(
        () => () => {
            if (objectUrl) URL.revokeObjectURL(objectUrl)
        },
        [objectUrl],
    )

    const save = async () => {
        if (!name.trim()) {
            setError('Activity name is required.')
            return
        }
        if (!price || Number(price) < 0 || Number.isNaN(Number(price))) {
            setError('Enter a valid price of 0 or more.')
            return
        }

        const payload: ActivityPayload = {
            name: name.trim(),
            description: description.trim(),
            price,
            is_active: isActive,
            image,
        }

        setSaving(true)
        setError('')

        try {
            if (isEditing) {
                await updateActivity(activity.id, payload)
                onSaved('Activity updated. It is now live for customers.')
            } else {
                await createActivity(payload)
                onSaved('Activity added. It is now live for customers.')
            }
            onClose()
        } catch (saveError) {
            setError(
                getApiErrorMessage(
                    saveError,
                    'Unable to save the activity. Please try again.',
                ),
            )
        } finally {
            setSaving(false)
        }
    }

    return (
        <div
            className={`${adminModalOverlayClassName} z-[70]`}
            onMouseDown={(event) => {
                if (event.target === event.currentTarget && !saving) onClose()
            }}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="activity-modal-heading"
                className={`${adminModalPanelClassName} max-w-lg`}
            >
                <div className="flex shrink-0 items-start justify-between gap-3 px-5 pt-5 sm:px-6 sm:pt-6">
                    <div className="min-w-0">
                        <h2
                            id="activity-modal-heading"
                            className="font-jakarta text-xl font-bold tracking-[-0.02em] text-slate-950 sm:text-2xl"
                        >
                            {isEditing ? 'Edit activity' : 'Add activity'}
                        </h2>
                        <p className="mt-1 font-poppins text-sm text-slate-500">
                            Enable it to show up instantly in Step 2 for customers.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={saving}
                        aria-label="Close activity form"
                        className={`grid size-11 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-50 ${focusRing}`}
                    >
                        <X className="size-4" aria-hidden="true" />
                    </button>
                </div>

                <div className={`${adminModalBodyClassName} space-y-4`}>
                    <label className="block">
                        <span className="block text-xs font-semibold text-slate-700 sm:text-sm">
                            Name <span aria-hidden="true">*</span>
                        </span>
                        <input
                            value={name}
                            maxLength={120}
                            onChange={(event) => setName(event.target.value)}
                            className={`mt-1.5 min-h-12 w-full rounded-lg border border-slate-200 px-3 text-base outline-none focus:border-[#006dfc] focus:ring-1 focus:ring-[#006dfc] lg:text-sm ${focusRing}`}
                        />
                    </label>

                    <label className="block">
                        <span className="block text-xs font-semibold text-slate-700 sm:text-sm">
                            Description
                        </span>
                        <textarea
                            value={description}
                            maxLength={2000}
                            rows={6}
                            onChange={(event) => setDescription(event.target.value)}
                            className={`mt-1.5 min-h-40 w-full rounded-lg border border-slate-200 px-3 py-2 text-base outline-none focus:border-[#006dfc] focus:ring-1 focus:ring-[#006dfc] ${focusRing}`}
                        />
                    </label>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <label className="block">
                            <span className="block text-xs font-semibold text-slate-700 sm:text-sm">
                                Price per head (PHP) <span aria-hidden="true">*</span>
                            </span>
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={price}
                                onChange={(event) => setPrice(event.target.value)}
                                className={`mt-1.5 min-h-12 w-full rounded-lg border border-slate-200 px-3 text-base outline-none focus:border-[#006dfc] focus:ring-1 focus:ring-[#006dfc] lg:text-sm ${focusRing}`}
                            />
                        </label>

                        <label className="flex min-h-12 items-end gap-2 pb-1">
                            <input
                                type="checkbox"
                                checked={isActive}
                                onChange={(event) => setIsActive(event.target.checked)}
                                className="size-5 accent-[#006dfc]"
                            />
                            <span className="font-poppins text-sm text-slate-700">
                                Enabled (visible to customers)
                            </span>
                        </label>
                    </div>

                    <div>
                        <span className="block text-xs font-semibold text-slate-700 sm:text-sm">
                            Image
                        </span>
                        <div className="mt-1.5 flex items-center gap-3">
                            <img
                                src={preview || fallbackImage}
                                alt="Activity preview"
                                className="size-16 shrink-0 rounded-lg object-cover ring-1 ring-inset ring-black/5"
                            />
                            <div className="min-w-0 flex-1">
                                <input
                                    ref={inputRef}
                                    type="file"
                                    accept="image/*"
                                    onChange={(event) =>
                                        setImage(event.target.files?.[0] ?? null)
                                    }
                                    className="block w-full min-w-0 text-base text-slate-500 file:mr-2 file:min-h-11 file:rounded-md file:border-0 file:bg-[#eff6ff] file:px-3 file:text-sm file:font-semibold file:text-[#006dfc] lg:text-sm"
                                />
                                <p className="mt-1 font-poppins text-xs leading-5 text-slate-500">
                                    JPG, PNG, or WebP up to 5 MB. Uploaded to Cloudinary.
                                </p>
                            </div>
                        </div>
                    </div>

                    {error && (
                        <p
                            role="alert"
                            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-3 font-poppins text-sm text-rose-800"
                        >
                            {error}
                        </p>
                    )}
                </div>

                <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={saving}
                        className={`min-h-11 rounded-lg border border-slate-200 px-4 font-poppins text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50 ${focusRing}`}
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={() => void save()}
                        disabled={saving}
                        className={`inline-flex min-h-11 items-center justify-center rounded-lg bg-[#006dfc] px-5 font-poppins text-sm font-semibold text-white hover:bg-[#005bd4] disabled:cursor-wait disabled:bg-slate-400 ${focusRing}`}
                    >
                        {saving ? 'Saving…' : isEditing ? 'Save changes' : 'Add activity'}
                    </button>
                </div>
            </div>
        </div>
    )
}

const ManageActivities = () => {
    const [activities, setActivities] = useState<Activity[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [notice, setNotice] = useState<Notice | null>(null)
    const [editing, setEditing] = useState<Activity | null>(null)
    const [modalOpen, setModalOpen] = useState(false)
    const [busyId, setBusyId] = useState<number | null>(null)
    const [statusTarget, setStatusTarget] = useState<Activity | null>(null)
    const [deleteTarget, setDeleteTarget] = useState<Activity | null>(null)
    const [actionError, setActionError] = useState('')
    const [search, setSearch] = useState('')

    const load = useCallback(
        async ({ silent = false }: { silent?: boolean } = {}) => {
            if (!silent) setLoading(true)
            setError('')
            try {
                const response = await getAdminActivities()
                setActivities(response.data.data ?? [])
            } catch (loadError) {
                setError(
                    getApiErrorMessage(
                        loadError,
                        'Unable to load activities. Please try again.',
                    ),
                )
            } finally {
                if (!silent) setLoading(false)
            }
        },
        [],
    )

    useEffect(() => {
        void Promise.resolve().then(() => load())
    }, [load])

    useEffect(() => {
        const refresh = () => {
            if (document.visibilityState === 'hidden') return
            void load({ silent: true })
        }

        const interval = window.setInterval(refresh, 30000)

        window.addEventListener('focus', refresh)
        document.addEventListener('visibilitychange', refresh)

        return () => {
            window.clearInterval(interval)
            window.removeEventListener('focus', refresh)
            document.removeEventListener('visibilitychange', refresh)
        }
    }, [load])

    useEffect(() => {
        if (!notice) return
        const timeout = window.setTimeout(() => setNotice(null), 4500)
        return () => window.clearTimeout(timeout)
    }, [notice])

    const counts = useMemo(
        () => ({
            all: activities.length,
            active: activities.filter((activity) => activity.is_active).length,
            inactive: activities.filter((activity) => !activity.is_active).length,
        }),
        [activities],
    )

    const visibleActivities = useMemo(() => {
        const normalizedSearch = search.trim().toLocaleLowerCase()
        if (!normalizedSearch) return activities
        return activities.filter((activity) =>
            `${activity.name} ${activity.description ?? ''}`
                .toLocaleLowerCase()
                .includes(normalizedSearch),
        )
    }, [activities, search])

    const toggleStatus = async (activity: Activity): Promise<boolean> => {
        setBusyId(activity.id)
        setActionError('')
        try {
            const response = await updateActivityStatus(
                activity.id,
                !activity.is_active,
            )
            setActivities((current) =>
                current.map((item) =>
                    item.id === activity.id ? response.data.data : item,
                ),
            )
            setNotice({
                tone: 'success',
                message:
                    response.data.message ??
                    (activity.is_active
                        ? 'Activity disabled. It is hidden from customers.'
                        : 'Activity enabled. It is now visible to customers.'),
            })
            return true
        } catch (toggleError) {
            setActionError(
                getApiErrorMessage(
                    toggleError,
                    'Unable to update the activity status.',
                ),
            )
            return false
        } finally {
            setBusyId(null)
        }
    }

    const remove = async (activity: Activity): Promise<boolean> => {
        setBusyId(activity.id)
        setActionError('')
        try {
            await deleteActivity(activity.id)
            setActivities((current) =>
                current.filter((item) => item.id !== activity.id),
            )
            setNotice({
                tone: 'success',
                message: `${activity.name} was deleted.`,
            })
            return true
        } catch (deleteError) {
            setActionError(
                getApiErrorMessage(
                    deleteError,
                    'Unable to delete the activity.',
                ),
            )
            return false
        } finally {
            setBusyId(null)
        }
    }

    return (
        <main className="min-h-screen bg-white pb-12 text-slate-900">
            <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
                <section className="flex flex-col gap-5 rounded-[20px] bg-[#0066FF] p-6 text-white shadow-[0_12px_32px_rgba(0,102,255,0.22)] sm:p-8 md:flex-row md:items-center md:justify-between">
                    <div className="min-w-0">
                        <h1 className="font-jakarta-serif text-3xl font-bold leading-[1.05] tracking-tight sm:text-4xl">
                            Manage activities
                        </h1>
                        <p className="mt-2 max-w-lg text-xs leading-5 text-white/85 sm:text-sm sm:leading-6">
                            Add paid add-ons for the booking stepper. Upload an image,
                            set a price, and enable it to make it available to guests.
                        </p>
                    </div>
                    <div className="shrink-0 text-center md:min-w-40">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/75">
                            Active activities
                        </p>
                        <p className="mt-2 font-jakarta-serif text-[60px] font-extrabold leading-none tracking-tight tabular-nums">
                            {counts.active}
                        </p>
                    </div>
                </section>

                <div className="rounded-2xl border border-[rgba(0,0,0,0.06)] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.025)]">
                    <div className="flex flex-col gap-3 p-3 sm:p-4">
                        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500">
                                <BackButton
                                    fallback="/websiteManager"
                                    label="Back"
                                    showIcon={false}
                                    variant="secondary"
                                    className="mr-1"
                                />
                                <span className="rounded-full bg-slate-100 px-3 py-1.5">
                                    All: {counts.all}
                                </span>
                                <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-emerald-700">
                                    Enabled: {counts.active}
                                </span>
                                <span className="rounded-full bg-slate-100 px-3 py-1.5">
                                    Disabled: {counts.inactive}
                                </span>
                            </div>
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                                <AdminSearchInput
                                    id="activity-search"
                                    className="w-full sm:min-w-52"
                                    label="Search activities"
                                    placeholder="Name or description"
                                    value={search}
                                    onChange={setSearch}
                                />
                                <div className="flex flex-wrap gap-2">
                                    <button
                                        type="button"
                                        onClick={() => void load()}
                                        className={`inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-600 hover:bg-slate-50 ${focusRing}`}
                                    >
                                        <RefreshCw className="size-4" aria-hidden="true" />
                                        Refresh
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setEditing(null)
                                            setModalOpen(true)
                                        }}
                                        className={`inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#0066FF]/30 bg-[#0066FF] px-4 text-xs font-semibold text-white hover:bg-[#005bd4] ${focusRing}`}
                                    >
                                        <Plus className="size-4" aria-hidden="true" />
                                        Add activity
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {notice && (
                    <div
                        role={notice.tone === 'error' ? 'alert' : 'status'}
                        className={`flex min-h-11 items-center gap-3 text-sm ${
                            notice.tone === 'error'
                                ? 'text-rose-700'
                                : 'text-emerald-700'
                        }`}
                    >
                        <span className="flex-1">{notice.message}</span>
                        <button
                            type="button"
                            onClick={() => setNotice(null)}
                            aria-label="Dismiss notification"
                            className={`inline-grid size-11 place-items-center rounded-lg hover:bg-slate-100 ${focusRing}`}
                        >
                            <X className="size-4" aria-hidden="true" />
                        </button>
                    </div>
                )}

                {error && (
                    <div
                        role="alert"
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
                    >
                        <span className="inline-flex items-center gap-2">
                            <CircleAlert className="size-4" aria-hidden="true" />
                            {error}
                        </span>
                        <button
                            type="button"
                            onClick={() => void load()}
                            className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-xs font-semibold hover:bg-rose-100 ${focusRing}`}
                        >
                            <RefreshCw className="size-4" aria-hidden="true" />
                            Retry
                        </button>
                    </div>
                )}

                {loading ? (
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        <p role="status" className="sr-only">
                            Loading activities…
                        </p>
                        {[1, 2, 3].map((item) => (
                            <div
                                key={item}
                                aria-hidden="true"
                                className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[rgba(0,0,0,0.06)] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
                            >
                                <div className="h-36 animate-pulse bg-slate-200 motion-reduce:animate-none" />
                                <div className="flex flex-1 flex-col gap-4 p-4 sm:p-5">
                                    <div className="space-y-2">
                                        <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
                                        <div className="h-2.5 w-full animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
                                        <div className="h-2.5 w-4/5 animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
                                    </div>
                                    <div className="mt-auto flex items-center justify-between gap-3 border-t border-[rgba(0,0,0,0.06)] pt-3">
                                        <div className="h-6 w-24 animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
                                        <div className="size-11 animate-pulse rounded-lg bg-slate-200 motion-reduce:animate-none" />
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : activities.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 p-10 text-center">
                        <img
                            src={stateMascots.empty}
                            alt=""
                            aria-hidden="true"
                            className="mx-auto size-16 object-contain sm:size-20"
                            loading="lazy"
                            decoding="async"
                        />
                        <p className="mt-3 font-jakarta text-base font-semibold text-slate-900">
                            No activities yet
                        </p>
                        <p className="mt-1 font-poppins text-sm text-slate-500">
                            Add your first activity to show it in the customer booking
                            stepper.
                        </p>
                        <button
                            type="button"
                            onClick={() => {
                                setEditing(null)
                                setModalOpen(true)
                            }}
                            className={`mt-4 min-h-11 rounded-lg bg-[#0066FF] px-5 font-poppins text-sm font-semibold text-white ${focusRing}`}
                        >
                            Add activity
                        </button>
                    </div>
                ) : visibleActivities.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 p-10 text-center">
                        <Search className="mx-auto size-8 text-slate-400" aria-hidden="true" />
                        <p className="mt-3 font-jakarta text-base font-semibold text-slate-900">
                            No matching activities
                        </p>
                        <p className="mt-1 font-poppins text-sm text-slate-500">
                            Try another name or description.
                        </p>
                        <button
                            type="button"
                            onClick={() => setSearch('')}
                            className={`mt-4 min-h-11 rounded-lg border border-slate-200 px-5 font-poppins text-sm font-semibold text-slate-600 hover:bg-slate-50 ${focusRing}`}
                        >
                            Clear search
                        </button>
                    </div>
                ) : (
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {visibleActivities.map((activity) => (
                            <article
                                key={activity.id}
                                className="relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[rgba(0,0,0,0.06)] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition hover:border-[#0066FF]/25 hover:shadow-[0_12px_32px_rgba(0,0,0,0.08)]"
                            >
                                <button
                                    type="button"
                                    aria-label={`Edit ${activity.name}`}
                                    disabled={busyId === activity.id}
                                    onClick={() => {
                                        setEditing(activity)
                                        setModalOpen(true)
                                    }}
                                    className={`flex min-h-full w-full flex-1 flex-col text-left disabled:cursor-wait ${focusRing}`}
                                >
                                    <div className="relative h-36 w-full overflow-hidden bg-slate-100">
                                        <img
                                            src={activity.image_url || fallbackImage}
                                            alt=""
                                            loading="lazy"
                                            className="size-full object-cover"
                                        />
                                        <span
                                            className={`absolute right-2 top-2 rounded-full px-2.5 py-1 font-poppins text-[10px] font-semibold uppercase tracking-wide ${
                                                activity.is_active
                                                    ? 'bg-emerald-600 text-white'
                                                    : 'bg-slate-700 text-white'
                                            }`}
                                        >
                                            {activity.is_active ? 'Enabled' : 'Disabled'}
                                        </span>
                                    </div>
                                    <div className="flex flex-1 flex-col gap-4 p-4 sm:p-5">
                                        <div>
                                            <h2 className="font-jakarta text-sm font-semibold text-slate-950 sm:text-base">
                                                {activity.name}
                                            </h2>
                                            <p className="mt-1 font-poppins text-[13px] leading-relaxed text-slate-500">
                                                {activity.description || 'No description added.'}
                                            </p>
                                        </div>
                                        <div className="mt-auto border-t border-[rgba(0,0,0,0.06)] pt-3 pr-14">
                                            <p className="font-jakarta text-lg font-semibold tabular-nums text-[#0066FF]">
                                                {money(Number(activity.price))}
                                                <span className="ml-1.5 text-sm font-medium text-slate-500">
                                                    per head
                                                </span>
                                            </p>
                                        </div>
                                    </div>
                                </button>
                                <details className="absolute bottom-4 right-4 z-20">
                                    <summary
                                        aria-label={`${activity.name} actions`}
                                        aria-disabled={busyId === activity.id}
                                        className={`grid size-11 cursor-pointer list-none place-items-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:border-[#0066FF]/40 hover:bg-[#0066FF]/5 hover:text-[#0058df] [&::-webkit-details-marker]:hidden ${focusRing}`}
                                    >
                                        <MoreVertical className="size-5" aria-hidden="true" />
                                        <span className="sr-only">
                                            {activity.name} actions
                                        </span>
                                    </summary>
                                    <div className="absolute bottom-full right-0 z-30 mb-1 w-48 overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
                                        <button
                                            type="button"
                                            disabled={busyId === activity.id}
                                            onClick={(event) => {
                                                event.currentTarget.closest('details')?.removeAttribute('open')
                                                setActionError('')
                                                setStatusTarget(activity)
                                            }}
                                            className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 ${focusRing}`}
                                        >
                                            {activity.is_active ? (
                                                <EyeOff className="size-4" aria-hidden="true" />
                                            ) : (
                                                <Eye className="size-4" aria-hidden="true" />
                                            )}
                                            {activity.is_active ? 'Disable activity' : 'Enable activity'}
                                        </button>
                                        <button
                                            type="button"
                                            disabled={busyId === activity.id}
                                            onClick={(event) => {
                                                event.currentTarget.closest('details')?.removeAttribute('open')
                                                setActionError('')
                                                setDeleteTarget(activity)
                                            }}
                                            className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50 ${focusRing}`}
                                        >
                                            <Trash2 className="size-4" aria-hidden="true" />
                                            Delete activity
                                        </button>
                                    </div>
                                </details>
                            </article>
                        ))}
                    </div>
                )}
            </div>

            {modalOpen && (
                <ActivityModal
                    activity={editing}
                    onClose={() => setModalOpen(false)}
                    onSaved={(message) => {
                        setNotice({ tone: 'success', message })
                        void load({ silent: true })
                    }}
                />
            )}

            {statusTarget && (
                <ConfirmDialog
                    title={
                        statusTarget.is_active
                            ? `Disable “${statusTarget.name}”?`
                            : `Enable “${statusTarget.name}”?`
                    }
                    description={
                        statusTarget.is_active
                            ? 'This hides the activity from the booking stepper. Guests who already booked it keep their snapshot, and you can enable it again later.'
                            : 'This makes the activity available to guests in the booking stepper again.'
                    }
                    confirmLabel={
                        statusTarget.is_active
                            ? 'Disable activity'
                            : 'Enable activity'
                    }
                    loadingLabel={
                        statusTarget.is_active ? 'Disabling…' : 'Enabling…'
                    }
                    confirmVariant={
                        statusTarget.is_active ? 'danger' : 'primary'
                    }
                    loading={busyId === statusTarget.id}
                    error={actionError}
                    icon={
                        statusTarget.is_active ? (
                            <EyeOff className="size-5" aria-hidden="true" />
                        ) : (
                            <Eye className="size-5" aria-hidden="true" />
                        )
                    }
                    summary={[
                        {
                            label: 'Price',
                            value: `${money(Number(statusTarget.price))} / head`,
                            mono: true,
                        },
                    ]}
                    onCancel={() => {
                        if (busyId === null) {
                            setStatusTarget(null)
                            setActionError('')
                        }
                    }}
                    onConfirm={() => {
                        void toggleStatus(statusTarget).then((ok) => {
                            if (ok) setStatusTarget(null)
                        })
                    }}
                />
            )}

            {deleteTarget && (
                <ConfirmDialog
                    title={`Delete “${deleteTarget.name}”?`}
                    description="This permanently removes the activity and its stored image. Existing bookings keep their snapshot, but customers will no longer see it."
                    confirmLabel="Delete permanently"
                    loadingLabel="Deleting…"
                    loading={busyId === deleteTarget.id}
                    error={actionError}
                    icon={<Trash2 className="size-5" aria-hidden="true" />}
                    summary={[
                        {
                            label: 'Price',
                            value: `${money(Number(deleteTarget.price))} / head`,
                            mono: true,
                        },
                        {
                            label: 'Status',
                            value: deleteTarget.is_active
                                ? 'Enabled'
                                : 'Disabled',
                        },
                    ]}
                    onCancel={() => {
                        if (busyId === null) {
                            setDeleteTarget(null)
                            setActionError('')
                        }
                    }}
                    onConfirm={() => {
                        void remove(deleteTarget).then((ok) => {
                            if (ok) setDeleteTarget(null)
                        })
                    }}
                />
            )}
        </main>
    )
}

export default ManageActivities
