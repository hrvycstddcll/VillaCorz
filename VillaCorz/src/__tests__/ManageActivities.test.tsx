import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import ManageActivities from '../assets/components/pages/ManageActivities'
import {
    getAdminActivities,
    updateActivityStatus,
} from '../services/activityService'
import type { Activity } from '../services/types'

vi.mock('../services/activityService', () => ({
    createActivity: vi.fn(),
    deleteActivity: vi.fn(),
    getAdminActivities: vi.fn(),
    updateActivity: vi.fn(),
    updateActivityStatus: vi.fn(),
}))

const activity: Activity = {
    id: 1,
    name: 'Kayak rental',
    description: 'One-hour rental.',
    price: '500',
    image_url: null,
    is_active: true,
}

beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getAdminActivities).mockResolvedValue({
        data: { data: [activity] },
    } as never)
})

it('opens the editor when an activity card is clicked', async () => {
    render(
        <MemoryRouter>
            <ManageActivities />
        </MemoryRouter>,
    )

    const card = await screen.findByRole('article')
    expect(within(card).getByText('per head')).toBeInTheDocument()
    fireEvent.click(within(card).getByRole('button', { name: 'Edit Kayak rental' }))

    expect(await screen.findByRole('dialog', { name: 'Edit activity' })).toBeInTheDocument()
    expect(screen.getByLabelText('Description')).toHaveAttribute('rows', '6')
    expect(screen.getByLabelText(/Price per head/)).toBeInTheDocument()
})

it('places a plain back action in the search and actions box', async () => {
    render(
        <MemoryRouter>
            <ManageActivities />
        </MemoryRouter>,
    )

    const back = await screen.findByRole('button', { name: 'Back' })
    const search = await screen.findByLabelText('Search activities')
    expect(back).toHaveClass('bg-white')
    expect(back.querySelector('svg')).toBeNull()
    expect(back.closest('.rounded-2xl')?.contains(search)).toBe(true)
})

it('keeps status and delete actions in the three-dot menu', async () => {
    vi.mocked(updateActivityStatus).mockResolvedValue({
        data: { data: { ...activity, is_active: false } },
    } as never)

    render(
        <MemoryRouter>
            <ManageActivities />
        </MemoryRouter>,
    )

    const card = await screen.findByRole('article')
    fireEvent.click(within(card).getByText('Kayak rental actions', { selector: 'span' }))

    expect(within(card).queryByRole('button', { name: 'Edit activity' })).not.toBeInTheDocument()
    expect(within(card).getByRole('button', { name: 'Delete activity' })).toBeInTheDocument()
    fireEvent.click(within(card).getByRole('button', { name: 'Disable activity' }))

    const dialog = await screen.findByRole('dialog', { name: /disable/i })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Disable activity' }))

    await waitFor(() =>
        expect(updateActivityStatus).toHaveBeenCalledWith(1, false),
    )
})
