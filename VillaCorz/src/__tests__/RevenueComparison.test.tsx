import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { sendAssistantMessage } from '../services/assistantService'
import { getRevenueComparison } from '../services/dashboardService'
import RevenueComparison from '../assets/components/admin/RevenueComparison'

vi.mock('../services/assistantService', () => ({
    sendAssistantMessage: vi.fn(),
}))

vi.mock('../services/dashboardService', () => ({
    getRevenueComparison: vi.fn(),
}))

const renderComparison = () =>
    render(
        <MemoryRouter>
            <RevenueComparison />
        </MemoryRouter>,
    )

const moveDate = (value: string, days: number) => {
    const date = new Date(`${value}T00:00:00Z`)
    date.setUTCDate(date.getUTCDate() + days)
    return date.toISOString().slice(0, 10)
}

beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getRevenueComparison).mockResolvedValue({
        data: {
            success: true,
            data: {
                current: {
                    from: '2026-10-01',
                    to: '2026-10-07',
                    revenue: 8000,
                    paid_count: 3,
                    series: Array.from({ length: 7 }, (_, index) => ({
                        date: moveDate('2026-10-01', index),
                        revenue: 1000 + index * 100,
                        paid_count: 1,
                    })),
                },
                previous: {
                    from: '2026-09-24',
                    to: '2026-09-30',
                    revenue: 6000,
                    paid_count: 2,
                    series: Array.from({ length: 7 }, (_, index) => ({
                        date: moveDate('2026-09-24', index),
                        revenue: 800 + index * 100,
                        paid_count: 1,
                    })),
                },
            },
        },
    } as never)
})

it('loads and compares custom windows with matching lengths', async () => {
    renderComparison()
    await screen.findByRole('group', {
        name: 'Daily paid revenue comparison between Period A and Period B',
    })

    const currentTo = screen.getByLabelText('Period A to') as HTMLInputElement
    const currentFrom = moveDate(currentTo.value, -6)
    const previousTo = moveDate(currentFrom, -1)
    const previousFrom = moveDate(previousTo, -6)

    fireEvent.change(screen.getByLabelText('Period A from'), {
        target: { value: currentFrom },
    })
    fireEvent.change(screen.getByLabelText('Period A to'), {
        target: { value: moveDate(currentFrom, 6) },
    })
    fireEvent.change(screen.getByLabelText('Period B from'), {
        target: { value: previousFrom },
    })
    fireEvent.change(screen.getByLabelText('Period B to'), {
        target: { value: previousTo },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Compare' }))

    await waitFor(() =>
        expect(getRevenueComparison).toHaveBeenLastCalledWith(
            {
                current_from: currentFrom,
                current_to: moveDate(currentFrom, 6),
                previous_from: previousFrom,
                previous_to: previousTo,
            },
            expect.any(AbortSignal),
        ),
    )
    expect(await screen.findByText('+33.3%')).toBeInTheDocument()
    expect(screen.getAllByText('Good overall, mixed drivers')).toHaveLength(2)
    expect(screen.getByText(/The increase came from more paid transactions/)).toBeInTheDocument()
    expect(screen.getByText(/average paid transaction value fell/)).toBeInTheDocument()
    expect(screen.getByText(/Keep the offer that brought in more paid transactions/)).toBeInTheDocument()
})

it('asks the assistant for a grounded description of both selected windows', async () => {
    vi.mocked(sendAssistantMessage).mockResolvedValue({
        data: {
            success: true,
            data: {
                answer: 'Paid revenue increased between the selected periods.',
            },
        },
    } as never)

    renderComparison()
    await screen.findByRole('group', {
        name: 'Daily paid revenue comparison between Period A and Period B',
    })
    const initialRequest = vi.mocked(getRevenueComparison).mock.calls[0][0]

    fireEvent.click(screen.getByRole('button', { name: 'Generate admin summary' }))

    expect(
        await screen.findByText('Paid revenue increased between the selected periods.'),
    ).toBeInTheDocument()
    expect(sendAssistantMessage).toHaveBeenCalledWith(
        expect.objectContaining({
            message: expect.stringContaining('good, bad, mixed, or unclear'),
            context: {
                page: 'reports',
                report: 'revenue',
                from: initialRequest.current_from,
                to: initialRequest.current_to,
                comparison: {
                    from: initialRequest.previous_from,
                    to: initialRequest.previous_to,
                },
            },
            history: [],
        }),
    )
})

it('can view a single period without comparing it to Period B', async () => {
    renderComparison()
    await screen.findByRole('group', {
        name: 'Daily paid revenue comparison between Period A and Period B',
    })
    const initialRequest = vi.mocked(getRevenueComparison).mock.calls[0][0]

    fireEvent.click(screen.getByRole('button', { name: 'View only' }))

    await waitFor(() =>
        expect(getRevenueComparison).toHaveBeenLastCalledWith(
            {
                current_from: initialRequest.current_from,
                current_to: initialRequest.current_to,
            },
            expect.any(AbortSignal),
        ),
    )

    expect(
        await screen.findByRole('group', { name: 'Daily paid revenue for Period A' }),
    ).toBeInTheDocument()
    expect(screen.queryByLabelText('Period B from')).not.toBeInTheDocument()
    expect(screen.queryByText('Result')).not.toBeInTheDocument()
    expect(screen.getByText('Period summary')).toBeInTheDocument()
    expect(
        screen.getByText(/No comparison period is selected/),
    ).toBeInTheDocument()
})

it('labels a revenue decline as a warning for the admin', async () => {
    vi.mocked(getRevenueComparison).mockResolvedValue({
        data: {
            success: true,
            data: {
                current: {
                    from: '2026-10-01',
                    to: '2026-10-07',
                    revenue: 2000,
                    paid_count: 1,
                    series: Array.from({ length: 7 }, (_, index) => ({
                        date: moveDate('2026-10-01', index),
                        revenue: index === 0 ? 2000 : 0,
                        paid_count: index === 0 ? 1 : 0,
                    })),
                },
                previous: {
                    from: '2026-09-24',
                    to: '2026-09-30',
                    revenue: 8000,
                    paid_count: 4,
                    series: Array.from({ length: 7 }, (_, index) => ({
                        date: moveDate('2026-09-24', index),
                        revenue: 2000,
                        paid_count: 1,
                    })),
                },
            },
        },
    } as never)

    renderComparison()
    await screen.findByRole('group', {
        name: 'Daily paid revenue comparison between Period A and Period B',
    })

    expect(screen.getAllByText('Needs attention')).toHaveLength(2)
    expect(screen.getByText(/warning sign for paid cash inflow/)).toBeInTheDocument()
    expect(screen.getByText(/The decrease came from fewer paid transactions/)).toBeInTheDocument()
    expect(screen.getByText('Result').parentElement).not.toBeNull()
    expect(screen.getByText('-75.0%')).toBeInTheDocument()
})

it('prevents comparing date windows with different lengths', async () => {
    renderComparison()
    await screen.findByRole('group', {
        name: 'Daily paid revenue comparison between Period A and Period B',
    })

    fireEvent.change(screen.getByLabelText('Period B from'), {
        target: { value: '2026-01-01' },
    })

    expect(screen.getByRole('button', { name: 'Compare' })).toBeDisabled()
    expect(
        screen.getByText(/Both periods need the same number of days/),
    ).toBeInTheDocument()
})
