import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Reports from '../assets/components/pages/Reports'
import { getActivityLogSummary } from '../services/activityLogService'
import {
    getAdminReport,
    getReportSchedules,
    getRevenueComparison,
} from '../services/dashboardService'

vi.mock('../services/activityLogService', () => ({
    exportActivityLogs: vi.fn(),
    getActivityLogSummary: vi.fn(),
    getActivityLogs: vi.fn(),
}))

vi.mock('../services/dashboardService', () => ({
    approveCancellationRequest: vi.fn(),
    createReportSchedule: vi.fn(),
    deleteReportSchedule: vi.fn(),
    downloadCancellationProof: vi.fn(),
    exportAdminReport: vi.fn(),
    getAdminReport: vi.fn(),
    getReportSchedules: vi.fn(),
    getRevenueComparison: vi.fn(),
    markCancellationRefunded: vi.fn(),
    markContactMessageRead: vi.fn(),
    rejectCancellationRequest: vi.fn(),
    setReviewStatus: vi.fn(),
}))

const renderReports = (entry: string) =>
    render(
        <MemoryRouter initialEntries={[entry]}>
            <Reports />
        </MemoryRouter>,
    )

beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getActivityLogSummary).mockResolvedValue({
        data: {
            data: { total: 0, changes: 0, access: 0, today: 0 },
        },
    } as never)
    vi.mocked(getReportSchedules).mockResolvedValue({
        data: { data: [] },
    } as never)
    vi.mocked(getRevenueComparison).mockResolvedValue({
        data: {
            success: true,
            data: {
                current: {
                    from: '2026-10-01',
                    to: '2026-10-01',
                    revenue: 0,
                    paid_count: 0,
                    series: [],
                },
                previous: {
                    from: '2026-09-01',
                    to: '2026-09-01',
                    revenue: 0,
                    paid_count: 0,
                    series: [],
                },
            },
        },
    } as never)
    vi.mocked(getAdminReport).mockResolvedValue({
        data: {
            success: true,
            data: [],
            meta: {
                current_page: 1,
                last_page: 1,
                total: 0,
                from: null,
                to: null,
            },
            summary: { total: 0, amount: 0 },
        },
    } as never)
})

it('parses the calendar range from the URL and exposes range buttons', async () => {
    renderReports('/reports?report=revenue&range=month')

    expect(
        await screen.findByRole('group', { name: 'Report type' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Month' })).toHaveAttribute(
        'aria-pressed',
        'true',
    )
    await waitFor(() =>
        expect(getAdminReport).toHaveBeenLastCalledWith(
            expect.objectContaining({ report: 'revenue', range: 'month' }),
        ),
    )
})

it('clears explicit dates when a calendar range button is selected', async () => {
    renderReports('/reports?report=revenue&from=2026-10-01&to=2026-10-31')

    await waitFor(() =>
        expect(getAdminReport).toHaveBeenLastCalledWith(
            expect.objectContaining({ from: '2026-10-01', to: '2026-10-31' }),
        ),
    )
    vi.mocked(getAdminReport).mockClear()

    fireEvent.click(screen.getByRole('button', { name: 'Week' }))

    await waitFor(() =>
        expect(getAdminReport).toHaveBeenLastCalledWith(
            expect.objectContaining({
                report: 'revenue',
                range: 'week',
                from: undefined,
                to: undefined,
            }),
        ),
    )
})

it('renders report rows as mobile cards with inline details', async () => {
    vi.mocked(getAdminReport).mockResolvedValue({
        data: {
            success: true,
            data: [
                {
                    id: 12,
                    reference: 'MSG-12',
                    date: '2026-11-29T10:00:00+08:00',
                    label: 'Jane Doe',
                    detail: 'Need late check-out',
                    status: 'unread',
                    amount: null,
                },
            ],
            meta: {
                current_page: 1,
                last_page: 1,
                total: 1,
                from: null,
                to: null,
            },
            summary: { total: 1, amount: 0 },
        },
    } as never)

    renderReports('/reports?report=contacts')

    const list = await screen.findByRole('list', {
        name: 'contacts report ledger',
    })
    const referenceButton = within(list).getByRole('button', { name: 'MSG-12' })

    expect(referenceButton).toHaveAttribute('aria-expanded', 'false')
    expect(within(list).getByRole('button', { name: 'Mark read' })).toBeInTheDocument()

    fireEvent.click(referenceButton)

    expect(referenceButton).toHaveAttribute('aria-expanded', 'true')
    expect(within(list).getByText('Need late check-out')).toBeInTheDocument()
})
