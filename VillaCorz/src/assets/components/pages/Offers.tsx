import {
    useCallback,
    useEffect,
    useMemo,
    useState,
} from 'react'
import axios from 'axios'
import {
    Archive,
    CalendarCheck,
    CalendarDays,
    CircleAlert,
    ImageOff,
    ListChecks,
    Megaphone,
    MoreVertical,
    Pencil,
    Plus,
    RefreshCw,
    RotateCcw,
    Search,
    Trash2,
    X,
} from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { money } from '../../../lib/format'
import { phtDateKey } from '../../../lib/stayDateTime'
import type { Amenity, Service } from '../../../services/types'
import { getAmenities } from '../../../services/amenityService'
import { getDashboard } from '../../../services/dashboardService'
import {
    deleteService,
    getServices,
    updateServiceStatus,
} from '../../../services/serviceService'
import type { DashboardSummary } from '../../../services/types'
import AdminCard from '../admin/AdminCard'
import AdminEmptyState from '../admin/AdminEmptyState'
import AdminSearchInput from '../admin/AdminSearchInput'
import GlideSelect from '../ui/ReactBits/GlideSelect'
import RubberSegment from '../ui/ReactBits/RubberSegment'
import { adminSegmentTheme } from '../ui/ReactBits/adminSegmentTheme'
import AmenityManager from '../offers/AmenityManager'
import ConfirmDialog from '../offers/ConfirmDialog'
import OfferFormModal from '../offers/OfferFormModal'
import UpdatesManager from '../updates/UpdatesManager'

type OfferFilter = 'all' | 'active' | 'inactive' | 'promotion'
type OfferSort = 'name' | 'bookings' | 'revenue' | 'rating'
type Notice = { tone: 'success' | 'error'; message: string }

const focusRing =
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc]'
const numberFormatter = new Intl.NumberFormat('en-PH')
const localDateKey = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const filters: Array<{ value: OfferFilter; label: string }> = [
    { value: 'all', label: 'All offers' },
    { value: 'active', label: 'Active' },
    { value: 'inactive', label: 'Archived' },
    { value: 'promotion', label: 'On promotion' },
]
const sortOptions: Array<{ value: OfferSort; label: string }> = [
    { value: 'name', label: 'Name' },
    { value: 'bookings', label: '30-day bookings' },
    { value: 'revenue', label: '30-day revenue' },
    { value: 'rating', label: 'Rating' },
]

const getErrorMessage = (
    error: unknown,
    fallback = 'Unable to load offers. Please try again.',
) => {
    if (axios.isAxiosError(error)) {
        if (error.response?.status === 401) return 'Your session has expired. Please sign in again.'
        if (error.response?.status === 403) return 'You do not have permission to manage offers.'
        const data = error.response?.data as { message?: string } | undefined
        if (data?.message) return data.message
    }

    return fallback
}

const serviceMetrics = (summary: DashboardSummary | null, service: Service) =>
    summary?.offer_metrics.find((metric) => metric.service_id === service.id)

const offerStatus = (service: Service) => {
    if (service.status === 'inactive') return 'Archived'
    if (
        service.weekday_discount_type !== null ||
        service.weekend_discount_type !== null
    ) {
        return 'On promotion'
    }
    return 'Active'
}

type OfferActionsMenuProps = {
    service: Service
    archived: boolean
    onCheckAvailability: () => void
    onArchive: () => void
    onDelete: () => void
}

const OfferActionsMenu = ({
    service,
    archived,
    onCheckAvailability,
    onArchive,
    onDelete,
}: OfferActionsMenuProps) => {
    const [opensAbove, setOpensAbove] = useState(false)

    return (
        <details
            className="relative shrink-0"
            onToggle={(event) => {
                const details = event.currentTarget

                if (!details.open) {
                    setOpensAbove(false)
                    return
                }

                const summary = details.querySelector('summary')
                const menu = details.querySelector<HTMLElement>(
                    '[data-offer-actions-menu]',
                )

                if (!summary || !menu) return

                const summaryRect = summary.getBoundingClientRect()
                const menuHeight = menu.getBoundingClientRect().height
                const spaceBelow = window.innerHeight - summaryRect.bottom
                const spaceAbove = summaryRect.top

                setOpensAbove(
                    spaceBelow < menuHeight + 8 && spaceAbove > spaceBelow,
                )
            }}
        >
            <summary
                aria-label={`${service.name} actions`}
                className={`grid size-11 cursor-pointer list-none place-items-center rounded-lg border border-slate-200 text-slate-700 transition hover:border-[#0066FF]/40 hover:bg-[#0066FF]/5 hover:text-[#0058df] [&::-webkit-details-marker]:hidden ${focusRing}`}
            >
                <MoreVertical className="size-5" aria-hidden="true" />
                <span className="sr-only">{service.name} actions</span>
            </summary>
            <div
                data-offer-actions-menu
                className={`absolute end-0 z-50 max-h-[calc(100dvh-1rem)] w-48 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg ${
                    opensAbove ? 'bottom-full mb-1' : 'top-full mt-1'
                }`}
            >
                <button
                    type="button"
                    onClick={(event) => {
                        event.currentTarget.closest('details')?.removeAttribute('open')
                        onCheckAvailability()
                    }}
                    className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-start text-sm font-medium text-slate-700 hover:bg-slate-50 ${focusRing}`}
                >
                    <CalendarDays className="size-4" aria-hidden="true" />
                    Check availability
                </button>
                <button
                    type="button"
                    onClick={(event) => {
                        event.currentTarget.closest('details')?.removeAttribute('open')
                        onArchive()
                    }}
                    className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-start text-sm font-medium text-slate-700 hover:bg-slate-50 ${focusRing}`}
                >
                    {archived ? (
                        <RotateCcw className="size-4" aria-hidden="true" />
                    ) : (
                        <Archive className="size-4" aria-hidden="true" />
                    )}
                    {archived ? 'Restore offer' : 'Archive offer'}
                </button>
                <button
                    type="button"
                    onClick={(event) => {
                        event.currentTarget.closest('details')?.removeAttribute('open')
                        onDelete()
                    }}
                    className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-start text-sm font-medium text-rose-700 hover:bg-rose-50 ${focusRing}`}
                >
                    <Trash2 className="size-4" aria-hidden="true" />
                    Delete offer
                </button>
            </div>
        </details>
    )
}

const Offers = () => {
    const [searchParams, setSearchParams] = useSearchParams()
    const filter = (filters.some((item) => item.value === searchParams.get('status'))
        ? searchParams.get('status')
        : 'all') as OfferFilter
    const sort = (sortOptions.some((item) => item.value === searchParams.get('sort'))
        ? searchParams.get('sort')
        : 'name') as OfferSort
    const search = searchParams.get('search') ?? ''
    const [services, setServices] = useState<Service[]>([])
    const [amenities, setAmenities] = useState<Amenity[]>([])
    const [summary, setSummary] = useState<DashboardSummary | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [notice, setNotice] = useState<Notice | null>(null)
    const [formOpen, setFormOpen] = useState(false)
    const [updatesManagerOpen, setUpdatesManagerOpen] = useState(false)
    const [amenityManagerOpen, setAmenityManagerOpen] = useState(false)
    const [editingService, setEditingService] = useState<Service | null>(null)
    const [deletingService, setDeletingService] = useState<Service | null>(null)
    const [deleteError, setDeleteError] = useState('')
    const [deleting, setDeleting] = useState(false)
    const [archiveTarget, setArchiveTarget] = useState<Service | null>(null)
    const [archiveError, setArchiveError] = useState('')
    const [archiving, setArchiving] = useState(false)
    const [selectedCalendar, setSelectedCalendar] = useState<Service | null>(null)
    const [selectedOverview, setSelectedOverview] = useState<Service | null>(null)

    const loadData = useCallback(async () => {
        setLoading(true)
        setError('')
        try {
            const [serviceResponse, dashboardResponse, amenityResponse] =
                await Promise.all([
                    getServices(),
                    getDashboard('month', { includeForecast: false }),
                    getAmenities().catch(() => null),
                ])
            const nextServices = serviceResponse.data.data ?? []
            setServices(nextServices)
            setSummary(dashboardResponse.data.data)
            if (amenityResponse) {
                setAmenities(amenityResponse.data.data ?? [])
            }
        } catch (loadFailure) {
            setError(getErrorMessage(loadFailure))
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        void Promise.resolve().then(loadData)
    }, [loadData])

    useEffect(() => {
        if (!notice) return
        const timeout = window.setTimeout(() => setNotice(null), 5000)
        return () => window.clearTimeout(timeout)
    }, [notice])

    const updateParams = (updates: Record<string, string | null>) => {
        const next = new URLSearchParams(searchParams)
        Object.entries(updates).forEach(([key, value]) => {
            if (value) next.set(key, value)
            else next.delete(key)
        })
        setSearchParams(next, { replace: true })
    }

    const activeCount = services.filter((service) => service.status === 'active').length
    const metricsUnavailable = loading || (error !== '' && services.length === 0)
    const onSaleCount = services.filter(
        (service) =>
            service.weekday_discount_type !== null ||
            service.weekend_discount_type !== null,
    ).length

    const visibleServices = useMemo(() => {
        const normalizedSearch = search.trim().toLocaleLowerCase()
        return services
            .filter((service) => {
                if (filter === 'all') return true
                if (filter === 'promotion') {
                    return service.weekday_discount_type !== null ||
                        service.weekend_discount_type !== null
                }
                return service.status === filter
            })
            .filter((service) =>
                normalizedSearch
                    ? `${service.name} ${service.kind}`.toLocaleLowerCase().includes(normalizedSearch)
                    : true,
            )
            .sort((left, right) => {
                if (sort === 'name') return left.name.localeCompare(right.name)
                const leftMetrics = serviceMetrics(summary, left)
                const rightMetrics = serviceMetrics(summary, right)
                if (sort === 'bookings') return (rightMetrics?.bookings ?? 0) - (leftMetrics?.bookings ?? 0)
                if (sort === 'revenue') return (rightMetrics?.revenue ?? 0) - (leftMetrics?.revenue ?? 0)
                return (Number(rightMetrics?.rating ?? right.rating_average ?? 0) -
                    Number(leftMetrics?.rating ?? left.rating_average ?? 0))
            })
    }, [filter, search, services, sort, summary])

    const openAddForm = () => {
        setEditingService(null)
        setFormOpen(true)
    }
    const openEditForm = (service: Service) => {
        setEditingService(service)
        setFormOpen(true)
    }
    const closeForm = () => {
        setFormOpen(false)
        setEditingService(null)
    }

    const handleSaved = (message: string) => {
        closeForm()
        setNotice({ tone: 'success', message })
        void loadData()
    }

    const archiveService = async (
        service: Service,
        status: Service['status'],
    ): Promise<boolean> => {
        setArchiving(true)
        setArchiveError('')
        try {
            await updateServiceStatus(service, status)
            setNotice({
                tone: 'success',
                message: status === 'inactive' ? `${service.name} archived.` : `${service.name} restored.`,
            })
            await loadData()
            return true
        } catch (updateFailure) {
            setArchiveError(
                getErrorMessage(updateFailure, 'Unable to update offer status.'),
            )
            return false
        } finally {
            setArchiving(false)
        }
    }

    const confirmDelete = async () => {
        if (!deletingService) return
        const deletingId = deletingService.id
        setDeleting(true)
        setDeleteError('')
        try {
            const response = await deleteService(deletingId)
            setDeletingService(null)
            setNotice({
                tone: 'success',
                message: response.data.message ?? 'Offer deleted permanently.',
            })
            await loadData()
        } catch (deleteFailure) {
            setDeleteError(getErrorMessage(deleteFailure, 'Unable to delete this offer.'))
        } finally {
            setDeleting(false)
        }
    }

    const reservedDates = useMemo(() => {
        const dates = new Set<string>()
        const availability = selectedCalendar
            ? summary?.availability[String(selectedCalendar.id)] ?? []
            : []
        availability.forEach((booking) => {
            const startKey =
                phtDateKey(booking.check_in) || booking.check_in.slice(0, 10)

            if (booking.paid_days != null && booking.paid_days > 0) {
                const cursor = new Date(`${startKey}T00:00:00Z`)
                for (let day = 0; day < booking.paid_days; day += 1) {
                    dates.add(cursor.toISOString().slice(0, 10))
                    cursor.setUTCDate(cursor.getUTCDate() + 1)
                }
                return
            }

            const cursor = new Date(`${booking.check_in}T00:00:00`)
            const end = new Date(`${booking.check_out}T00:00:00`)
            while (cursor < end) {
                dates.add(localDateKey(cursor))
                cursor.setDate(cursor.getDate() + 1)
            }
        })
        return dates
    }, [selectedCalendar, summary])
    const calendarDays = useMemo(() => {
        const today = new Date()
        today.setHours(0, 0, 0, 0)
        return Array.from({ length: 30 }, (_, index) => {
            const date = new Date(today)
            date.setDate(today.getDate() + index)
            return date
        })
    }, [])

    return (
        <main className="min-h-screen bg-white pb-12 text-slate-900">
            <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-3 py-5 sm:gap-6 sm:px-6 sm:py-8 lg:px-8">
                <section className="flex min-w-0 flex-col justify-center rounded-[20px] bg-[#0066FF] p-5 text-white shadow-[0_12px_32px_rgba(0,102,255,0.22)] sm:p-8">
                    <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
                        <div className="w-full min-w-0 sm:w-40">
                            <h1 className="text-left font-jakarta-serif text-3xl font-bold leading-[1.05] tracking-tight sm:text-4xl">
                                <span className="block">Website</span>
                                <span className="block">manager</span>
                            </h1>
                            <p className="mt-2 max-w-xs text-pretty text-xs leading-5 text-white/85 sm:max-w-sm sm:text-sm sm:leading-6">
                                Manage offers, activities, and pricing in one place.
                            </p>
                        </div>
                        <div className="shrink-0 text-center sm:min-w-44">
                            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/75">
                                Active offers
                            </p>
                            {metricsUnavailable ? (
                                <p className="mt-2 inline-block font-jakarta-serif text-[60px] font-extrabold leading-none tracking-tight tabular-nums">
                                    —
                                </p>
                            ) : (
                                <Link
                                    to="/websiteManager?status=active"
                                    className="mt-2 inline-block rounded-md font-jakarta-serif text-[60px] font-extrabold leading-none tracking-tight tabular-nums transition-colors hover:text-white/80 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
                                >
                                    {numberFormatter.format(activeCount)}
                                </Link>
                            )}
                        </div>
                    </div>
                </section>

                <div className="grid grid-cols-1 gap-3 sm:flex sm:flex-wrap sm:justify-end">
                    <button
                        type="button"
                        onClick={() => setUpdatesManagerOpen(true)}
                        className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-[#0066FF]/35 bg-[#0066FF]/5 px-4 py-2.5 text-sm font-semibold text-[#0058df] shadow-sm transition hover:border-[#0066FF]/60 hover:bg-[#0066FF]/10 active:scale-[0.98] sm:w-auto ${focusRing}`}
                    >
                        <Megaphone className="size-4" aria-hidden="true" />
                        Post update
                    </button>
                    <Link
                        to="/manageActivities"
                        className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-[#0066FF]/35 bg-[#0066FF]/5 px-4 py-2.5 text-sm font-semibold text-[#0058df] shadow-sm transition hover:border-[#0066FF]/60 hover:bg-[#0066FF]/10 active:scale-[0.98] sm:w-auto ${focusRing}`}
                    >
                        <CalendarCheck className="size-4" aria-hidden="true" />
                        Manage activities
                    </Link>
                    <button
                        type="button"
                        onClick={() => setAmenityManagerOpen(true)}
                        className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-[#0066FF]/35 bg-[#0066FF]/5 px-4 py-2.5 text-sm font-semibold text-[#0058df] shadow-sm transition hover:border-[#0066FF]/60 hover:bg-[#0066FF]/10 active:scale-[0.98] sm:w-auto ${focusRing}`}
                    >
                        <ListChecks className="size-4" aria-hidden="true" />
                        Manage amenities
                    </button>
                    <button
                        type="button"
                        onClick={openAddForm}
                        className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0066FF] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0058df] active:scale-[0.98] sm:w-auto ${focusRing}`}
                    >
                        <Plus className="size-4" aria-hidden="true" />
                        Add offer
                    </button>
                </div>

                {notice && (
                    <div
                        role={notice.tone === 'error' ? 'alert' : 'status'}
                        className={`flex min-h-11 items-center gap-3 text-sm ${
                            notice.tone === 'error' ? 'text-rose-700' : 'text-emerald-700'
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
                    <div role="alert" className="flex items-center justify-between gap-3 text-sm text-rose-700">
                        <span className="inline-flex items-center gap-2">
                            <CircleAlert className="size-4" aria-hidden="true" />
                            {error}
                        </span>
                        <button
                            type="button"
                            onClick={() => void loadData()}
                            className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-xs font-semibold hover:bg-slate-100 ${focusRing}`}
                        >
                            <RefreshCw className="size-4" aria-hidden="true" />
                            Retry
                        </button>
                    </div>
                )}

                <AdminCard padding={false}>
                    <div className="flex flex-col gap-4 p-4 sm:p-5">
                        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                            <div>
                                <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                    Offer catalogue
                                </p>
                                <h2 className="mt-1 font-jakarta-serif text-xl font-bold tracking-tight">
                                    Manage offers
                                </h2>
                            </div>
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                                <AdminSearchInput
                                    id="offer-search"
                                    className="w-full sm:min-w-52"
                                    label="Search offers"
                                    placeholder="Name or type"
                                    value={search}
                                    onChange={(value) =>
                                        updateParams({ search: value || null })
                                    }
                                />
                                <div className="min-w-0 sm:min-w-[11rem]">
                                    <span className="mb-1 block text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                        Sort by
                                    </span>
                                    <GlideSelect
                                        ariaLabel="Sort by"
                                        value={sort}
                                        onChange={(value) =>
                                            updateParams({ sort: value })
                                        }
                                        options={sortOptions.map((option) => ({
                                            value: option.value,
                                            label: option.label,
                                        }))}
                                        showTags={false}
                                        size="lg"
                                        menuWidth={200}
                                        className="glide-select--fill"
                                    />
                                </div>
                            </div>
                        </div>
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <RubberSegment
                                {...adminSegmentTheme}
                                aria-label="Filter offers by status"
                                value={filter}
                                onChange={(value) =>
                                    updateParams({ status: value === 'all' ? null : value })
                                }
                                items={filters.map((option) => {
                                    const count = metricsUnavailable
                                        ? undefined
                                        :
                                        option.value === 'all'
                                            ? services.length
                                            : option.value === 'promotion'
                                              ? onSaleCount
                                            : services.filter((service) => service.status === option.value).length

                                    return {
                                        value: option.value,
                                        label: option.label,
                                        count,
                                    }
                                })}
                                equalSlots
                                className="max-w-full min-w-0"
                            />
                        </div>
                    </div>

                    {loading ? (
                        <div className="px-4 pb-4 sm:px-5 sm:pb-5">
                            <p role="status" className="sr-only">
                                Loading offers…
                            </p>
                            <div
                                aria-hidden="true"
                                className="grid grid-cols-1 gap-4 min-[520px]:grid-cols-2 lg:grid-cols-3"
                            >
                                {[1, 2, 3].map((item) => (
                                    <div
                                        key={item}
                                        className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[rgba(0,0,0,0.06)] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
                                    >
                                        <div className="h-40 animate-pulse bg-slate-200 motion-reduce:animate-none sm:h-44" />
                                        <div className="flex flex-1 flex-col gap-3 p-4">
                                            <div className="space-y-2">
                                                <div className="h-2 w-16 animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
                                                <div className="h-4 w-3/4 animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
                                                <div className="h-2 w-full animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
                                                <div className="h-2 w-2/3 animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
                                            </div>
                                            <div className="mt-auto flex items-center justify-between gap-3 border-t border-[rgba(0,0,0,0.06)] pt-3">
                                                <div className="space-y-1.5">
                                                    <div className="h-2 w-14 animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
                                                    <div className="h-5 w-20 animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
                                                </div>
                                                <div className="flex gap-1">
                                                    {[1, 2, 3, 4].map((action) => (
                                                        <div
                                                            key={action}
                                                            className="size-10 animate-pulse rounded-lg bg-slate-200 motion-reduce:animate-none"
                                                        />
                                                    ))}
                                                </div>
                                            </div>
                                            <div className="space-y-2">
                                                <div className="h-2 w-24 animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
                                                <div className="grid grid-cols-2 gap-2 rounded-lg border border-[rgba(0,0,0,0.06)] bg-slate-50/60 p-3">
                                                    {[1, 2, 3, 4].map((stat) => (
                                                        <div key={stat} className="space-y-1">
                                                            <div className="h-2 w-12 animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
                                                            <div className="h-3 w-10 animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ) : error && services.length === 0 ? (
                        <p role="status" className="px-5 py-10 text-center text-sm text-slate-500">
                            Offers could not be loaded. Use Retry to try again.
                        </p>
                    ) : services.length === 0 ? (
                        <AdminEmptyState
                            icon={Plus}
                            state="empty"
                            heading="No offers yet"
                            subtitle="Add the first room or whole-villa offer to begin."
                            ctaLabel="Create an offer"
                            onAction={openAddForm}
                        />
                    ) : visibleServices.length === 0 ? (
                        <AdminEmptyState
                            icon={Search}
                            state="empty"
                            heading="No matching offers"
                            subtitle="Try another search or status filter."
                            ctaLabel="Clear filters"
                            onAction={() =>
                                updateParams({ status: null, search: null })
                            }
                        />
                    ) : (
                        <div className="px-4 pb-4 sm:px-5 sm:pb-5">
                            <div
                                role="list"
                                aria-label="Offer catalogue"
                                className="grid grid-cols-1 gap-4 min-[520px]:grid-cols-2 lg:grid-cols-3"
                            >
                                {visibleServices.map((service) => {
                                    const image =
                                        service.images.find((item) => item.is_primary) ??
                                        service.images[0]
                                    const archived = service.status === 'inactive'
                                    const status = offerStatus(service)

                                    return (
                                        <article
                                            key={service.id}
                                            role="listitem"
                                            aria-label={`${service.name} summary`}
                                            className="flex min-w-0 flex-col rounded-2xl border border-[rgba(0,0,0,0.06)] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition hover:border-[#0066FF]/25 hover:shadow-[0_12px_32px_rgba(0,0,0,0.08)]"
                                        >
                                            <div className="relative h-40 overflow-hidden rounded-t-2xl bg-slate-100 sm:h-44">
                                                <button
                                                    type="button"
                                                    onClick={() => setSelectedOverview(service)}
                                                    aria-label={`View ${service.name} overview`}
                                                    className={`size-full cursor-pointer transition-opacity hover:opacity-90 ${focusRing}`}
                                                >
                                                    {image ? (
                                                        <img
                                                            src={image.image_url}
                                                            alt=""
                                                            className="size-full object-cover"
                                                            loading="lazy"
                                                        />
                                                    ) : (
                                                        <span className="flex size-full items-center justify-center text-slate-400">
                                                            <ImageOff className="size-8" aria-hidden="true" />
                                                        </span>
                                                    )}
                                                </button>
                                                <span
                                                    className={`absolute right-2 top-2 rounded-full px-2.5 py-1 text-[10px] font-semibold text-white shadow-sm ${
                                                        archived
                                                            ? 'bg-slate-700'
                                                            : status === 'On promotion'
                                                              ? 'bg-[#006dfc]'
                                                              : 'bg-emerald-600'
                                                    }`}
                                                >
                                                    {status}
                                                </span>
                                            </div>
                                            <div className="flex flex-1 flex-col gap-3 p-4">
                                                <div className="min-w-0">
                                                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                                                        {service.kind}
                                                    </p>
                                                    <h2 className="mt-1 break-words font-jakarta-serif text-lg font-bold leading-tight tracking-tight text-slate-950">
                                                        <button
                                                            type="button"
                                                            onClick={() => setSelectedOverview(service)}
                                                            className={`cursor-pointer rounded-sm text-left transition-colors hover:text-[#0066FF] ${focusRing}`}
                                                        >
                                                            {service.name}
                                                        </button>
                                                    </h2>
                                                    <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-600">
                                                        {service.description || 'No description yet.'}
                                                    </p>
                                                </div>
                                                <div className="flex items-center justify-between gap-3 border-t border-[rgba(0,0,0,0.06)] pt-3">
                                                    <div>
                                                        <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                                                            Base price
                                                        </p>
                                                        <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-950">
                                                            {money(Number(service.price))}
                                                        </p>
                                                    </div>
                                                    <OfferActionsMenu
                                                        service={service}
                                                        archived={archived}
                                                        onCheckAvailability={() =>
                                                            setSelectedCalendar(service)
                                                        }
                                                        onArchive={() => {
                                                            setArchiveError('')
                                                            setArchiveTarget(service)
                                                        }}
                                                        onDelete={() =>
                                                            setDeletingService(service)
                                                        }
                                                    />
                                                </div>
                                            </div>
                                        </article>
                                    )
                                })}
                            </div>
                        </div>
                    )}
                </AdminCard>
            </div>

            {formOpen && (
                <OfferFormModal
                    key={editingService?.id ?? 'new-offer'}
                    service={editingService}
                    amenities={amenities}
                    onManageAmenities={() => setAmenityManagerOpen(true)}
                    onClose={closeForm}
                    onSaved={handleSaved}
                    onDelete={(service) => {
                        closeForm()
                        setDeletingService(service)
                    }}
                />
            )}

            {updatesManagerOpen && (
                <UpdatesManager onClose={() => setUpdatesManagerOpen(false)} />
            )}

            {amenityManagerOpen && (
                <AmenityManager
                    amenities={amenities}
                    loading={loading}
                    onClose={() => setAmenityManagerOpen(false)}
                    onUpdated={setAmenities}
                />
            )}

            {archiveTarget && (
                <ConfirmDialog
                    title={
                        archiveTarget.status === 'inactive'
                            ? `Restore “${archiveTarget.name}”?`
                            : `Archive “${archiveTarget.name}”?`
                    }
                    description={
                        archiveTarget.status === 'inactive'
                            ? 'This makes the offer visible to customers again. Existing bookings remain unchanged.'
                            : 'This hides the offer from customers and removes it from booking selection. Existing bookings keep their snapshot, and you can restore it later.'
                    }
                    confirmLabel={
                        archiveTarget.status === 'inactive'
                            ? 'Restore offer'
                            : 'Archive offer'
                    }
                    loadingLabel={
                        archiveTarget.status === 'inactive'
                            ? 'Restoring…'
                            : 'Archiving…'
                    }
                    confirmVariant={
                        archiveTarget.status === 'inactive'
                            ? 'primary'
                            : 'danger'
                    }
                    loading={archiving}
                    error={archiveError}
                    icon={
                        archiveTarget.status === 'inactive' ? (
                            <RotateCcw className="size-5" aria-hidden="true" />
                        ) : (
                            <Archive className="size-5" aria-hidden="true" />
                        )
                    }
                    summary={[
                        {
                            label: 'Type',
                            value: archiveTarget.kind,
                        },
                        {
                            label: 'Base price',
                            value: money(Number(archiveTarget.price)),
                            mono: true,
                        },
                    ]}
                    onCancel={() => {
                        if (!archiving) {
                            setArchiveTarget(null)
                            setArchiveError('')
                        }
                    }}
                    onConfirm={() => {
                        void archiveService(
                            archiveTarget,
                            archiveTarget.status === 'inactive'
                                ? 'active'
                                : 'inactive',
                        ).then((ok) => {
                            if (ok) setArchiveTarget(null)
                        })
                    }}
                />
            )}

            {deletingService && (
                <ConfirmDialog
                    title={`Delete “${deletingService.name}”?`}
                    description="This permanently removes the offer and its stored images. Archive it instead if you need to keep its booking history."
                    confirmLabel="Delete permanently"
                    loadingLabel="Deleting…"
                    loading={deleting}
                    error={deleteError}
                    summary={[
                        {
                            label: 'Type',
                            value: deletingService.kind,
                        },
                        {
                            label: 'Base price',
                            value: money(Number(deletingService.price)),
                            mono: true,
                        },
                    ]}
                    onCancel={() => {
                        if (!deleting) {
                            setDeletingService(null)
                            setDeleteError('')
                        }
                    }}
                    onConfirm={() => void confirmDelete()}
                />
            )}

            {selectedOverview && (
                <div
                    className="fixed inset-0 z-[2147483647] flex items-start justify-center overflow-y-auto bg-slate-950/40 p-3 sm:items-center sm:p-5"
                    style={{
                        paddingTop: 'calc(var(--navbar-height, 4rem) + 0.75rem)',
                    }}
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) setSelectedOverview(null)
                    }}
                >
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="offer-overview-title"
                        className="my-auto max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[rgba(0,0,0,0.06)] bg-white shadow-[0_12px_36px_rgba(0,0,0,0.12)]"
                    >
                        <div className="relative h-48 bg-slate-100 sm:h-64">
                            {(() => {
                                const overviewImage =
                                    selectedOverview.images.find((item) => item.is_primary) ??
                                    selectedOverview.images[0]
                                return overviewImage ? (
                                    <img
                                        src={overviewImage.image_url}
                                        alt={selectedOverview.name}
                                        className="size-full object-cover"
                                    />
                                ) : (
                                    <div className="flex size-full items-center justify-center text-slate-400">
                                        <ImageOff className="size-10" aria-hidden="true" />
                                    </div>
                                )
                            })()}
                            <button
                                type="button"
                                onClick={() => setSelectedOverview(null)}
                                aria-label="Close offer overview"
                                className={`absolute right-3 top-3 inline-grid size-11 place-items-center rounded-full bg-white/95 text-slate-700 shadow-sm hover:bg-white ${focusRing}`}
                            >
                                <X className="size-4" aria-hidden="true" />
                            </button>
                        </div>
                        <div className="p-4 sm:p-6">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                                        {selectedOverview.kind}
                                    </p>
                                    <h2
                                        id="offer-overview-title"
                                        className="mt-1 break-words font-jakarta-serif text-2xl font-bold tracking-tight text-slate-950"
                                    >
                                        {selectedOverview.name}
                                    </h2>
                                </div>
                                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                                    {offerStatus(selectedOverview)}
                                </span>
                            </div>
                            <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                                {selectedOverview.description || 'No description yet.'}
                            </p>
                            <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4">
                                <div>
                                    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                                        Base price
                                    </p>
                                    <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-950">
                                        {money(Number(selectedOverview.price))}
                                    </p>
                                </div>
                                {selectedOverview.pax !== null && (
                                    <div>
                                        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                                            Capacity
                                        </p>
                                        <p className="mt-1 text-sm font-semibold text-slate-900">
                                            Up to {selectedOverview.pax} guests
                                        </p>
                                    </div>
                                )}
                            </div>
                            {((selectedOverview.amenities?.length ?? 0) > 0 ||
                                (selectedOverview.features?.length ?? 0) > 0) && (
                                <div className="mt-5">
                                    <h3 className="text-sm font-semibold text-slate-900">
                                        Room features
                                    </h3>
                                    <ul className="mt-2 flex flex-wrap gap-2">
                                        {[
                                            ...new Set([
                                                ...(selectedOverview.amenities ?? []),
                                                ...(selectedOverview.features ?? []),
                                            ]),
                                        ].map((feature) => (
                                            <li
                                                key={feature}
                                                className="rounded-full border border-slate-200 px-3 py-1.5 text-xs text-slate-700"
                                            >
                                                {feature}
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                                <button
                                    type="button"
                                    onClick={() => setSelectedOverview(null)}
                                    className={`inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 ${focusRing}`}
                                >
                                    Close
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        const service = selectedOverview
                                        setSelectedOverview(null)
                                        openEditForm(service)
                                    }}
                                    className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#0066FF] px-4 text-sm font-semibold text-white transition hover:bg-[#0058df] ${focusRing}`}
                                >
                                    <Pencil className="size-4" aria-hidden="true" />
                                    Edit offer
                                </button>
                            </div>
                        </div>
                    </section>
                </div>
            )}

            {selectedCalendar && (
                <div
                    className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/40 p-4"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) setSelectedCalendar(null)
                    }}
                >
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="availability-title"
                        className="w-full max-w-lg rounded-2xl border border-[rgba(0,0,0,0.06)] bg-white p-5 shadow-[0_12px_36px_rgba(0,0,0,0.12)]"
                    >
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                    Next 30 days
                                </p>
                                <h2 id="availability-title" className="mt-1 font-jakarta-serif text-xl font-bold">
                                    {selectedCalendar.name} availability
                                </h2>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedCalendar(null)}
                                aria-label="Close availability calendar"
                                className={`inline-grid size-11 place-items-center rounded-lg hover:bg-slate-100 ${focusRing}`}
                            >
                                <X className="size-4" aria-hidden="true" />
                            </button>
                        </div>
                        <div className="mt-4 grid grid-cols-6 gap-2 sm:grid-cols-7">
                            {calendarDays.map((date) => {
                                const dateKey = localDateKey(date)
                                const reserved = reservedDates.has(dateKey)
                                return (
                                    <div
                                        key={dateKey}
                                        aria-label={`${date.toLocaleDateString()}, ${reserved ? 'booked' : 'available'}`}
                                        className={`grid min-h-12 place-items-center rounded-lg border border-[rgba(0,0,0,0.06)] text-xs ${
                                            reserved ? 'text-slate-400 line-through' : 'text-slate-900'
                                        }`}
                                    >
                                        <span className="text-[8px] uppercase tracking-[0.1em] text-slate-500">
                                            {date.toLocaleDateString('en-PH', { weekday: 'short' })}
                                        </span>
                                        <span className="font-mono tabular-nums">
                                            {date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })}
                                        </span>
                                    </div>
                                )
                            })}
                        </div>
                        <p className="mt-3 flex items-center gap-2 text-[11px] text-slate-500">
                            <span aria-hidden="true" className="size-1.5 rounded-full bg-slate-400" />
                            Dates with confirmed or active pending reservations are crossed out.
                        </p>
                    </section>
                </div>
            )}
        </main>
    )
}

export default Offers
