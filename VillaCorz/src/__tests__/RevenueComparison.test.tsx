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

    fireEvent.click(screen.getByRole('button', { name: 'Generate description' }))

    expect(
        await screen.findByText('Paid revenue increased between the selected periods.'),
    ).toBeInTheDocument()
    expect(sendAssistantMessage).toHaveBeenCalledWith(
        expect.objectContaining({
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
