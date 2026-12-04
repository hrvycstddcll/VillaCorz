import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { BarChart3, ChevronDown, CircleCheck, CircleX, Download, Mail, RefreshCw, Save, X } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import {
    exportActivityLogs,
    getActivityLogSummary,
    getActivityLogs,
} from '../../../services/activityLogService'
import {
    approveCancellationRequest,
    createReportSchedule,
    deleteReportSchedule,
    exportAdminReport,
    getAdminTicketVerification,
    downloadCancellationProof,
    getAdminReport,
    getReportSchedules,
    markCancellationRefunded,
    markContactMessageRead,
    rejectCancellationRequest,
    setReviewStatus,
} from '../../../services/dashboardService'
import { refundPayment } from '../../../services/paymentService'
import type {
    ActivityLog,
    ActivityLogCategory,
    ActivityLogQuery,
    ActivityLogSummary,
    AdminReportKind,
    AdminReportRow,
    AdminReportSchedule,
    AdminTicketVerification,
    DashboardRange,
} from '../../../services/types'
import { money } from '../../../lib/format'
import AdminCard from '../admin/AdminCard'
import AdminEmptyState from '../admin/AdminEmptyState'
import AdminFilterPills from '../admin/AdminFilterPills'
import AdminSearchInput from '../admin/AdminSearchInput'
import GlideSelect from '../ui/ReactBits/GlideSelect'
import AdminStatStrip from '../admin/AdminStatStrip'
import AdminTable, { type AdminTableColumn } from '../admin/AdminTable'
import ConfirmDialog from '../offers/ConfirmDialog'
import RevenueComparison from '../admin/RevenueComparison'

const pageSize = 20
const reportOptions: Array<{ value: AdminReportKind | 'activity'; label: string }> = [
    { value: 'revenue', label: 'Revenue' },
    { value: 'bookings', label: 'Bookings' },
    { value: 'cancellations', label: 'Cancellations' },
    { value: 'reviews', label: 'Reviews' },
    { value: 'payments', label: 'Payments' },
    { value: 'contacts', label: 'Contact' },
    { value: 'guests', label: 'Guests' },
    { value: 'traffic', label: 'Traffic' },
    { value: 'activity', label: 'Activity' },
]

type ReportTab = (typeof reportOptions)[number]['value']
type ReportRange = '' | DashboardRange

const dateRangeOptions: Array<{ value: ReportRange; label: string }> = [
    { value: '', label: 'All time' },
    { value: 'week', label: 'Week' },
    { value: 'month', label: 'Month' },
    { value: 'year', label: 'Year' },
]

const parseRange = (value: string | null): ReportRange =>
    value === 'week' || value === 'month' || value === 'year' ? value : ''

type SavedView = { name: string; query: string }
type ReportResult = {
    key: string
    rows: AdminReportRow[]
    total: number
    amount: number
    page: number
    lastPage: number
}
type TicketVerificationResult = {
    key: string
    data?: AdminTicketVerification
    error?: string
}
type PendingReportAction =
    | { kind: 'approve-cancellation'; row: AdminReportRow }
    | { kind: 'reject-cancellation'; row: AdminReportRow }
    | { kind: 'mark-refunded'; row: AdminReportRow }
    | { kind: 'refund-payment'; row: AdminReportRow }
    | {
          kind: 'review-status'
          row: AdminReportRow
          nextStatus: 'published' | 'hidden'
      }
    | { kind: 'remove-schedule'; schedule: AdminReportSchedule }

const focusRing =
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc]'
const numberFormatter = new Intl.NumberFormat('en-PH')
const dateFormatter = new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium',
    timeZone: 'Asia/Manila',
})

const parseTab = (value: string | null): ReportTab =>
    reportOptions.some((option) => option.value === value)
        ? (value as ReportTab)
        : 'revenue'

const dateValue = (date: Date) => {
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    return localDate.toISOString().slice(0, 10)
}

const statusColor = (status: string) => {
    if (['confirmed', 'completed', 'paid', 'published', 'read', 'refunded'].includes(status)) {
        return 'bg-emerald-500'
    }
    if (['expired', 'cancelled', 'hidden', 'rejected'].includes(status)) {
        return 'bg-rose-500'
    }
    if (['pending', 'unread', 'pending_payment', 'refund_pending'].includes(status)) {
        return 'bg-amber-500'
    }
    return 'bg-slate-400'
}

const actorName = (log: ActivityLog) =>
    log.user
        ? `${log.user.firstname} ${log.user.lastname}`.trim()
        : log.action === 'login_failed'
          ? 'Unauthenticated'
          : 'System'

const humanize = (value: string) =>
    value.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())

const formatRowDate = (value: string | null) =>
    value && !Number.isNaN(new Date(value).getTime())
        ? dateFormatter.format(new Date(value))
        : '-'

const Reports = () => {
    const [searchParams, setSearchParams] = useSearchParams()
    const report = parseTab(searchParams.get('report'))
    const page = Math.max(1, Number(searchParams.get('page') ?? 1))
    const from = searchParams.get('from') ?? ''
    const to = searchParams.get('to') ?? ''
    const dateField =
        searchParams.get('date_field') === 'check_in' ? 'check_in' : undefined
    const range = parseRange(searchParams.get('range'))
    const search = searchParams.get('search') ?? ''
    const ticketReference = searchParams.get('ticket')?.trim() ?? ''
    const effectiveSearch = ticketReference || search
    const status = searchParams.get('status') ?? ''
    const category = (searchParams.get('category') ?? 'all') as ActivityLogCategory
    const [result, setResult] = useState<ReportResult | null>(null)
    const [ticketVerificationResult, setTicketVerificationResult] =
        useState<TicketVerificationResult | null>(null)
    const [activitySummary, setActivitySummary] =
        useState<ActivityLogSummary | null>(null)
    const [activityError, setActivityError] = useState('')
    const [failure, setFailure] = useState<{ key: string; message: string } | null>(null)
    const [exportError, setExportError] = useState('')
    const [refreshKey, setRefreshKey] = useState(0)
    const [exporting, setExporting] = useState(false)
    const [expandedRow, setExpandedRow] = useState<number | null>(null)
    const [savedViews, setSavedViews] = useState<SavedView[]>(() => {
        try {
            const value = window.localStorage.getItem('admin-report-views')
            const parsed: unknown = value ? JSON.parse(value) : []
            return Array.isArray(parsed)
                ? parsed.filter(
                      (item): item is SavedView =>
                          typeof item?.name === 'string' &&
                          typeof item?.query === 'string',
                  )
                : []
        } catch {
            return []
        }
    })
    const [viewName, setViewName] = useState('')
    const [showSavedViews, setShowSavedViews] = useState(false)
    const [scheduleOpen, setScheduleOpen] = useState(false)
    const [scheduleEmail, setScheduleEmail] = useState('')
    const [scheduleFrequency, setScheduleFrequency] =
        useState<'weekly' | 'monthly'>('weekly')
    const [scheduleSaving, setScheduleSaving] = useState(false)
    const [scheduleError, setScheduleError] = useState('')
    const [schedules, setSchedules] = useState<AdminReportSchedule[]>([])
    const [actionBusyId, setActionBusyId] = useState<number | null>(null)
    const [showComparison, setShowComparison] = useState(false)
    const [decisionNotes, setDecisionNotes] = useState<Record<number, string>>({})
    const [refundAmounts, setRefundAmounts] = useState<Record<number, string>>({})
    const [pendingAction, setPendingAction] =
        useState<PendingReportAction | null>(null)
    const [actionError, setActionError] = useState('')
    const [scheduleDeletingId, setScheduleDeletingId] = useState<number | null>(
        null,
    )

    const openAction = (action: PendingReportAction) => {
        setActionError('')
        setPendingAction(action)
    }

    const requestKey = [
        report,
        refreshKey,
        range,
        from,
        to,
        effectiveSearch,
        ticketReference,
        status,
        dateField,
        category,
        page,
    ].join('|')
    const ticketVerificationKey = `${report}|${ticketReference}|${refreshKey}`
    const activityQuery = useMemo<ActivityLogQuery>(
        () => ({
            category,
            range: range || undefined,
            from: from || undefined,
            to: to || undefined,
            search: effectiveSearch || undefined,
            page,
            per_page: pageSize,
        }),
        [category, range, from, to, effectiveSearch, page],
    )
    const loading = result?.key !== requestKey && failure?.key !== requestKey
    const error = failure?.key === requestKey ? failure.message : ''
    const rows = result?.key === requestKey ? result.rows : []
    const total = result?.key === requestKey ? result.total : 0
    const totalAmount = result?.key === requestKey ? result.amount : 0
    const lastPage = result?.key === requestKey ? result.lastPage : 1
    const ticketVerification =
        ticketVerificationResult?.key === ticketVerificationKey
            ? ticketVerificationResult.data ?? null
            : null
    const ticketVerificationError =
        ticketVerificationResult?.key === ticketVerificationKey
            ? ticketVerificationResult.error ?? ''
            : ''
    const ticketVerificationLoading =
        Boolean(ticketReference && report === 'payments') &&
        ticketVerificationResult?.key !== ticketVerificationKey

    useEffect(() => {
        let active = true
        getActivityLogSummary()
            .then((response) => {
                if (active) setActivitySummary(response.data.data)
            })
            .catch(() => {
                if (active) setActivityError('Unable to load activity totals.')
            })

        return () => {
            active = false
        }
    }, [])

    useEffect(() => {
        let active = true

        if (report === 'activity') {
            getActivityLogs(activityQuery)
                .then((response) => {
                    if (!active) return
                    setFailure(null)
                    const payload = response.data
                    const normalizedRows: AdminReportRow[] = payload.data.map(
                        (log) => ({
                            id: log.id,
                            reference: `LOG-${log.id}`,
                            date: log.created_at,
                            label: actorName(log),
                            detail: log.description ?? humanize(log.action),
                            status: log.action,
                            amount: null,
                        }),
                    )
                    setResult({
                        key: requestKey,
                        rows: normalizedRows,
                        total: payload.total,
                        amount: 0,
                        page: payload.current_page,
                        lastPage: payload.last_page,
                    })
                })
                .catch(() => {
                    if (active) {
                        setFailure({
                            key: requestKey,
                            message: 'Unable to load the activity ledger.',
                        })
                    }
                })
        } else {
            getAdminReport({
                report,
                range: range || undefined,
                from: from || undefined,
                to: to || undefined,
                date_field: dateField,
                search: effectiveSearch || undefined,
                status: status || undefined,
                page,
                per_page: pageSize,
            })
                .then((response) => {
                    if (!active) return
                    setFailure(null)
                    setResult({
                        key: requestKey,
                        rows: response.data.data,
                        total: response.data.meta.total,
                        amount: response.data.summary.amount,
                        page: response.data.meta.current_page,
                        lastPage: response.data.meta.last_page,
                    })
                })
                .catch(() => {
                    if (active) {
                        setFailure({
                            key: requestKey,
                            message: 'Unable to load this report.',
                        })
                    }
                })
        }

        return () => {
            active = false
        }
    }, [
        activityQuery,
        dateField,
        from,
        page,
        range,
        report,
        refreshKey,
        requestKey,
        effectiveSearch,
        status,
        to,
    ])

    useEffect(() => {
        if (!ticketReference || report !== 'payments') return

        let active = true
        const key = `${report}|${ticketReference}|${refreshKey}`

        getAdminTicketVerification(ticketReference)
            .then((response) => {
                if (active) {
                    setTicketVerificationResult({
                        key,
                        data: response.data.data,
                    })
                }
            })
            .catch(() => {
                if (active) {
                    setTicketVerificationResult({
                        key,
                        error: 'Unable to verify this ticket. Check your connection and try again.',
                    })
                }
            })

        return () => {
            active = false
        }
    }, [refreshKey, report, ticketReference])

    const updateParams = (updates: Record<string, string | null>) => {
        setExpandedRow(null)
        setExportError('')
        const next = new URLSearchParams(searchParams)
        Object.entries(updates).forEach(([key, value]) => {
            if (value) next.set(key, value)
            else next.delete(key)
        })
        if (!('page' in updates)) next.delete('page')
        setSearchParams(next, { replace: true })
    }

    const handleDateRange = (value: ReportRange) => {
        updateParams({ range: value || null, from: null, to: null })
    }

    const handleExport = async () => {
        if (exporting) return
        setExporting(true)
        setExportError('')
        try {
            const response =
                report === 'activity'
                    ? await exportActivityLogs(activityQuery)
                    : await exportAdminReport({
                          report,
                          range: range || undefined,
                          from: from || undefined,
                          to: to || undefined,
                          date_field: dateField,
                          search: effectiveSearch || undefined,
                          status: status || undefined,
                      })
            const url = URL.createObjectURL(response.data)
            const anchor = document.createElement('a')
            anchor.href = url
            anchor.download = `villacorz-${report}-${dateValue(new Date())}.csv`
            document.body.appendChild(anchor)
            anchor.click()
            anchor.remove()
            URL.revokeObjectURL(url)
        } catch {
            setExportError('Unable to export this report. Please try again.')
        } finally {
            setExporting(false)
        }
    }

    const handleSaveView = () => {
        const name = viewName.trim()
        if (!name) return
        const next = [
            ...savedViews.filter((view) => view.name !== name),
            { name, query: searchParams.toString() },
        ]
        setSavedViews(next)
        window.localStorage.setItem('admin-report-views', JSON.stringify(next))
        setViewName('')
    }

    const handleMarkRead = async (id: number) => {
        try {
            await markContactMessageRead(id)
            window.dispatchEvent(new Event('villacorz:contact-message-read'))
            setRefreshKey((current) => current + 1)
        } catch {
            setExportError('Unable to mark the contact message as read.')
        }
    }

    const handleApproveCancellation = async (
        row: AdminReportRow,
    ): Promise<boolean> => {
        setActionBusyId(row.id)
        setActionError('')
        try {
            await approveCancellationRequest(row.id, {
                decision_notes: decisionNotes[row.id]?.trim() || undefined,
                refund_amount: refundAmounts[row.id] ? Number(refundAmounts[row.id]) : undefined,
            })
            setRefreshKey((current) => current + 1)
            return true
        } catch {
            setActionError('Unable to approve this cancellation request.')
            return false
        } finally {
            setActionBusyId(null)
        }
    }

    const handleRejectCancellation = async (
        row: AdminReportRow,
    ): Promise<boolean> => {
        setActionBusyId(row.id)
        setActionError('')
        try {
            await rejectCancellationRequest(row.id, {
                decision_notes: decisionNotes[row.id]?.trim() || undefined,
            })
            setRefreshKey((current) => current + 1)
            return true
        } catch {
            setActionError('Unable to reject this cancellation request.')
            return false
        } finally {
            setActionBusyId(null)
        }
    }

    const handleMarkRefunded = async (
        row: AdminReportRow,
    ): Promise<boolean> => {
        const amount = refundAmounts[row.id] || String(row.meta?.refund_amount ?? row.meta?.payment_amount ?? '')
        if (!amount || Number(amount) <= 0) {
            setActionError('Refund amount is required.')
            return false
        }
        setActionBusyId(row.id)
        setActionError('')
        try {
            await markCancellationRefunded(row.id, {
                refund_amount: Number(amount),
                refund_notes: decisionNotes[row.id]?.trim() || undefined,
            })
            setRefreshKey((current) => current + 1)
            return true
        } catch {
            setActionError('Unable to mark this refund as completed.')
            return false
        } finally {
            setActionBusyId(null)
        }
    }

    const handleRefundPayment = async (
        row: AdminReportRow,
    ): Promise<boolean> => {
        const amount = refundAmounts[row.id] || String(row.meta?.refundable_amount ?? row.meta?.net_amount ?? row.meta?.payment_amount ?? row.amount ?? '')
        const reference = String(row.meta?.payment_reference ?? row.reference ?? '')
        if (!reference) {
            setActionError('Payment reference is missing.')
            return false
        }
        if (!amount || Number(amount) <= 0) {
            setActionError('Refund amount is required.')
            return false
        }
        setActionBusyId(row.id)
        setActionError('')
        try {
            await refundPayment(reference, {
                amount: Number(amount),
                notes: decisionNotes[row.id]?.trim() || undefined,
            })
            setRefreshKey((current) => current + 1)
            return true
        } catch {
            setActionError('Unable to refund this payment.')
            return false
        } finally {
            setActionBusyId(null)
        }
    }

    const handleReviewStatus = async (
        row: AdminReportRow,
        nextStatus: 'published' | 'hidden',
    ): Promise<boolean> => {
        setActionBusyId(row.id)
        setActionError('')
        try {
            await setReviewStatus(row.id, nextStatus)
            setRefreshKey((current) => current + 1)
            return true
        } catch {
            setActionError('Unable to update review status.')
            return false
        } finally {
            setActionBusyId(null)
        }
    }

    const handleViewProof = async (row: AdminReportRow) => {
        setActionBusyId(row.id)
        setExportError('')
        try {
            const response = await downloadCancellationProof(row.id)
            const url = URL.createObjectURL(response.data)
            window.open(url, '_blank', 'noopener,noreferrer')
            window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
        } catch {
            setExportError('Unable to open the cancellation proof.')
        } finally {
            setActionBusyId(null)
        }
    }

    const openSchedules = async () => {
        setScheduleOpen(true)
        setScheduleError('')
        try {
            const response = await getReportSchedules()
            setSchedules(response.data.data)
        } catch {
            setScheduleError('Unable to load scheduled exports.')
        }
    }

    const handleSchedule = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        if (report === 'activity' || scheduleSaving) return
        setScheduleSaving(true)
        setScheduleError('')
        try {
            const response = await createReportSchedule({
                report,
                email: scheduleEmail,
                frequency: scheduleFrequency,
            })
            setSchedules((current) => [response.data.data, ...current])
            setScheduleEmail('')
        } catch {
            setScheduleError('Unable to schedule this export. Check the email and try again.')
        } finally {
            setScheduleSaving(false)
        }
    }

    const removeSchedule = async (id: number): Promise<boolean> => {
        setScheduleDeletingId(id)
        setActionError('')
        try {
            await deleteReportSchedule(id)
            setSchedules((current) => current.filter((schedule) => schedule.id !== id))
            return true
        } catch {
            setActionError('Unable to cancel this scheduled export.')
            return false
        } finally {
            setScheduleDeletingId(null)
        }
    }

    const formatRowAmount = (row: AdminReportRow) => {
        if (report === 'traffic') return '1'
        if (row.amount === null) return '-'
        return report === 'reviews' ? `${row.amount}/5` : money(row.amount)
    }

    const reportColumns: AdminTableColumn<AdminReportRow>[] = [
        {
            key: 'reference',
            label:
                report === 'guests'
                    ? 'Guest ID'
                    : report === 'traffic'
                      ? 'View ID'
                      : 'Reference',
            render: (row) => (
                <button
                    type="button"
                    onClick={() =>
                        setExpandedRow(expandedRow === row.id ? null : row.id)
                    }
                    aria-expanded={expandedRow === row.id}
                    className={`inline-flex min-h-11 items-center rounded-sm font-mono text-[11px] font-semibold tabular-nums text-[#006dfc] ${focusRing}`}
                >
                    {row.reference}
                </button>
            ),
        },
        {
            key: 'date',
            label: dateField === 'check_in' ? 'Check-in' : 'Date',
            className: 'hidden sm:table-cell',
            render: (row) => (
                <span className="font-mono text-[11px] tabular-nums text-slate-600">
                    {formatRowDate(row.date)}
                </span>
            ),
        },
        {
            key: 'label',
            label:
                report === 'guests'
                    ? 'Guest'
                    : report === 'traffic'
                      ? 'Page'
                      : 'Name',
            render: (row) => (
                <span className="block max-w-48 truncate text-xs font-medium text-slate-900">
                    {row.label}
                </span>
            ),
        },
        {
            key: 'detail',
            label: report === 'traffic' ? 'Referrer' : 'Details',
            className: 'hidden md:table-cell',
            render: (row) => (
                <span className="block max-w-sm truncate text-xs text-slate-600">
                    {row.detail}
                </span>
            ),
        },
        {
            key: 'status',
            label: 'Status',
            render: (row) => (
                <span className="inline-flex min-h-11 items-center gap-2 text-[11px] text-slate-700">
                    <span
                        aria-hidden="true"
                        className={`size-1.5 rounded-full ${statusColor(row.status)}`}
                    />
                    {humanize(row.status)}
                </span>
            ),
        },
        {
            key: 'amount',
            label:
                report === 'reviews'
                    ? 'Rating'
                    : report === 'traffic'
                      ? 'Views'
                      : 'Amount',
            align: 'right',
            render: (row) => (
                <span className="font-mono text-xs tabular-nums text-slate-800">
                    {formatRowAmount(row)}
                </span>

            ),
        },
        ...(report === 'contacts'
            ? [
                  {
                      key: 'action',
                      label: 'Action',
                      align: 'right' as const,
                      render: (row: AdminReportRow) =>
                          row.status === 'unread' ? (
                              <button
                                  type="button"
                                  onClick={() => void handleMarkRead(row.id)}
                                  className={`min-h-11 rounded-sm px-2 text-[10px] font-semibold text-[#006dfc] ${focusRing}`}
                              >
                                  Mark read
                              </button>
                          ) : null,
                  },
              ]
            : report === 'cancellations'
              ? [
                    {
                        key: 'action',
                        label: 'Action',
                        align: 'right' as const,
                        render: (row: AdminReportRow) => (
                            <div className="flex justify-end gap-2">
                                {row.status === 'pending' && (
                                    <>
                                        <button type="button" disabled={actionBusyId === row.id} onClick={() => openAction({ kind: 'approve-cancellation', row })} className={`min-h-11 rounded-sm px-2 text-[10px] font-semibold text-emerald-700 disabled:opacity-50 ${focusRing}`}>Approve</button>
                                        <button type="button" disabled={actionBusyId === row.id} onClick={() => openAction({ kind: 'reject-cancellation', row })} className={`min-h-11 rounded-sm px-2 text-[10px] font-semibold text-rose-700 disabled:opacity-50 ${focusRing}`}>Reject</button>
                                    </>
                                )}
                                {row.status === 'approved' && row.meta?.refund_status === 'refund_pending' && (
                                    <button type="button" disabled={actionBusyId === row.id} onClick={() => openAction({ kind: 'mark-refunded', row })} className={`min-h-11 rounded-sm px-2 text-[10px] font-semibold text-[#006dfc] disabled:opacity-50 ${focusRing}`}>Mark refunded</button>
                                )}
                            </div>
                        ),
                    },
                ]
              : report === 'reviews'
                ? [
                      {
                          key: 'action',
                          label: 'Action',
                          align: 'right' as const,
                          render: (row: AdminReportRow) => (
                              <div className="flex justify-end gap-2">
                                  {row.status !== 'published' && (
                                      <button type="button" disabled={actionBusyId === row.id} onClick={() => openAction({ kind: 'review-status', row, nextStatus: 'published' })} className={`min-h-11 rounded-sm px-2 text-[10px] font-semibold text-emerald-700 disabled:opacity-50 ${focusRing}`}>Publish</button>
                                  )}
                                  {row.status !== 'hidden' && (
                                      <button type="button" disabled={actionBusyId === row.id} onClick={() => openAction({ kind: 'review-status', row, nextStatus: 'hidden' })} className={`min-h-11 rounded-sm px-2 text-[10px] font-semibold text-rose-700 disabled:opacity-50 ${focusRing}`}>Hide</button>
                                  )}
                              </div>
                          ),
                      },
                  ]
                : report === 'payments'
                  ? [
                        {
                            key: 'action',
                            label: 'Action',
                            align: 'right' as const,
                            render: (row: AdminReportRow) => {
                                const refundable = (row.meta?.refundable_amount ?? 0) > 0
                                const canRefund = refundable && ['paid', 'refund_pending'].includes(row.status)
                                return canRefund ? (
                                    <button
                                        type="button"
                                        disabled={actionBusyId === row.id}
                                        onClick={() =>
                                            openAction({
                                                kind: 'refund-payment',
                                                row,
                                            })
                                        }
                                        className={`min-h-11 rounded-sm px-2 text-[10px] font-semibold text-[#006dfc] disabled:opacity-50 ${focusRing}`}
                                    >
                                        Refund
                                    </button>
                                ) : null
                            },
                        },
                    ]
                : []),
    ]

    const renderExpandedDetails = (row: AdminReportRow) => (
        <dl className="grid gap-3 sm:grid-cols-2">
            <div>
                <dt className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                    Reference
                </dt>
                <dd className="mt-1 font-mono text-xs tabular-nums">
                    {row.reference}
                </dd>
            </div>
            <div>
                <dt className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                    Date
                </dt>
                <dd className="mt-1 font-mono text-xs tabular-nums">
                    {formatRowDate(row.date)}
                </dd>
            </div>
            <div className="sm:col-span-2">
                <dt className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                    {report === 'contacts' ? 'Message' : 'Details'}
                </dt>
                <dd className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                    {row.detail || '?'}
                </dd>
            </div>
            {report === 'cancellations' && (
                <>
                    <div><dt className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">Booking / payment</dt><dd className="mt-1 text-xs text-slate-700">{row.meta?.booking_status ?? '?'} ? {row.meta?.payment_status ?? '?'}{row.meta?.payment_amount != null ? ` ? ${money(row.meta.payment_amount)}` : ''}</dd></div>
                    <div><dt className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">Request type</dt><dd className="mt-1 text-xs text-slate-700">{row.meta?.request_type === 'completed_refund' ? 'Completed booking refund' : 'Emergency cancellation'}</dd></div>
                    <div><dt className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">Refund</dt><dd className="mt-1 text-xs text-slate-700">{humanize(row.meta?.refund_status ?? 'not_applicable')}{row.meta?.refund_amount != null ? ` ? ${money(row.meta.refund_amount)}` : ''}</dd></div>
                    {row.meta?.has_proof && <div><dt className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">Proof</dt><dd className="mt-1"><button type="button" disabled={actionBusyId === row.id} onClick={() => void handleViewProof(row)} className={`min-h-11 text-xs font-semibold text-[#006dfc] disabled:opacity-50 ${focusRing}`}>View proof{row.meta.proof_name ? ` (${row.meta.proof_name})` : ''}</button></dd></div>}
                    <div className="sm:col-span-2 grid gap-3">
                        <label className="block"><span className="mb-1 block text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">Decision/refund notes</span><textarea value={decisionNotes[row.id] ?? row.meta?.decision_notes ?? ''} onChange={(e) => setDecisionNotes((c) => ({ ...c, [row.id]: e.target.value }))} rows={2} className={`w-full rounded-lg border border-[rgba(0,0,0,0.1)] px-3 py-2 text-sm ${focusRing}`} /></label>
                        <label className="block"><span className="mb-1 block text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">Refund amount</span><input type="number" min="0" step="0.01" value={refundAmounts[row.id] ?? String(row.meta?.refundable_amount ?? row.meta?.net_amount ?? row.amount ?? '')} onChange={(e) => setRefundAmounts((c) => ({ ...c, [row.id]: e.target.value }))} className={`h-11 w-full rounded-lg border border-[rgba(0,0,0,0.1)] px-3 text-sm ${focusRing}`} /></label>
                    </div>
                </>
            )}
            {report === 'payments' && (
                <>
                    <div><dt className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">Booking / payment</dt><dd className="mt-1 text-xs text-slate-700">{row.meta?.booking_status ?? '?'} ? {row.meta?.payment_status ?? row.status}</dd></div>
                    <div><dt className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">Refunded / net</dt><dd className="mt-1 text-xs text-slate-700">{money(row.meta?.refunded_amount ?? 0)} refunded ? {money(row.meta?.net_amount ?? row.amount ?? 0)} net</dd></div>
                    <div className="sm:col-span-2 grid gap-3">
                        <label className="block"><span className="mb-1 block text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">Refund notes</span><textarea value={decisionNotes[row.id] ?? ''} onChange={(e) => setDecisionNotes((c) => ({ ...c, [row.id]: e.target.value }))} rows={2} className={`w-full rounded-lg border border-[rgba(0,0,0,0.1)] px-3 py-2 text-sm ${focusRing}`} /></label>
                        <label className="block"><span className="mb-1 block text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">Refund amount</span><input type="number" min="0" step="0.01" value={refundAmounts[row.id] ?? String(row.meta?.refundable_amount ?? row.meta?.net_amount ?? row.amount ?? '')} onChange={(e) => setRefundAmounts((c) => ({ ...c, [row.id]: e.target.value }))} className={`h-11 w-full rounded-lg border border-[rgba(0,0,0,0.1)] px-3 text-sm ${focusRing}`} /></label>
                    </div>
                </>
            )}
        </dl>
    )

    const renderMobileCard = (row: AdminReportRow) => {
        const expanded = expandedRow === row.id
        const actionColumn = reportColumns.find((column) => column.key === 'action')

        return (
            <div className="min-w-0 px-4 py-3">
                <div className="flex min-w-0 items-start justify-between gap-3">
                    <button
                        type="button"
                        onClick={() =>
                            setExpandedRow(expanded ? null : row.id)
                        }
                        aria-expanded={expanded}
                        className={`inline-flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-sm text-left ${focusRing}`}
                    >
                        <span className="truncate font-mono text-[11px] font-semibold tabular-nums text-[#006dfc]">
                            {row.reference}
                        </span>
                        <ChevronDown
                            aria-hidden="true"
                            className={`size-4 shrink-0 text-slate-400 transition-transform duration-150 motion-reduce:transition-none ${expanded ? 'rotate-180' : ''}`}
                        />
                    </button>
                    <span className="inline-flex shrink-0 items-center gap-1.5 pt-3 text-[11px] text-slate-700">
                        <span
                            aria-hidden="true"
                            className={`size-1.5 rounded-full ${statusColor(row.status)}`}
                        />
                        {humanize(row.status)}
                    </span>
                </div>
                <p className="mt-2 break-words text-xs font-medium text-slate-900">
                    {row.label}
                </p>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-slate-500">
                    <span className="font-mono tabular-nums">
                        {formatRowDate(row.date)}
                    </span>
                    <span className="font-mono tabular-nums text-slate-800">
                        {formatRowAmount(row)}
                    </span>
                </div>
                {actionColumn && (
                    <div className="mt-3 flex flex-wrap gap-2">
                        {actionColumn.render(row)}
                    </div>
                )}
                {expanded && (
                    <div className="mt-3 rounded-lg border border-[rgba(0,0,0,0.06)] bg-slate-50/60 p-3">
                        {renderExpandedDetails(row)}
                    </div>
                )}
            </div>
        )
    }

    const statusOptions = [
        ...(report === 'bookings'
            ? ['check_ins', 'pending_payment', 'confirmed', 'expired', 'cancelled']
            : report === 'cancellations'
              ? ['pending', 'approved', 'rejected']
              : report === 'reviews'
                ? ['pending', 'published', 'hidden']
                : report === 'payments'
                  ? ['pending', 'paid', 'refund_pending', 'refunded', 'expired', 'cancelled']
                  : report === 'contacts'
                    ? ['unread', 'read']
                    : []),
    ].map((value) => ({
        value,
        label: value === 'check_ins' ? 'Check-ins' : humanize(value),
    }))
    const filterStatusOptions = [
        { value: '', label: 'All' },
        ...statusOptions,
    ]

    const pendingDialog = (() => {
        if (!pendingAction) return null

        if (pendingAction.kind === 'remove-schedule') {
            const { schedule } = pendingAction
            return (
                <ConfirmDialog
                    title="Cancel scheduled export?"
                    description="This stops future emails for this schedule. Reports already sent are not affected."
                    confirmLabel="Cancel schedule"
                    loadingLabel="Cancelling…"
                    loading={scheduleDeletingId === schedule.id}
                    error={actionError}
                    summary={[
                        {
                            label: 'Report',
                            value: humanize(schedule.report),
                        },
                        {
                            label: 'Frequency',
                            value: humanize(schedule.frequency),
                        },
                        {
                            label: 'Email',
                            value: schedule.email,
                        },
                    ]}
                    onCancel={() => {
                        if (scheduleDeletingId === null) {
                            setPendingAction(null)
                            setActionError('')
                        }
                    }}
                    onConfirm={() => {
                        void removeSchedule(schedule.id).then((ok) => {
                            if (ok) setPendingAction(null)
                        })
                    }}
                />
            )
        }

        const { row } = pendingAction
        const refundAmount =
            refundAmounts[row.id] ||
            String(
                row.meta?.refund_amount ??
                    row.meta?.refundable_amount ??
                    row.meta?.net_amount ??
                    row.meta?.payment_amount ??
                    row.amount ??
                    '',
            )

        if (pendingAction.kind === 'approve-cancellation') {
            return (
                <ConfirmDialog
                    title="Approve cancellation request?"
                    description="This approves the guest's cancellation. If a refund amount is set, it will be recorded as pending until you mark it refunded."
                    confirmLabel="Approve cancellation"
                    loadingLabel="Approving…"
                    confirmVariant="primary"
                    loading={actionBusyId === row.id}
                    error={actionError}
                    summary={[
                        {
                            label: 'Reference',
                            value: row.reference,
                            mono: true,
                        },
                        {
                            label: 'Guest',
                            value: row.label,
                        },
                        ...(refundAmount && Number(refundAmount) > 0
                            ? [
                                  {
                                      label: 'Refund',
                                      value: money(Number(refundAmount)),
                                      mono: true,
                                  },
                              ]
                            : []),
                    ]}
                    onCancel={() => {
                        if (actionBusyId === null) {
                            setPendingAction(null)
                            setActionError('')
                        }
                    }}
                    onConfirm={() => {
                        void handleApproveCancellation(row).then((ok) => {
                            if (ok) setPendingAction(null)
                        })
                    }}
                />
            )
        }

        if (pendingAction.kind === 'reject-cancellation') {
            return (
                <ConfirmDialog
                    title="Reject cancellation request?"
                    description="The booking stays active and the guest is not refunded. Add decision notes before confirming if you want to explain why."
                    confirmLabel="Reject request"
                    loadingLabel="Rejecting…"
                    loading={actionBusyId === row.id}
                    error={actionError}
                    summary={[
                        {
                            label: 'Reference',
                            value: row.reference,
                            mono: true,
                        },
                        {
                            label: 'Guest',
                            value: row.label,
                        },
                    ]}
                    onCancel={() => {
                        if (actionBusyId === null) {
                            setPendingAction(null)
                            setActionError('')
                        }
                    }}
                    onConfirm={() => {
                        void handleRejectCancellation(row).then((ok) => {
                            if (ok) setPendingAction(null)
                        })
                    }}
                />
            )
        }

        if (pendingAction.kind === 'mark-refunded') {
            return (
                <ConfirmDialog
                    title="Mark refund as completed?"
                    description="Confirm that the refund was actually sent to the guest. This updates the cancellation and payment records."
                    confirmLabel="Mark completed"
                    loadingLabel="Updating…"
                    loading={actionBusyId === row.id}
                    error={actionError}
                    summary={[
                        {
                            label: 'Reference',
                            value: row.reference,
                            mono: true,
                        },
                        {
                            label: 'Refund amount',
                            value: refundAmount
                                ? money(Number(refundAmount))
                                : '-',
                            mono: true,
                        },
                    ]}
                    onCancel={() => {
                        if (actionBusyId === null) {
                            setPendingAction(null)
                            setActionError('')
                        }
                    }}
                    onConfirm={() => {
                        void handleMarkRefunded(row).then((ok) => {
                            if (ok) setPendingAction(null)
                        })
                    }}
                />
            )
        }

        if (pendingAction.kind === 'refund-payment') {
            const reference = String(
                row.meta?.payment_reference ?? row.reference ?? '',
            )
            return (
                <ConfirmDialog
                    title="Refund this payment?"
                    description="This sends the refund through the payment provider. Only continue after verifying the guest and amount."
                    confirmLabel="Refund payment"
                    loadingLabel="Refunding…"
                    loading={actionBusyId === row.id}
                    error={actionError}
                    summary={[
                        {
                            label: 'Payment',
                            value: reference || '-',
                            mono: true,
                        },
                        {
                            label: 'Refund amount',
                            value: refundAmount
                                ? money(Number(refundAmount))
                                : '-',
                            mono: true,
                        },
                    ]}
                    onCancel={() => {
                        if (actionBusyId === null) {
                            setPendingAction(null)
                            setActionError('')
                        }
                    }}
                    onConfirm={() => {
                        void handleRefundPayment(row).then((ok) => {
                            if (ok) setPendingAction(null)
                        })
                    }}
                />
            )
        }

        const publishing = pendingAction.nextStatus === 'published'
        return (
            <ConfirmDialog
                title={
                    publishing
                        ? 'Publish this review?'
                        : 'Hide this review?'
                }
                description={
                    publishing
                        ? 'The review becomes visible on the public site again.'
                        : 'The review is removed from the public site but kept in your records. You can publish it again later.'
                }
                confirmLabel={publishing ? 'Publish review' : 'Hide review'}
                loadingLabel={publishing ? 'Publishing…' : 'Hiding…'}
                confirmVariant={publishing ? 'primary' : 'danger'}
                loading={actionBusyId === row.id}
                error={actionError}
                summary={[
                    {
                        label: 'Reference',
                        value: row.reference,
                        mono: true,
                    },
                    {
                        label: 'Guest',
                        value: row.label,
                    },
                    ...(row.amount != null
                        ? [
                              {
                                  label: 'Rating',
                                  value: `${row.amount}/5`,
                                  mono: true,
                              },
                          ]
                        : []),
                ]}
                onCancel={() => {
                    if (actionBusyId === null) {
                        setPendingAction(null)
                        setActionError('')
                    }
                }}
                onConfirm={() => {
                    void handleReviewStatus(
                        row,
                        pendingAction.nextStatus,
                    ).then((ok) => {
                        if (ok) setPendingAction(null)
                    })
                }}
            />
        )
    })()

    return (
        <main className="min-h-screen bg-white pb-12 text-slate-900">
            <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
                <section className="grid grid-cols-1 gap-6 border-b border-[rgba(0,0,0,0.06)] pb-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
                    <div className="flex min-w-0 flex-col justify-center gap-6 rounded-[20px] bg-[#0066FF] p-6 text-white shadow-[0_12px_32px_rgba(0,102,255,0.22)] sm:p-8">
                        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
                            <div className="min-w-0">
                                <h1 className="text-left font-jakarta-serif text-3xl font-bold leading-[1.05] tracking-tight sm:text-4xl">
                                    <span className="block">Your</span>
                                    <span className="block">Reports</span>
                                </h1>
                                <p className="mt-2 max-w-xs text-pretty text-xs leading-5 text-white/85 sm:max-w-sm sm:text-sm sm:leading-6">
                                    Explore financial activity, stays, requests, guest feedback, and system events
                                </p>
                            </div>
                            <div className="shrink-0 text-center sm:min-w-44">
                                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/75">
                                    Total events
                                </p>
                                <Link
                                    to="/reports?report=activity"
                                    className="mt-2 inline-block rounded-md font-jakarta-serif text-[60px] font-extrabold leading-none tracking-tight tabular-nums transition-colors hover:text-white/80 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
                                >
                                    {activitySummary
                                        ? numberFormatter.format(activitySummary.total)
                                        : '-'}
                                </Link>
                            </div>
                        </div>
                    </div>

                    <div className="flex min-w-0 flex-col gap-4">
                        <AdminFilterPills
                            label="Report type"
                            value={report}
                            onChange={(value) =>
                                updateParams({
                                    report: value,
                                    ticket: null,
                                    status: null,
                                    category: null,
                                    date_field: null,
                                })
                            }
                            options={reportOptions}
                            pill
                        />

                        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                            <AdminSearchInput
                                id="report-search"
                                className="min-w-0 flex-1"
                                label="Search"
                                placeholder={
                                    report === 'guests'
                                        ? 'Name or email'
                                        : report === 'traffic'
                                          ? 'Page or referrer'
                                          : report === 'bookings'
                                            ? 'Reference, name, or room'
                                            : 'Reference or name'
                                }
                                value={effectiveSearch}
                                onChange={(value) =>
                                    updateParams({
                                        ticket: null,
                                        search: value || null,
                                    })
                                }
                            />
                            <label className="w-full shrink-0 sm:w-36">
                                <span className="mb-1 block text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                    {dateField === 'check_in' ? 'Check-in from' : 'From'}
                                </span>
                                <input
                                    type="date"
                                    value={from}
                                    max={to || undefined}
                                    placeholder="mm/dd/yyyy"
                                    onChange={(event) =>
                                        updateParams({
                                            from: event.target.value || null,
                                            range: null,
                                        })
                                    }
                                    className={`h-11 w-full rounded-xl border border-[rgba(0,0,0,0.1)] bg-white px-3 text-sm tabular-nums outline-none focus:border-[#0066FF] focus:ring-2 focus:ring-[#0066FF]/20 [&::-webkit-calendar-picker-indicator]:h-4 [&::-webkit-calendar-picker-indicator]:w-4 [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-60 ${focusRing}`}
                                />
                            </label>
                            <label className="w-full shrink-0 sm:w-36">
                                <span className="mb-1 block text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                    {dateField === 'check_in' ? 'Check-in to' : 'To'}
                                </span>
                                <input
                                    type="date"
                                    value={to}
                                    min={from || undefined}
                                    placeholder="mm/dd/yyyy"
                                    onChange={(event) =>
                                        updateParams({
                                            to: event.target.value || null,
                                            range: null,
                                        })
                                    }
                                    className={`h-11 w-full rounded-xl border border-[rgba(0,0,0,0.1)] bg-white px-3 text-sm tabular-nums outline-none focus:border-[#0066FF] focus:ring-2 focus:ring-[#0066FF]/20 [&::-webkit-calendar-picker-indicator]:h-4 [&::-webkit-calendar-picker-indicator]:w-4 [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-60 ${focusRing}`}
                                />
                            </label>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            {dateRangeOptions.map(({ value, label }) => (
                                <button
                                    key={value || 'all'}
                                    type="button"
                                    aria-pressed={range === value}
                                    onClick={() => handleDateRange(value)}
                                    className={`min-h-11 rounded-lg px-3 text-[10px] font-semibold ${focusRing} ${
                                        range === value
                                            ? 'bg-white text-[#006dfc]'
                                            : 'text-slate-600 hover:bg-slate-100'
                                    }`}
                                >
                                    {label}
                                </button>
                            ))}
                            <button
                                type="button"
                                onClick={() =>
                                    updateParams({
                                        range: null,
                                        from: null,
                                        to: null,
                                        search: null,
                                        status: null,
                                        ticket: null,
                                        date_field: null,
                                    })
                                }
                                className={`min-h-11 rounded-lg px-3 text-[10px] font-semibold text-slate-600 hover:bg-slate-100 ${focusRing}`}
                            >
                                Clear
                            </button>
                            <button
                                type="button"
                                onClick={() => void handleExport()}
                                disabled={exporting}
                                className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-[#0066FF]/30 bg-white px-4 text-xs font-semibold text-[#0066FF] hover:bg-[#0066FF]/5 disabled:opacity-60 sm:ml-auto ${focusRing}`}
                            >
                                <Download className="size-4" aria-hidden="true" />
                                {exporting ? 'Exporting-' : 'Export CSV'}
                            </button>
                        </div>

                        {statusOptions.length > 1 && (
                            <AdminFilterPills
                                label="Filter by status"
                                value={status}
                                onChange={(value) =>
                                    updateParams({ status: value || null })
                                }
                                options={filterStatusOptions}
                            />
                        )}
                        {report === 'activity' && (
                            <AdminFilterPills
                                label="Filter activity category"
                                value={category}
                                onChange={(value) =>
                                    updateParams({
                                        category: value === 'all' ? null : value,
                                    })
                                }
                                options={[
                                    { value: 'all', label: 'All events' },
                                    { value: 'changes', label: 'Changes' },
                                    { value: 'access', label: 'Access' },
                                ]}
                            />
                        )}
                    </div>
                </section>

                {ticketReference && report === 'payments' && (
                    <AdminCard
                        className={`border-s-4 ${
                            ticketVerification?.valid
                                ? 'border-s-emerald-500'
                                : ticketVerificationLoading || ticketVerificationError
                                  ? 'border-slate-300'
                                  : 'border-s-rose-500'
                        }`}
                    >
                        <div
                            aria-live="polite"
                            className="flex items-start gap-3"
                        >
                            {ticketVerification?.valid ? (
                                <CircleCheck
                                    className="mt-0.5 size-6 shrink-0 text-emerald-600"
                                    aria-hidden="true"
                                />
                            ) : (
                                <CircleX
                                    className={`mt-0.5 size-6 shrink-0 ${
                                        ticketVerificationLoading || ticketVerificationError
                                            ? 'text-slate-400'
                                            : 'text-rose-600'
                                    }`}
                                    aria-hidden="true"
                                />
                            )}
                            <div className="min-w-0 flex-1">
                                <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                    Ticket verification
                                </p>
                                <h2 className="mt-1 font-jakarta-serif text-xl font-bold tracking-tight text-slate-950">
                                    {ticketVerificationLoading
                                        ? 'Checking reservation…'
                                        : ticketVerificationError
                                          ? 'Verification unavailable'
                                          : !ticketVerification?.exists
                                            ? 'Ticket not found'
                                            : ticketVerification.valid
                                              ? 'Verified for check-in'
                                              : 'Reservation is not valid for check-in'}
                                </h2>
                                <p className="mt-1 break-all font-mono text-xs tabular-nums text-slate-600">
                                    {ticketReference}
                                </p>
                                {ticketVerificationError ? (
                                    <div className="mt-3 flex flex-wrap items-center gap-3">
                                        <p role="alert" className="text-sm text-rose-700">
                                            {ticketVerificationError}
                                        </p>
                                        <button
                                            type="button"
                                            onClick={() => setRefreshKey((current) => current + 1)}
                                            className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-xs font-semibold text-[#006dfc] hover:bg-slate-100 ${focusRing}`}
                                        >
                                            <RefreshCw className="size-4" aria-hidden="true" />
                                            Try again
                                        </button>
                                    </div>
                                ) : ticketVerification?.exists ? (
                                    <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                                        <div>
                                            <dt className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                                Guest
                                            </dt>
                                            <dd className="mt-1 font-medium text-slate-900">
                                                {ticketVerification.guest_name}
                                            </dd>
                                        </div>
                                        <div>
                                            <dt className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                                Stay
                                            </dt>
                                            <dd className="mt-1 text-slate-700">
                                                {ticketVerification.check_in} – {ticketVerification.check_out}
                                            </dd>
                                        </div>
                                        <div>
                                            <dt className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                                Accommodation
                                            </dt>
                                            <dd className="mt-1 text-slate-700">
                                                {ticketVerification.room_names.join(', ') || 'Villa Corz stay'}
                                            </dd>
                                        </div>
                                        <div>
                                            <dt className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                                Booking / payment
                                            </dt>
                                            <dd className="mt-1 text-slate-700">
                                                {humanize(ticketVerification.booking_status ?? 'unknown')} / {humanize(ticketVerification.payment_status ?? 'unpaid')}
                                            </dd>
                                        </div>
                                    </dl>
                                ) : null}
                            </div>
                        </div>
                    </AdminCard>
                )}

                <AdminStatStrip
                    stats={[
                        {
                            label: 'Matching rows',
                            value: loading ? '-' : numberFormatter.format(total),
                            href: `/reports?${searchParams.toString()}`,
                        },
                        ...(report === 'revenue' || report === 'payments' || report === 'bookings'
                            ? [
                                  {
                                      label: report === 'bookings' ? 'Booking value' : 'Amount',
                                      value: loading ? '-' : money(totalAmount),
                                      href: `/reports?${searchParams.toString()}`,
                                  },
                              ]
                            : []),
                        ...(report === 'activity' && activitySummary
                            ? [
                                  {
                                      label: 'Recorded today',
                                      value: numberFormatter.format(activitySummary.today),
                                  },
                              ]
                            : []),
                    ]}
                />

                {report === 'revenue' && (
                    <AdminCard className="overflow-hidden">
                        <button
                            type="button"
                            onClick={() => setShowComparison((v) => !v)}
                            aria-expanded={showComparison}
                            aria-controls="revenue-comparison-panel"
                            className={`flex w-full items-center justify-between gap-4 text-left ${focusRing}`}
                        >
                            <div className="min-w-0">
                                <p className="inline-flex items-center gap-2 text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                    <BarChart3 className="size-3.5 text-[#0066FF]" aria-hidden="true" />
                                    Revenue period view
                                </p>
                                <p className="mt-1 text-sm text-slate-600">
                                    {showComparison ? 'Hide revenue period view' : 'View one period or compare paid revenue across two date ranges.'}
                                </p>
                            </div>
                            <ChevronDown
                                aria-hidden="true"
                                className={`size-5 shrink-0 text-slate-400 transition-transform duration-150 motion-reduce:transition-none ${showComparison ? 'rotate-180' : ''}`}
                            />
                        </button>
                        {showComparison && (
                            <div id="revenue-comparison-panel" className="mt-5 border-t border-[rgba(0,0,0,0.06)] pt-5">
                                <RevenueComparison />
                            </div>
                        )}
                    </AdminCard>
                )}

                {(error || activityError) && (
                    <p role="alert" className="text-sm text-rose-700">
                        {error || exportError || activityError}
                    </p>
                )}

                <AdminCard padding={false}>
                    <div className="flex flex-wrap items-end justify-between gap-3 px-5 pb-3 pt-5">
                        <div>
                            <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                {report === 'activity' ? 'Audit trail' : 'Filtered ledger'}
                            </p>
                            <h2 className="mt-1 font-jakarta-serif text-xl font-bold tracking-tight">
                                {reportOptions.find((option) => option.value === report)?.label} ledger
                            </h2>
                        </div>
                        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-500">
                            {loading ? 'Loading' : `${numberFormatter.format(total)} rows`}
                        </p>
                    </div>
                    <div className="px-5 pb-2">
                        {loading ? (
                            <p role="status" className="py-10 text-center text-sm text-slate-500">
                                Loading report rows-
                            </p>
                        ) : error ? (
                            <div className="flex flex-col items-center gap-3 py-10 text-center">
                                <p className="text-sm text-slate-600">
                                    Report rows could not be loaded.
                                </p>
                                <button
                                    type="button"
                                    onClick={() => setRefreshKey((current) => current + 1)}
                                    className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-xs font-semibold hover:bg-slate-100 ${focusRing}`}
                                >
                                    <RefreshCw className="size-4" aria-hidden="true" />
                                    Retry
                                </button>
                            </div>
                        ) : rows.length === 0 ? (
                            <AdminEmptyState
                                icon={RefreshCw}
                                state="empty"
                                heading="No matching records"
                                subtitle="Change the date range or filters to see more entries."
                                ctaLabel="Clear filters"
                                onAction={() =>
                                    updateParams({
                                        from: null,
                                        to: null,
                                        search: null,
                                        status: null,
                                        ticket: null,
                                    })
                                }
                            />
                        ) : (
                            <>
                                <AdminTable
                                    label={`${report} report ledger`}
                                    columns={reportColumns}
                                    rows={rows}
                                    rowKey={(row) => row.id}
                                    empty={null}
                                    mobileCard={renderMobileCard}
                                />
                                {expandedRow !== null && (
                                    <div className="my-4 hidden rounded-xl border border-[rgba(0,0,0,0.06)] p-4 sm:block">
                                        {rows
                                            .filter((row) => row.id === expandedRow)
                                            .map((row) => (
                                                <div key={row.id}>
                                                    {renderExpandedDetails(row)}
                                                </div>
                                            ))}
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[rgba(0,0,0,0.06)] px-5 py-3">
                        <span className="text-[11px] text-slate-500">
                            Page <span className="font-mono tabular-nums">{result?.page ?? page}</span> of{' '}
                            <span className="font-mono tabular-nums">{lastPage}</span>
                        </span>
                        <div className="flex gap-2">
                            <button
                                type="button"
                                disabled={page <= 1 || loading}
                                onClick={() => updateParams({ page: String(page - 1) })}
                                className={`min-h-11 rounded-lg border border-[rgba(0,0,0,0.08)] px-3 text-xs font-semibold disabled:opacity-40 ${focusRing}`}
                            >
                                Previous
                            </button>
                            <button
                                type="button"
                                disabled={page >= lastPage || loading}
                                onClick={() => updateParams({ page: String(page + 1) })}
                                className={`min-h-11 rounded-lg border border-[rgba(0,0,0,0.08)] px-3 text-xs font-semibold disabled:opacity-40 ${focusRing}`}
                            >
                                Next
                            </button>
                        </div>
                    </div>
                </AdminCard>

                <AdminCard>
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                        <div>
                            <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                Saved views
                            </p>
                            <h2 className="mt-1 font-jakarta-serif text-lg font-bold">
                                Reuse a filter set
                            </h2>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <label>
                                <span className="sr-only">Saved view name</span>
                                <input
                                    value={viewName}
                                    onChange={(event) => setViewName(event.target.value)}
                                    placeholder="Name this view"
                                    className={`h-11 rounded-lg border border-[rgba(0,0,0,0.1)] px-3 text-sm ${focusRing}`}
                                />
                            </label>
                            <button
                                type="button"
                                onClick={handleSaveView}
                                disabled={!viewName.trim()}
                                className={`inline-flex min-h-11 items-center gap-2 rounded-lg border border-[rgba(0,0,0,0.08)] px-3 text-xs font-semibold disabled:opacity-40 ${focusRing}`}
                            >
                                <Save className="size-4" aria-hidden="true" />
                                Save view
                            </button>
                            <button
                                type="button"
                                onClick={() => setShowSavedViews((current) => !current)}
                                className={`inline-flex min-h-11 items-center gap-2 rounded-lg border border-[rgba(0,0,0,0.08)] px-3 text-xs font-semibold ${focusRing}`}
                            >
                                {showSavedViews ? 'Hide views' : 'Saved views'}
                            </button>
                            {report !== 'activity' && (
                                <button
                                    type="button"
                                    onClick={() => void openSchedules()}
                                    className={`inline-flex min-h-11 items-center gap-2 rounded-lg border border-[rgba(0,0,0,0.08)] px-3 text-xs font-semibold ${focusRing}`}
                                >
                                    <Mail className="size-4" aria-hidden="true" />
                                    Schedule email
                                </button>
                            )}
                        </div>
                    </div>
                    {showSavedViews && (
                        <ul className="mt-3 flex flex-wrap gap-2">
                            {savedViews.length === 0 ? (
                                <li className="text-xs text-slate-500">No saved views on this device.</li>
                            ) : (
                                savedViews.map((view) => (
                                    <li key={view.name}>
                                        <button
                                            type="button"
                                            onClick={() => setSearchParams(new URLSearchParams(view.query))}
                                            className={`min-h-11 rounded-lg bg-slate-100 px-3 text-xs font-semibold hover:bg-slate-200 ${focusRing}`}
                                        >
                                            {view.name}
                                        </button>
                                    </li>
                                ))
                            )}
                        </ul>
                    )}
                </AdminCard>
            </div>
            {scheduleOpen && (
                <div
                    className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/40 p-4"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) setScheduleOpen(false)
                    }}
                >
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="schedule-report-title"
                        className="w-full max-w-lg rounded-2xl border border-[rgba(0,0,0,0.06)] bg-white p-5 shadow-[0_12px_36px_rgba(0,0,0,0.12)]"
                    >
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                    Scheduled export
                                </p>
                                <h2 id="schedule-report-title" className="mt-1 font-jakarta-serif text-xl font-bold">
                                    Email {humanize(report)} report
                                </h2>
                            </div>
                            <button
                                type="button"
                                onClick={() => setScheduleOpen(false)}
                                aria-label="Close scheduled report dialog"
                                className={`inline-grid size-11 place-items-center rounded-lg hover:bg-slate-100 ${focusRing}`}
                            >
                                <X className="size-4" aria-hidden="true" />
                            </button>
                        </div>
                        <form onSubmit={(event) => void handleSchedule(event)} className="mt-4">
                            <label className="block">
                                <span className="mb-1 block text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                    Email address
                                </span>
                                <input
                                    type="email"
                                    required
                                    maxLength={254}
                                    value={scheduleEmail}
                                    onChange={(event) => setScheduleEmail(event.target.value)}
                                    className={`h-11 w-full rounded-lg border border-[rgba(0,0,0,0.1)] px-3 text-sm outline-none focus:border-[#006dfc] focus:ring-2 focus:ring-[#006dfc]/20 ${focusRing}`}
                                />
                            </label>
                            <div className="mt-3 block min-w-0">
                                <span className="mb-1 block text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                    Frequency
                                </span>
                                <GlideSelect
                                    ariaLabel="Frequency"
                                    value={scheduleFrequency}
                                    onChange={(value) =>
                                        setScheduleFrequency(value as 'weekly' | 'monthly')
                                    }
                                    options={[
                                        { value: 'weekly', label: 'Weekly - completed Sun-Sat' },
                                        { value: 'monthly', label: 'Monthly - completed month' },
                                    ]}
                                    showTags={false}
                                    size="md"
                                    menuWidth={240}
                                    className="glide-select--fill"
                                />
                            </div>
                            <p className="mt-2 text-xs leading-5 text-slate-500">
                                CSV exports are sent at 8:00 AM on the next scheduled run. The server scheduler must be active.
                            </p>
                            {scheduleError && (
                                <p role="alert" className="mt-3 text-xs text-rose-700">
                                    {scheduleError}
                                </p>
                            )}
                            <div className="mt-4 flex justify-end">
                                <button
                                    type="submit"
                                    disabled={scheduleSaving}
                                    className={`min-h-11 rounded-xl bg-[#006dfc] px-4 text-xs font-semibold text-white hover:bg-[#0057c9] disabled:opacity-50 ${focusRing}`}
                                >
                                    {scheduleSaving ? 'Scheduling-' : 'Schedule export'}
                                </button>
                            </div>
                        </form>
                        <div className="mt-5 border-t border-[rgba(0,0,0,0.06)] pt-4">
                            <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                Active schedules
                            </p>
                            {schedules.length === 0 ? (
                                <p className="mt-2 text-xs text-slate-500">
                                    No scheduled reports yet.
                                </p>
                            ) : (
                                <ul className="mt-2 divide-y divide-[rgba(0,0,0,0.06)]">
                                    {schedules.map((schedule) => (
                                        <li key={schedule.id} className="flex min-h-12 items-center gap-3 py-2">
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate text-xs font-medium">
                                                    {humanize(schedule.report)} - {schedule.frequency}
                                                </span>
                                                <span className="block truncate text-[10px] text-slate-500">
                                                    {schedule.email}
                                                </span>
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    openAction({
                                                        kind: 'remove-schedule',
                                                        schedule,
                                                    })
                                                }
                                                className={`min-h-11 rounded-lg px-2 text-[10px] font-semibold text-rose-700 hover:bg-rose-50 ${focusRing}`}
                                            >
                                                Cancel
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </section>
                </div>
            )}

            {pendingDialog}
        </main>
    )
}

export default Reports
