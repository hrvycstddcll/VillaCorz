import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import AmenityManager from '../assets/components/offers/AmenityManager'
import {
    createAmenity,
    deleteAmenity,
} from '../services/amenityService'
import type { Amenity } from '../services/types'

vi.mock('../services/amenityService', () => ({
    createAmenity: vi.fn(),
    deleteAmenity: vi.fn(),
    updateAmenity: vi.fn(),
}))

const karaoke: Amenity = { id: 7, name: 'Karaoke', icon: 'mic' }

beforeEach(() => {
    vi.clearAllMocks()
})

it('adds an arbitrary amenity with the selected lucide icon', async () => {
    vi.mocked(createAmenity).mockResolvedValue({
        data: { data: karaoke },
    } as never)
    const onUpdated = vi.fn()

    render(
        <AmenityManager
            amenities={[]}
            onClose={vi.fn()}
            onUpdated={onUpdated}
        />,
    )

    fireEvent.change(screen.getByLabelText(/amenity name/i), {
        target: { value: 'Karaoke' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Microphone' }))
    fireEvent.click(screen.getByRole('button', { name: /add amenity/i }))

    await waitFor(() => {
        expect(createAmenity).toHaveBeenCalledWith({
            name: 'Karaoke',
            icon: 'mic',
        })
    })
    expect(onUpdated).toHaveBeenCalledWith([karaoke])
})

it('shows the server reason when an in-use amenity cannot be deleted', async () => {
    const error = Object.assign(new Error('conflict'), {
        isAxiosError: true,
        response: {
            status: 409,
            data: {
                message: 'Amenity is used by 2 offer(s). Remove it from those offers first.',
            },
        },
    })
    vi.mocked(deleteAmenity).mockRejectedValue(error)
    const onUpdated = vi.fn()

    render(
        <AmenityManager
            amenities={[karaoke]}
            onClose={vi.fn()}
            onUpdated={onUpdated}
        />,
    )

    fireEvent.click(screen.getByRole('button', { name: /delete karaoke/i }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('used by 2 offer(s)')
    expect(onUpdated).not.toHaveBeenCalled()
})
