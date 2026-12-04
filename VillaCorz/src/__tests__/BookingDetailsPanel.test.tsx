import { render, screen } from '@testing-library/react'
import BookingDetailsPanel from '../assets/components/services/BookingDetailsPanel'
import type { Stay } from '../assets/components/services/shared'

const stay: Stay = {
    id: '1',
    title: 'Ocean Room',
    category: 'public',
    image: '',
    gallery: [],
    price: 1000,
    weekendPrice: 1500,
    pax: 2,
    additionalHeadWeekdayPrice: 100,
    additionalHeadWeekendPrice: 200,
    description: '',
    amenities: [],
    capacity: '2 pax',
}

describe('booking details price breakdown', () => {
    it('shows room rates, guest surcharges, participant-priced activities, and the total', () => {
        render(
            <BookingDetailsPanel
                assignedRooms={[
                    {
                        room: { stayId: '1', adults: 3, kids: 0 },
                        stay,
                        index: 0,
                    },
                ]}
                checkIn="2026-11-16T10:00:00+08:00"
                checkOut="2026-11-17T08:00:00+08:00"
                paidDays={1}
                addOns={[
                    {
                        activity_id: 7,
                        name: 'Kayak ride',
                        price: 300,
                        image_url: null,
                        quantity: 2,
                    },
                ]}
                onRemove={() => {}}
            />,
        )

        expect(screen.getByText(/3 guests total · 1 additional guest charged/)).toBeInTheDocument()
        expect(screen.getByText('Room rate')).toBeInTheDocument()
        expect(screen.getByText(/1 paid day/)).toBeInTheDocument()
        expect(screen.getByText(/Additional guest fee · 1 guest/)).toBeInTheDocument()
        expect(screen.getByText(/2 participants ×/)).toBeInTheDocument()
        expect(screen.getByText('Kayak ride')).toBeInTheDocument()
        expect(screen.getByText('₱1,700')).toBeInTheDocument()
    })
})
