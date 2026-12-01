import {
    useCallback,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from 'react'
import { createPortal } from 'react-dom'
import axios from 'axios'
import {
    Archive,
    CalendarDays,
    ChevronDown,
    CircleAlert,
    ListChecks,
    MoreVertical,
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
import AdminStatStrip, { type AdminStat } from '../admin/AdminStatStrip'
import AdminTable, { type AdminTableColumn } from '../admin/AdminTable'
import AmenityManager from '../offers/AmenityManager'
import ConfirmDialog from '../offers/ConfirmDialog'
import OfferFormModal from '../offers/OfferFormModal'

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

const performanceStats = (
    summary: DashboardSummary | null,
    service: Service,
): AdminStat[] => {
    const metrics = serviceMetrics(summary, service)
    return [
        {
            label: 'Bookings',
            value: numberFormatter.format(metrics?.bookings ?? 0),
        },
        {
            label: 'Revenue',
            value: money(metrics?.revenue ?? 0),
        },
        {
            label: 'Occupancy',
            value: `${metrics?.occupancy ?? 0}%`,
        },
        {
            label: 'Rating',
            value: Number(metrics?.rating ?? service.rating_average ?? 0).toFixed(1),
            suffix: '/5',
        },
    ]
}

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

const OfferPerformanceGrid = ({
    summary,
    service,
}: {
    summary: DashboardSummary | null
    service: Service
}) => (
    <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 rounded-lg border border-[rgba(0,0,0,0.06)] bg-slate-50/60 p-3">
        {performanceStats(summary, service).map((stat) => (
            <div key={stat.label} className="min-w-0">
                <dt className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                    {stat.label}
                </dt>
                <dd className="mt-1 truncate font-mono text-xs font-semibold tabular-nums text-slate-900">
                    {stat.value}
                    {stat.suffix}
                </dd>
            </div>
        ))}
    </dl>
)

type OfferActionsMenuProps = {
    service: Service
    onCalendar: (service: Service) => void
    onArchive: (service: Service) => void
    onDelete: (service: Service) => void
}

const menuItemClass = `flex min-h-11 w-full items-center gap-2 px-3 text-left text-xs font-medium text-slate-700 transition hover:bg-[#0066FF]/10 hover:text-[#0066FF] ${focusRing}`

const OfferActionsMenu = ({
    service,
    onCalendar,
    onArchive,
    onDelete,
}: OfferActionsMenuProps) => {
    const [open, setOpen] = useState(false)
    const triggerRef = useRef<HTMLButtonElement>(null)
    const menuRef = useRef<HTMLDivElement>(null)
    const archived = service.status === 'inactive'

    const closeMenu = () => {
        setOpen(false)
    }

    useLayoutEffect(() => {
        if (!open) return

        const positionMenu = () => {
            const trigger = triggerRef.current
            const menu = menuRef.current
            if (!trigger || !menu) return

            const rect = trigger.getBoundingClientRect()
            const width = menu.offsetWidth
            const height = menu.offsetHeight
            const navBottom =
                document.getElementById('primary-nav')?.getBoundingClientRect().bottom ?? 0
            const safeTop = Math.max(8, navBottom + 8)
            const left = Math.min(
                Math.max(8, rect.left + rect.width / 2 - width / 2),
                Math.max(8, window.innerWidth - width - 8),
            )
            const spaceBelow = window.innerHeight - rect.bottom - 8
            const spaceAbove = rect.top - safeTop - 8
            const opensAbove = spaceBelow < height && spaceAbove >= height
            const preferredTop = opensAbove
                ? rect.top - height - 8
                : rect.bottom + 8
            const top = Math.max(
                safeTop,
                Math.min(preferredTop, Math.max(safeTop, window.innerHeight - height - 8)),
            )

            menu.style.top = `${top}px`
            menu.style.left = `${left}px`
            menu.style.visibility = 'visible'
        }

        positionMenu()
        window.addEventListener('resize', positionMenu)
        window.addEventListener('scroll', positionMenu, { capture: true, passive: true })
        return () => {
            window.removeEventListener('resize', positionMenu)
            window.removeEventListener('scroll', positionMenu, { capture: true })
        }
    }, [open])

    useEffect(() => {
        if (!open) return

        const handleOutside = (event: MouseEvent) => {
            const target = event.target as Node
            if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return
            closeMenu()
        }
        const handleEscape = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return
            closeMenu()
            triggerRef.current?.focus()
        }

        document.addEventListener('mousedown', handleOutside)
        document.addEventListener('keydown', handleEscape)
        return () => {
            document.removeEventListener('mousedown', handleOutside)
            document.removeEventListener('keydown', handleEscape)
        }
    }, [open])

    const runAction = (action: () => void) => {
        closeMenu()
        action()
    }

    return (
        <>
            <button
                ref={triggerRef}
                type="button"
                onClick={() => (open ? closeMenu() : setOpen(true))}
                aria-label={`Actions for ${service.name}`}
                aria-haspopup="menu"
                aria-expanded={open}
                className={`inline-grid size-11 shrink-0 place-items-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-slate-950 ${focusRing}`}
            >
                <MoreVertical className="size-5" />
            </button>
            {open &&
                createPortal(
                    <div
                        ref={menuRef}
                        role="menu"
                        className="fixed z-[80] w-52 rounded-xl border border-[rgba(0,0,0,0.06)] bg-white py-1 shadow-[0_12px_36px_rgba(0,0,0,0.12)]"
                    >
                        <button
                            type="button"
                            role="menuitem"
                            onClick={() => runAction(() => onCalendar(service))}
                            className={menuItemClass}
                        >
                            <CalendarDays className="size-4" />
                            View calendar
                        </button>
                        <button
                            type="button"
                            role="menuitem"
                            onClick={() => runAction(() => onArchive(service))}
                            className={menuItemClass}
                        >
                            {archived ? <RotateCcw className="size-4" /> : <Archive className="size-4" />}
                            {archived ? 'Restore offer' : 'Archive offer'}
                        </button>
                        <button
                            type="button"
                            role="menuitem"
                            onClick={() => runAction(() => onDelete(service))}
                            className={`${menuItemClass} text-rose-700`}
                        >
                            <Trash2 className="size-4" />
                            Delete
                        </button>
                    </div>,
                    document.body,
                )}
        </>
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
    const [amenityManagerOpen, setAmenityManagerOpen] = useState(false)
    const [editingService, setEditingService] = useState<Service | null>(null)
    const [deletingService, setDeletingService] = useState<Service | null>(null)
    const [deleteError, setDeleteError] = useState('')
    const [deleting, setDeleting] = useState(false)
    const [selectedCalendar, setSelectedCalendar] = useState<Service | null>(null)
    const [expandedOfferId, setExpandedOfferId] = useState<number | null>(null)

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

    const archiveService = async (service: Service, status: Service['status']) => {
        try {
            await updateServiceStatus(service, status)
            setNotice({
                tone: 'success',
                message: status === 'inactive' ? `${service.name} archived.` : `${service.name} restored.`,
            })
            await loadData()
        } catch (updateFailure) {
            setNotice({
                tone: 'error',
                message: getErrorMessage(updateFailure, 'Unable to update offer status.'),
            })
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

    const renderOfferActions = (service: Service) => (
        <OfferActionsMenu
            service={service}
            onCalendar={setSelectedCalendar}
            onArchive={(item) => {
                void archiveService(item, item.status === 'active' ? 'inactive' : 'active')
            }}
            onDelete={setDeletingService}
        />
    )

    const columns: AdminTableColumn<Service>[] = [
        {
            key: 'offer',
            label: 'Offer',
            render: (service) => (
                <button
                    type="button"
                    onClick={(event) => {
                        event.stopPropagation()
                        openEditForm(service)
                    }}
                    onKeyDown={(event) => event.stopPropagation()}
                    className={`flex min-h-11 flex-col items-start justify-center rounded-sm text-left ${focusRing}`}
                >
                    <span className="font-medium text-slate-950">{service.name}</span>
                    <span className="text-[10px] capitalize text-slate-500">{service.kind}</span>
                </button>
            ),
        },
        {
            key: 'price',
            label: 'Base price',
            align: 'right',
            className: 'hidden lg:table-cell',
            render: (service) => (
                <span className="font-mono text-xs tabular-nums">{money(Number(service.price))}</span>
            ),
        },
        {
            key: 'additional-head',
            label: 'Extra head / paid day',
            align: 'right',
            className: 'hidden xl:table-cell',
            render: (service) =>
                service.pax != null ? (
                    <span className="font-mono text-xs tabular-nums">
                        {money(Number(service.additional_head_weekday_price ?? 0))} /{' '}
                        {money(Number(service.additional_head_weekend_price ?? 0))}
                    </span>
                ) : (
                    <span className="text-xs text-slate-400">—</span>
                ),
        },
        {
            key: 'performance',
            label: '30-day performance',
            render: (service) => (
                <AdminStatStrip
                    stats={performanceStats(summary, service)}
                    className="gap-x-3 gap-y-0"
                />
            ),
        },
        {
            key: 'actions',
            label: '',
            align: 'right',
            className: 'w-14 min-w-[3.5rem]',
            render: (service) => (
                <div
                    className="flex justify-end"
                    onClick={(event) => event.stopPropagation()}
                    onKeyDown={(event) => event.stopPropagation()}
                >
                    {renderOfferActions(service)}
                </div>
            ),
        },
    ]

    return (
        <main className="min-h-screen bg-white pb-12 text-slate-900">
            <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
                <section className="flex min-w-0 flex-col justify-center rounded-[20px] bg-[#0066FF] p-6 text-white shadow-[0_12px_32px_rgba(0,102,255,0.22)] sm:p-8">
                    <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                            <h1 className="text-left font-jakarta-serif text-3xl font-bold leading-[1.05] tracking-tight sm:text-4xl">
                                <span className="block">Manage</span>
                                <span className="block">offers</span>
                            </h1>
                            <p className="mt-2 max-w-xs text-pretty text-xs leading-5 text-white/85 sm:max-w-sm sm:text-sm sm:leading-6">
                                Keep prices, performance, and booking availability in one working list.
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
                                    to="/manageOffers?status=active"
                                    className="mt-2 inline-block rounded-md font-jakarta-serif text-[60px] font-extrabold leading-none tracking-tight tabular-nums transition-colors hover:text-white/80 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
                                >
                                    {numberFormatter.format(activeCount)}
                                </Link>
                            )}
                        </div>
                    </div>
                </section>

                <div className="flex flex-wrap justify-end gap-2">
                    <button
                        type="button"
                        onClick={() => setAmenityManagerOpen(true)}
                        className={`inline-flex min-h-11 items-center gap-2 rounded-xl border border-[rgba(0,0,0,0.08)] bg-white px-4 text-xs font-semibold text-slate-600 transition hover:border-[#0066FF]/25 hover:bg-[#0066FF]/5 hover:text-[#0066FF] ${focusRing}`}
                    >
                        <ListChecks className="size-4" aria-hidden="true" />
                        Manage amenities
                    </button>
                    <button
                        type="button"
                        onClick={openAddForm}
                        className={`inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#0066FF]/30 bg-white px-4 text-xs font-semibold text-[#0066FF] hover:bg-[#0066FF]/5 ${focusRing}`}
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
                    <div className="flex flex-col gap-4 p-5">
                        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                            <div>
                                <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                    Offer catalogue
                                </p>
                                <h2 className="mt-1 font-jakarta-serif text-xl font-bold tracking-tight">
                                    Performance by offer
                                </h2>
                            </div>
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                                <AdminSearchInput
                                    id="offer-search"
                                    className="min-w-52"
                                    label="Search offers"
                                    placeholder="Name or type"
                                    value={search}
                                    onChange={(value) =>
                                        updateParams({ search: value || null })
                                    }
                                />
                                <div className="min-w-0">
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
                                        size="md"
                                        menuWidth={200}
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
                        <p role="status" className="px-5 py-10 text-center text-sm text-slate-500">
                            Loading offers…
                        </p>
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
                        <div className="px-5 pb-5">
                            <div
                                role="list"
                                aria-label="Offer catalogue performance mobile"
                                className="space-y-3 md:hidden"
                            >
                                {visibleServices.map((service) => {
                                    const expanded = expandedOfferId === service.id

                                    return (
                                        <article
                                            key={service.id}
                                            role="listitem"
                                            aria-label={`${service.name} summary`}
                                            className="min-w-0 rounded-xl border border-[rgba(0,0,0,0.06)] bg-white p-4 sm:p-5"
                                        >
                                            <div className="flex items-start justify-between gap-3">
                                                <button
                                                    id={`offer-summary-${service.id}`}
                                                    type="button"
                                                    aria-label={`Toggle details for ${service.name}`}
                                                    aria-expanded={expanded}
                                                    aria-controls={`offer-details-${service.id}`}
                                                    onClick={() =>
                                                        setExpandedOfferId(
                                                            expanded ? null : service.id,
                                                        )
                                                    }
                                                    className={`flex min-h-11 min-w-0 flex-1 items-start justify-between gap-2 rounded-sm text-left ${focusRing}`}
                                                >
                                                    <span className="min-w-0">
                                                        <span className="block break-words font-medium text-slate-950">
                                                            {service.name}
                                                        </span>
                                                        <span className="mt-0.5 block text-[10px] capitalize text-slate-500">
                                                            {service.kind}
                                                        </span>
                                                    </span>
                                                    <ChevronDown
                                                        aria-hidden="true"
                                                        className={`mt-1 size-4 shrink-0 text-slate-400 transition-transform duration-150 motion-reduce:transition-none ${
                                                            expanded ? 'rotate-180' : ''
                                                        }`}
                                                    />
                                                </button>
                                                <div>
                                                    {renderOfferActions(service)}
                                                </div>
                                            </div>
                                            <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 rounded-lg border border-[rgba(0,0,0,0.06)] bg-slate-50/60 p-3">
                                                <div className="min-w-0">
                                                    <dt className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                                                        Base price
                                                    </dt>
                                                    <dd className="mt-1 truncate font-mono text-sm font-semibold tabular-nums text-slate-900">
                                                        {money(Number(service.price))}
                                                    </dd>
                                                </div>
                                                <div className="min-w-0">
                                                    <dt className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                                                        Status
                                                    </dt>
                                                    <dd className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-slate-800">
                                                        <span
                                                            aria-hidden="true"
                                                            className={`size-1.5 shrink-0 rounded-full ${
                                                                service.status === 'inactive'
                                                                    ? 'bg-slate-400'
                                                                    : offerStatus(service) === 'On promotion'
                                                                      ? 'bg-[#006dfc]'
                                                                      : 'bg-emerald-500'
                                                            }`}
                                                        />
                                                        {offerStatus(service)}
                                                    </dd>
                                                </div>
                                            </dl>
                                            <div
                                                id={`offer-details-${service.id}`}
                                                role="region"
                                                aria-labelledby={`offer-summary-${service.id}`}
                                                hidden={!expanded}
                                                className="mt-3 border-t border-[rgba(0,0,0,0.06)] pt-3"
                                            >
                                                <div className="flex items-center justify-between gap-3">
                                                    <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                                        30-day performance
                                                    </p>
                                                    <button
                                                        type="button"
                                                        onClick={() => openEditForm(service)}
                                                        className={`min-h-11 text-[11px] font-semibold text-[#006dfc] ${focusRing}`}
                                                    >
                                                        Edit offer
                                                    </button>
                                                </div>
                                                {service.pax != null && (
                                                    <dl className="mt-2 rounded-lg border border-[rgba(0,0,0,0.06)] p-3">
                                                        <dt className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                                                            Extra head / paid day
                                                        </dt>
                                                        <dd className="mt-1 break-words font-mono text-[11px] tabular-nums text-slate-700">
                                                            {money(
                                                                Number(
                                                                    service.additional_head_weekday_price ?? 0,
                                                                ),
                                                            )}{' '}
                                                            weekday ·{' '}
                                                            {money(
                                                                Number(
                                                                    service.additional_head_weekend_price ?? 0,
                                                                ),
                                                            )}{' '}
                                                            weekend
                                                        </dd>
                                                    </dl>
                                                )}
                                                <OfferPerformanceGrid
                                                    summary={summary}
                                                    service={service}
                                                />
                                            </div>
                                        </article>
                                    )
                                })}
                            </div>
                            <div className="hidden md:block">
                                <AdminTable
                                    label="Offer catalogue performance"
                                    columns={columns}
                                    rows={visibleServices}
                                    rowKey={(service) => service.id}
                                    empty={null}
                                    cellClassName="px-4 py-3 first:pl-2 last:pr-2"
                                    rowProps={(service) => ({
                                        tabIndex: 0,
                                        'aria-label': `Edit ${service.name}`,
                                        onClick: () => openEditForm(service),
                                        onKeyDown: (event) => {
                                            if (event.key !== 'Enter' && event.key !== ' ') return
                                            event.preventDefault()
                                            openEditForm(service)
                                        },
                                    })}
                                    rowClassName={() => 'cursor-pointer'}
                                />
                            </div>
                            <p className="mt-3 text-[10px] leading-5 text-slate-500">
                                30-day performance reflects paid bookings and paid days in the selected window. Archive keeps offer history; delete permanently removes the offer.
                            </p>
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

            {amenityManagerOpen && (
                <AmenityManager
                    amenities={amenities}
                    onClose={() => setAmenityManagerOpen(false)}
                    onUpdated={setAmenities}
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
                    onCancel={() => {
                        if (!deleting) {
                            setDeletingService(null)
                            setDeleteError('')
                        }
                    }}
                    onConfirm={() => void confirmDelete()}
                />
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
