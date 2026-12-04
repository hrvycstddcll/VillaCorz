import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import MyBookings from '../assets/components/pages/MyBookings'
import { cancelBooking, getBookings } from '../services/bookingService'

vi.mock('../services/bookingService', () => ({
    getBookings: vi.fn(),
    cancelBooking: vi.fn(),
}))

const addDays = (days: number) => {
    const date = new Date()
    date.setHours(0, 0, 0, 0)
    date.setDate(date.getDate() + days)
    return date.toISOString().slice(0, 10)
}

const makeBooking = (
    reference: string,
    lifecycle: 'booked' | 'cancelled' | 'completed' | 'pending' | 'expired',
    checkIn: string,
) => ({
    reference,
    status: lifecycle === 'cancelled' ? 'cancelled' : 'confirmed',
    lifecycle,
    completed_at: null,
    check_in: checkIn,
    check_out: addDays(2),
    paid_days: 2,
    nights: 2,
    adults: 2,
    kids: 0,
    subtotal: '5000.00',
    total: '5000.00',
    currency: 'PHP',
    payment_method: 'GCash',
    confirmed_at: null,
    confirmation_email_sent_at: null,
    contact: { name: 'Guest', email: 'guest@example.com', phone: null },
    rooms: [
        {
            service_id: 3,
            name: 'Room 1',
            kind: 'room' as const,
            adults: 2,
            kids: 0,
            weekday_price: '2500.00',
            weekend_price: '2500.00',
            line_total: '5000.00',
            description: null,
            image_url: null,
        },
    ],
    payment: null,
    cancellation_request: null,
    created_at: new Date().toISOString(),
})

const renderBookings = (bookings: unknown[]) => {
    vi.mocked(getBookings).mockResolvedValue({
        data: { data: bookings },
    } as never)

    return render(
        <MemoryRouter>
            <MyBookings />
        </MemoryRouter>,
    )
}

describe('MyBookings', () => {
    beforeEach(() => {
        vi.mocked(getBookings).mockReset()
    })

    it('does not offer cancellation for a stay that is already cancelled', async () => {
        renderBookings([makeBooking('VC-CANCELLED-1', 'cancelled', addDays(20))])

        await screen.findByText('VC-CANCELLED-1')

        expect(
            screen.queryByRole('button', { name: /cancel booking/i }),
        ).not.toBeInTheDocument()
    })

    it('does not offer cancellation for a completed stay', async () => {
        renderBookings([makeBooking('VC-COMPLETED-1', 'completed', addDays(-10))])

        await screen.findByText('VC-COMPLETED-1')

        expect(
            screen.queryByRole('button', { name: /cancel booking/i }),
        ).not.toBeInTheDocument()
    })

    it('still offers cancellation for an upcoming confirmed stay', async () => {
        renderBookings([makeBooking('VC-BOOKED-1', 'booked', addDays(20))])

        await screen.findByText('VC-BOOKED-1')

        expect(screen.getByText(/2 paid days/)).toBeInTheDocument()
        expect(
            screen.getByRole('button', { name: /cancel booking/i }),
        ).toBeInTheDocument()
    })

    it('lets guests reopen tickets for paid bookings but not refunded bookings', async () => {
        const paidBooking = {
            ...makeBooking('VC-PAID-TICKET', 'booked', addDays(20)),
            payment: {
                reference: 'PAY-PAID-TICKET',
                provider: 'demo',
                method: 'GCash',
                amount: '5000.00',
                currency: 'PHP',
                status: 'paid' as const,
                qr_url: 'http://localhost/pay/paid-ticket',
                qr_expires_at: null,
                paid_at: new Date().toISOString(),
                is_expired: false,
            },
        }
        const refundedBooking = {
            ...makeBooking('VC-REFUNDED-TICKET', 'booked', addDays(20)),
            payment: {
                reference: 'PAY-REFUNDED-TICKET',
                provider: 'demo',
                method: 'GCash',
                amount: '5000.00',
                currency: 'PHP',
                status: 'refunded' as const,
                qr_url: 'http://localhost/pay/refunded-ticket',
                qr_expires_at: null,
                paid_at: new Date().toISOString(),
                is_expired: false,
            },
        }

        renderBookings([paidBooking, refundedBooking])

        await screen.findByText('VC-PAID-TICKET')
        expect(screen.getAllByRole('button', { name: 'View ticket' })).toHaveLength(1)

        fireEvent.click(screen.getByRole('button', { name: 'View ticket' }))

        expect(
            screen.getByRole('region', { name: 'Your reservation ticket' }),
        ).toBeInTheDocument()
        expect(
            screen.getByRole('button', { name: 'Save ticket as PNG' }),
        ).toBeEnabled()
    })

    it('asks for confirmation before cancelling a booking', async () => {
        vi.mocked(cancelBooking).mockResolvedValue({} as never)
        renderBookings([makeBooking('VC-BOOKED-3', 'booked', addDays(20))])

        await screen.findByText('VC-BOOKED-3')
        fireEvent.click(
            screen.getByRole('button', { name: /cancel booking/i }),
        )

        expect(cancelBooking).not.toHaveBeenCalled()

        const dialog = await screen.findByRole('dialog', {
            name: /cancel this booking/i,
        })
        fireEvent.click(
            within(dialog).getByRole('button', { name: 'Cancel booking' }),
        )

        await waitFor(() =>
            expect(cancelBooking).toHaveBeenCalledWith('VC-BOOKED-3'),
        )
    })

    it('falls back to nights when an older booking has no paid_days', async () => {
        const booking = makeBooking('VC-LEGACY-1', 'booked', addDays(20))
        delete (booking as { paid_days?: number }).paid_days
        renderBookings([booking])

        await screen.findByText('VC-LEGACY-1')

        expect(screen.getByText(/2 nights/)).toBeInTheDocument()
    })

    it('switches booking status with tabs', async () => {
        renderBookings([
            makeBooking('VC-BOOKED-2', 'booked', addDays(20)),
            makeBooking('VC-CANCELLED-2', 'cancelled', addDays(20)),
        ])

        await screen.findByText('VC-BOOKED-2')
        fireEvent.click(screen.getByRole('tab', { name: /Cancelled/i }))

        await waitFor(() => {
            expect(screen.getByText('VC-CANCELLED-2')).toBeInTheDocument()
            expect(screen.queryByText('VC-BOOKED-2')).not.toBeInTheDocument()
        })
    })
})
