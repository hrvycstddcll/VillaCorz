import api from './api'
import type {
    AdminReportKind,
    AdminReportResponse,
    AdminReportSchedule,
    AdminTicketVerification,
    ApiEnvelope,
    DashboardRange,
    DashboardGraphInsightRequest,
    DashboardGraphInsightResponse,
    DashboardForecastResult,
    DashboardSummary,
    RevenueComparisonResponse,
} from './types'

export type DashboardForecastOptions = {
    forecastPreset?: '14' | '30' | '60' | '90' | '180' | '365' | '730'
    backtestRange?: 0 | 7 | 14 | 30 | 60 | 90
    includeHolidays?: boolean
    includeWeekends?: boolean
    includeForecast?: boolean
}

const dashboardForecastParams = (
    range: DashboardRange = 'month',
    options: DashboardForecastOptions = {},
) =>
    new URLSearchParams({
        range: String(range),
        forecast_preset: String(options.forecastPreset ?? '30'),
        backtest_range: String(options.backtestRange ?? 14),
        include_holidays: String(options.includeHolidays ?? true),
        include_weekends: String(options.includeWeekends ?? true),
    })

export const getDashboard = (
    range: DashboardRange = 'month',
    options: DashboardForecastOptions = {},
) => {
    const params = dashboardForecastParams(range, options)
    params.set('include_forecast', String(options.includeForecast ?? true))

    return api.get<ApiEnvelope<DashboardSummary>>(`/dashboard?${params.toString()}`)
}

export const getDashboardForecast = (
    range: DashboardRange = 'month',
    options: DashboardForecastOptions = {},
    signal?: AbortSignal,
) =>
    api.get<ApiEnvelope<DashboardForecastResult>>(
        `/dashboard/forecast?${dashboardForecastParams(range, options).toString()}`,
        { signal },
    )

export const getDashboardGraphInsight = (
    payload: DashboardGraphInsightRequest,
    signal?: AbortSignal,
) =>
    api.post<ApiEnvelope<DashboardGraphInsightResponse>>(
        '/dashboard/graph-insight',
        payload,
        { signal },
    )

export const trackPageView = (path: string, referrer?: string) =>
    api.post('/page-views', { path, referrer })

export const getAdminReport = (params: {
    report: AdminReportKind
    range?: DashboardRange
    from?: string
    to?: string
    date_field?: 'check_in'
    search?: string
    status?: string
    page?: number
    per_page?: number
}) => api.get<AdminReportResponse>('/reports', { params })

export const getAdminTicketVerification = (reference: string) =>
    api.get<ApiEnvelope<AdminTicketVerification>>(
        `/reports/tickets/${encodeURIComponent(reference)}`,
    )

export const getRevenueComparison = (
    params: {
        current_from: string
        current_to: string
        previous_from?: string
        previous_to?: string
    },
    signal?: AbortSignal,
) =>
    api.get<ApiEnvelope<RevenueComparisonResponse>>(
        '/reports/revenue-comparison',
        { params, signal },
    )

export const exportAdminReport = (params: {
    report: AdminReportKind
    range?: DashboardRange
    from?: string
    to?: string
    date_field?: 'check_in'
    search?: string
    status?: string
}) =>
    api.get<Blob>('/reports/export', {
        params,
        responseType: 'blob',
    })

export const markContactMessageRead = (id: number) =>
    api.patch(`/reports/contacts/${id}/read`)

export const getUnreadContactCount = () =>
    api.get<ApiEnvelope<{ count: number }>>('/reports/contacts/unread-count')

export const approveCancellationRequest = (
    id: number,
    payload: {
        decision_notes?: string
        refund_amount?: number
        refund_method?: string
        refund_notes?: string
    },
) => api.patch(`/cancellation-requests/${id}/approve`, payload)

export const rejectCancellationRequest = (id: number, payload: { decision_notes?: string }) =>
    api.patch(`/cancellation-requests/${id}/reject`, payload)

export const markCancellationRefunded = (
    id: number,
    payload: { refund_amount: number; refund_method?: string; refund_notes?: string },
) => api.patch(`/cancellation-requests/${id}/refund`, payload)

export const downloadCancellationProof = (id: number) =>
    api.get<Blob>(`/cancellation-requests/${id}/proof`, { responseType: 'blob' })

export const setReviewStatus = (id: number, status: 'published' | 'pending' | 'hidden') =>
    api.patch(`/reviews/${id}/status`, { status })

export const getReportSchedules = () =>
    api.get<{ success: boolean; data: AdminReportSchedule[] }>('/reports/schedules')

export const createReportSchedule = (payload: {
    report: Exclude<AdminReportKind, 'activity'>
    email: string
    frequency: 'weekly' | 'monthly'
}) =>
    api.post<{ success: boolean; data: AdminReportSchedule }>(
        '/reports/schedules',
        payload,
    )

export const deleteReportSchedule = (id: number) =>
    api.delete(`/reports/schedules/${id}`)
