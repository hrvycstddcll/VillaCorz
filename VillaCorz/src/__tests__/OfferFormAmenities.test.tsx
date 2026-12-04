import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import OfferFormModal from '../assets/components/offers/OfferFormModal'
import { createService, updateService } from '../services/serviceService'
import type { Amenity, Service } from '../services/types'

vi.mock('../services/serviceService', () => ({
    createService: vi.fn(),
    updateService: vi.fn(),
}))

const karaoke: Amenity = { id: 7, name: 'Karaoke' }

const service = {
    id: 12,
    created_by: 1,
    kind: 'room',
    name: 'Room 1',
    description: 'A room with custom features.',
    price: '4000',
    weekend_price: '4000',
    additional_head_weekday_price: '50',
    additional_head_weekend_price: '100',
    weekday_discount_type: 'fixed',
    weekday_discount_value: '500',
    weekend_discount_type: null,
    weekend_discount_value: null,
    pax: 4,
    features: [],
    amenities: ['Karaoke', '2 Fans'],
    amenity_items: [karaoke],
    status: 'active',
    images: [],
    rating_average: null,
    reviews_count: 0,
    created_at: '2026-01-01 00:00:00',
    updated_at: '2026-01-01 00:00:00',
} as unknown as Service

const renderForm = () =>
    render(
        <OfferFormModal
            service={service}
            amenities={[karaoke]}
            onManageAmenities={vi.fn()}
            onClose={vi.fn()}
            onSaved={vi.fn()}
            onDelete={vi.fn()}
        />,
    )

const renderCreateForm = () =>
    render(
        <OfferFormModal
            service={null}
            amenities={[karaoke]}
            onManageAmenities={vi.fn()}
            onClose={vi.fn()}
            onSaved={vi.fn()}
            onDelete={vi.fn()}
        />,
    )

const submitForm = async () => {
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

    await waitFor(() => {
        expect(updateService).toHaveBeenCalledTimes(1)
    })

    return vi.mocked(updateService).mock.calls[0][1]
}

beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(updateService).mockResolvedValue({
        data: { data: service },
    } as never)
    vi.mocked(createService).mockResolvedValue({
        data: { data: service },
    } as never)
})

it('submits catalog amenity ids while preserving legacy labels', async () => {
    renderForm()
    const payload = await submitForm()

    expect(payload.getAll('amenities[]')).toEqual(['Karaoke', '2 Fans'])
    expect(payload.getAll('amenity_ids[]')).toEqual(['7'])
})

it('keeps legacy labels when a catalog amenity is unchecked', async () => {
    renderForm()

    fireEvent.click(screen.getByRole('checkbox', { name: /karaoke/i }))
    const payload = await submitForm()

    expect(payload.getAll('amenities[]')).toEqual(['2 Fans'])
    expect(payload.getAll('amenity_ids[]')).toEqual([])
})

it('includes selected images in the offer update request', async () => {
    const { container } = renderForm()
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')

    if (!input) {
        throw new Error('Offer image input was not rendered.')
    }

    const image = new File(['image'], 'room.png', { type: 'image/png' })
    fireEvent.change(input, { target: { files: [image] } })

    const payload = await submitForm()

    expect(payload.getAll('images[]')).toEqual([image])
})

it('includes selected images in the new offer request', async () => {
    const { container } = renderCreateForm()
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')

    if (!input) {
        throw new Error('Offer image input was not rendered.')
    }

    const image = new File(['image'], 'room.png', { type: 'image/png' })
    fireEvent.change(input, { target: { files: [image] } })
    fireEvent.change(screen.getByLabelText(/offer name/i), {
        target: { value: 'New Room' },
    })
    fireEvent.change(screen.getByLabelText(/^price/i), {
        target: { value: '4000' },
    })
    fireEvent.click(screen.getByRole('button', { name: /create offer/i }))

    await waitFor(() => {
        expect(createService).toHaveBeenCalledTimes(1)
    })

    const payload = vi.mocked(createService).mock.calls[0][0]
    expect(payload.getAll('images[]')).toEqual([image])
    expect(payload.get('image_order[]')).toBe('new:0')
    expect(payload.get('primary_image')).toBe('new:0')
})

it('shows actionable feedback when an image update exceeds the request limit', async () => {
    vi.mocked(updateService).mockRejectedValue({
        isAxiosError: true,
        response: { status: 413, data: {} },
    })
    renderForm()

    fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

    expect(
        await screen.findByText(
            /selected images are too large for one upload/i,
        ),
    ).toBeInTheDocument()
})

it('keeps the offer form dialog responsive', () => {
    renderForm()

    const dialog = screen.getByRole('dialog', { name: /edit offer/i })
    expect(dialog).toHaveClass(
        'max-h-[min(92dvh,48rem)]',
        'min-w-0',
        'flex-col',
        'overflow-hidden',
    )
    expect(dialog.querySelector('.overflow-y-auto.overscroll-contain')).not.toBeNull()
    expect(screen.getByLabelText(/offer name/i)).toHaveClass('text-base', 'lg:text-sm')
    expect(screen.getByRole('button', { name: /close offer form/i })).toHaveClass(
        'size-11',
    )
    expect(screen.getByRole('button', { name: /save changes/i })).toHaveClass(
        'text-sm',
    )
})
