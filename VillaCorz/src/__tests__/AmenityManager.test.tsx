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

const karaoke: Amenity = { id: 7, name: 'Karaoke' }

beforeEach(() => {
    vi.clearAllMocks()
})

it('adds an arbitrary amenity by name', async () => {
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
    fireEvent.click(screen.getByRole('button', { name: /add amenity/i }))

    await waitFor(() => {
        expect(createAmenity).toHaveBeenCalledWith({ name: 'Karaoke' })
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
    fireEvent.click(screen.getByRole('button', { name: /delete amenity/i }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('used by 2 offer(s)')
    expect(onUpdated).not.toHaveBeenCalled()
})

it('shows a loading skeleton instead of an empty message while amenities load', () => {
    render(
        <AmenityManager
            amenities={[]}
            loading
            onClose={vi.fn()}
            onUpdated={vi.fn()}
        />,
    )

    expect(screen.getByRole('status')).toHaveTextContent(/loading amenities/i)
    expect(screen.queryByText(/no amenities yet/i)).toBeNull()
})

it('keeps the amenity dialog responsive', () => {
    render(
        <AmenityManager
            amenities={[karaoke]}
            onClose={vi.fn()}
            onUpdated={vi.fn()}
        />,
    )

    const dialog = screen.getByRole('dialog', { name: /amenity catalog/i })
    expect(dialog).toHaveClass(
        'max-h-[min(92dvh,48rem)]',
        'min-w-0',
        'overflow-hidden',
        'rounded-2xl',
    )
    expect(dialog.querySelector('.overflow-y-auto')).toBeInTheDocument()
    expect(screen.getByLabelText(/amenity name/i)).toHaveClass(
        'text-base',
        'lg:text-sm',
    )
    expect(screen.getByRole('button', { name: /close amenity catalog/i })).toHaveClass(
        'size-11',
    )
    expect(screen.getByRole('button', { name: /add amenity/i })).toHaveClass(
        'min-h-11',
        'text-sm',
    )
})
