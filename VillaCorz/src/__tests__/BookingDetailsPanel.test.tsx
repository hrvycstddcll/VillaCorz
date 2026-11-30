import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import BookingDetailsPanel from '../assets/components/services/BookingDetailsPanel'
import type { Stay } from '../assets/components/services/shared'
import { money } from '../lib/format'

const stay: Stay = {
    id: '1',
    title: 'Ocean Room',
    category: 'public',
    image: '',
    gallery: [],
    price: 3000,
    description: '',
    amenities: [],
    capacity: 'Good for 2',
}

const addOns = [
    {
        activity_id: 9,
        name: 'Sunset Cruise',
        price: 500,
        image_url: null,
        quantity: 2,
    },
]

describe('BookingDetailsPanel', () => {
    it('shows selected add-on activities in step 3 only', () => {
        const props = {
            assignedRooms: [
                {
                    room: { stayId: '1', adults: 2, kids: 0 },
                    stay,
                    index: 1,
                },
            ],
            checkIn: '2027-01-10T14:00:00+08:00',
            checkOut: '2027-01-12T12:00:00+08:00',
            paidDays: 2,
            roomTotal: 6000,
            total: 7000,
            onRemove: vi.fn(),
            addOns,
        }

        const { rerender } = render(
            <BookingDetailsPanel {...props} showAddOns />,
        )

        expect(screen.getByText('Add-ons & Activities')).toBeInTheDocument()
        expect(screen.getAllByText('Sunset Cruise')).toHaveLength(2)
        expect(screen.getAllByText(`${money(500)} × 2`)).toHaveLength(2)
        expect(screen.getByText('Activities total')).toBeInTheDocument()
        expect(screen.getByText('Rooms subtotal')).toBeInTheDocument()
        expect(screen.getByText('Add-ons subtotal')).toBeInTheDocument()
        expect(screen.getByText('Subtotal')).toBeInTheDocument()
        expect(screen.getByText('Total amount to pay')).toBeInTheDocument()
        expect(screen.getAllByText('2 days · 2 guests')).toHaveLength(2)
        expect(screen.getAllByText(money(1000))).toHaveLength(4)
        expect(screen.getAllByText(money(6000))).toHaveLength(3)
        expect(screen.getAllByText(money(7000))).toHaveLength(2)
        expect(screen.queryByText('Payment method')).toBeNull()
        expect(screen.queryByText('Privacy Policy')).toBeNull()

        rerender(<BookingDetailsPanel {...props} showAddOns={false} />)

        expect(screen.queryByText('Add-ons & Activities')).toBeNull()
        expect(screen.queryByText('Sunset Cruise')).toBeNull()

        const onPaymentMethodChange = vi.fn()
        const onPrivacyAcceptedChange = vi.fn()
        rerender(
            <BookingDetailsPanel
                {...props}
                showPaymentMethod
                paymentMethod="Maya"
                onPaymentMethodChange={onPaymentMethodChange}
                paymentDetail="0919 *** 127"
                showPrivacyPolicy
                privacyAccepted={false}
                onPrivacyAcceptedChange={onPrivacyAcceptedChange}
            />,
        )

        expect(screen.getByText('Payment method')).toBeInTheDocument()
        expect(screen.getAllByRole('radio')).toHaveLength(2)
        fireEvent.click(screen.getByRole('radio', { name: 'GCash' }))
        expect(onPaymentMethodChange).toHaveBeenCalledWith('GCash')

        const paymentHeading = screen.getByText('Payment method')
        const privacyLink = screen.getByRole('link', { name: 'Privacy Policy' })
        expect(
            paymentHeading.compareDocumentPosition(privacyLink) &
                Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy()

        const privacyCheckbox = screen.getByRole('checkbox')
        expect(privacyCheckbox).not.toBeChecked()
        fireEvent.click(privacyCheckbox)
        expect(onPrivacyAcceptedChange).toHaveBeenCalledWith(true)
        expect(privacyLink).toHaveAttribute('href', '/privacy')
    })

    it('lets step 4 edit selected add-ons and itemize the total', () => {
        const onAddOnQuantityChange = vi.fn()
        const onRemoveAddOn = vi.fn()

        render(
            <BookingDetailsPanel
                assignedRooms={[
                    {
                        room: { stayId: '1', adults: 2, kids: 0 },
                        stay,
                        index: 1,
                    },
                ]}
                checkIn="2027-01-10T14:00:00+08:00"
                checkOut="2027-01-12T12:00:00+08:00"
                paidDays={2}
                roomTotal={6000}
                total={7000}
                onRemove={vi.fn()}
                addOns={addOns}
                showAddOns
                editableAddOns
                onAddOnQuantityChange={onAddOnQuantityChange}
                onRemoveAddOn={onRemoveAddOn}
            />,
        )

        expect(screen.getByText('Editable')).toBeInTheDocument()
        expect(screen.getAllByText(`${money(500)} × 2`)).toHaveLength(2)
        expect(screen.getAllByText('2 days · 2 guests')).toHaveLength(2)
        expect(screen.getByText('Rooms subtotal')).toBeInTheDocument()
        expect(screen.getByText('Add-ons subtotal')).toBeInTheDocument()

        fireEvent.click(
            screen.getByRole('button', {
                name: 'Increase quantity of Sunset Cruise',
            }),
        )
        expect(onAddOnQuantityChange).toHaveBeenCalledWith(9, 3)

        fireEvent.click(
            screen.getByRole('button', {
                name: 'Decrease quantity of Sunset Cruise',
            }),
        )
        expect(onAddOnQuantityChange).toHaveBeenCalledWith(9, 1)

        fireEvent.click(
            screen.getByRole('button', {
                name: 'Remove Sunset Cruise from your booking',
            }),
        )
        expect(onRemoveAddOn).toHaveBeenCalledWith(9)
    })

    it('submits the linked guest form from the primary action', () => {
        const onSubmit = vi.fn()

        render(
            <>
                <form
                    id="guest-details-form"
                    onSubmit={(event) => {
                        event.preventDefault()
                        onSubmit()
                    }}
                >
                    <input aria-label="Guest name" required />
                </form>
                <BookingDetailsPanel
                    assignedRooms={[
                        {
                            room: { stayId: '1', adults: 2, kids: 0 },
                            stay,
                            index: 1,
                        },
                    ]}
                    checkIn="2027-01-10T14:00:00+08:00"
                    checkOut="2027-01-12T12:00:00+08:00"
                    paidDays={2}
                    roomTotal={6000}
                    total={6000}
                    onRemove={vi.fn()}
                    primaryAction={{
                        label: 'Confirm payment',
                        submitForm: 'guest-details-form',
                    }}
                />
            </>,
        )

        const confirmPayment = screen.getByRole('button', {
            name: 'Confirm payment',
        })
        expect(confirmPayment).toHaveAttribute('type', 'button')

        fireEvent.click(confirmPayment)
        expect(onSubmit).toHaveBeenCalledTimes(1)
    })
})
