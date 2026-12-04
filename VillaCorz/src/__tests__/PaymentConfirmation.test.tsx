import { render, screen } from '@testing-library/react'
import PaymentSuccessView from '../assets/components/pages/PaymentSuccessView'
import PaymentMethodPicker from '../assets/components/services/PaymentMethodPicker'
import StateModal from '../assets/components/ui/ModalComponents/StateModal'
import { getTicketVerificationUrl } from '../services/ticketService'

const paymentProps = {
    status: 'pending' as const,
    guestName: 'Juan Dela Cruz',
    email: 'juan@example.com',
    phoneNumber: '+63 900 000 0000',
    bookingId: 'VC-TEST-123',
    qrValue: 'http://192.168.18.25:8000/pay/test-token',
    checkIn: '2026-11-23T06:00:00.000Z',
    checkOut: '2026-11-25T04:00:00.000Z',
    paidDays: 2,
    nights: 2,
    rooms: [{
        name: 'Room 1',
        adults: 2,
        kids: 0,
        additionalHeads: 1,
        additionalHeadTotal: 100,
        lineTotal: 2100,
    }],
    addOns: [{
        name: 'Kayak',
        unitPrice: 250,
        quantity: 2,
        lineTotal: 500,
    }],
    total: 2600,
    onConfirm: () => {},
    onRefresh: () => {},
}

describe('payment confirmation UI', () => {
    it('renders the QR and confirmation link without a slide control', () => {
        render(<PaymentSuccessView {...paymentProps} />)

        expect(screen.getByText('Scan to confirm')).toBeInTheDocument()
        expect(screen.getByText('Open confirmation link')).toBeInTheDocument()
        expect(screen.getByText('2 paid days · 1 room · 2 guests')).toBeInTheDocument()
        expect(
            screen.queryByRole('region', { name: /your reservation ticket/i }),
        ).not.toBeInTheDocument()
        expect(screen.queryByRole('slider')).not.toBeInTheDocument()
        expect(screen.queryByText('Slide to confirm')).not.toBeInTheDocument()
    })

    it('shows a scannable reservation pass only after payment succeeds', () => {
        render(<PaymentSuccessView {...paymentProps} status="success" />)

        expect(
            screen.getByRole('region', { name: 'Your stay at Villa Corz' }),
        ).toBeInTheDocument()
        expect(
            screen.getByRole('img', { name: 'Ticket verification QR code' }),
        ).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Save pass as PNG' })).toBeEnabled()
        expect(screen.queryByRole('heading', { name: 'Stay overview' })).not.toBeInTheDocument()
        expect(screen.queryByText('Scan to confirm')).not.toBeInTheDocument()
    })

    it('encodes the booking reference in the admin payments report ticket URL', () => {
        expect(
            getTicketVerificationUrl('VC-TEST-123', 'https://villacorz.site'),
        ).toBe(
            'https://villacorz.site/reports?report=payments&ticket=VC-TEST-123',
        )
    })

    it('shows itemized room, additional guest, and activity charges with the return action at the top', () => {
        render(<PaymentSuccessView {...paymentProps} />)

        expect(screen.getByRole('heading', { name: 'Price breakdown' })).toBeInTheDocument()
        expect(screen.getByText(/2 guests total · 1 additional guest charged/)).toBeInTheDocument()
        expect(screen.getByText(/Additional guest fee · 1 guest/)).toBeInTheDocument()
        expect(screen.getByText(/2 participants ×/)).toBeInTheDocument()
        expect(screen.getByText('Kayak')).toBeInTheDocument()
        expect(screen.queryByRole('navigation', { name: 'Booking progress' })).not.toBeInTheDocument()

        const backButton = screen.getByRole('button', { name: 'Back to booking' })
        const statusHeading = screen.getByRole('heading', { name: 'Waiting for QR scan' })
        expect(
            Boolean(backButton.compareDocumentPosition(statusHeading) & Node.DOCUMENT_POSITION_FOLLOWING),
        ).toBe(true)
    })

    it('falls back to nights when paid days are not provided', () => {
        const legacyProps = { ...paymentProps }
        delete (legacyProps as { paidDays?: number }).paidDays
        render(<PaymentSuccessView {...legacyProps} />)

        expect(screen.getByText('2 nights · 1 room · 2 guests')).toBeInTheDocument()
    })

    it.each([
        ['refund_pending', 'Refund in progress'],
        ['refunded', 'Reservation refunded'],
    ] as const)('does not issue a ticket while payment is %s', (status, heading) => {
        render(<PaymentSuccessView {...paymentProps} status={status} />)

        expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument()
        expect(
            screen.queryByRole('region', { name: 'Your stay at Villa Corz' }),
        ).not.toBeInTheDocument()
    })

    it('exposes the confirmation link as an external link', () => {
        render(<PaymentSuccessView {...paymentProps} />)
        const link = screen.getByRole('link', {
            name: /Open confirmation link/,
        })

        const expectedUrl = new URL(paymentProps.qrValue, window.location.origin)
        expectedUrl.searchParams.set(
            'return_url',
            `${window.location.origin}/payment/${paymentProps.bookingId}`,
        )

        expect(link).toHaveAttribute('href', expectedUrl.toString())
        expect(link).toHaveAttribute('target', '_blank')
        expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    })


    it('renders the mascot state modal as an accessible dialog', () => {
        render(
            <StateModal
                state="success"
                title="Reservation confirmed"
                description="Payment received."
                primaryLabel="Return to services"
                onPrimary={() => {}}
                secondaryLabel="View receipt"
                onSecondary={() => {}}
            />,
        )

        expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true')
        expect(screen.getByText('Reservation confirmed')).toBeInTheDocument()
        expect(screen.getByText('Payment received.')).toBeInTheDocument()
    })

    it.each([
        ['cancelled', 'Cancelled'],
        ['empty', 'Empty'],
        ['error', 'Error'],
        ['interrupted', 'Interrupted'],
        ['success', 'Success'],
        ['somethingWentWrong', 'Something Went Wrong'],
    ] as const)('renders the %s mascot state', (state, label) => {
        render(
            <StateModal
                state={state}
                title="State message"
                description="Details for this state."
                primaryLabel="Continue"
                onPrimary={() => {}}
            />,
        )

        expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true')
        expect(screen.getByText(label)).toBeInTheDocument()
    })

    it('only offers GCash, Maya, and PayPal', () => {
        render(
            <PaymentMethodPicker
                value="GCash"
                onChange={() => {}}
                paymentDetail="No mobile number linked"
            />,
        )

        expect(screen.getAllByRole('radio')).toHaveLength(3)
        expect(screen.getByRole('radio', { name: 'GCash' })).toBeInTheDocument()
        expect(screen.getByRole('radio', { name: 'Maya' })).toBeInTheDocument()
        expect(screen.getByRole('radio', { name: 'PayPal' })).toBeInTheDocument()
        expect(screen.queryByText('BDO')).not.toBeInTheDocument()
    })
})
