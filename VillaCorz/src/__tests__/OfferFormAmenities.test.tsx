import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import OfferFormModal from '../assets/components/offers/OfferFormModal'
import { updateService } from '../services/serviceService'
import type { Amenity, Service } from '../services/types'

vi.mock('../services/serviceService', () => ({
    createService: vi.fn(),
    updateService: vi.fn(),
}))

const karaoke: Amenity = { id: 7, name: 'Karaoke', icon: 'mic' }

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
