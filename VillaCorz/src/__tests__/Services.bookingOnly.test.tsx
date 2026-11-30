import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Services from '../assets/components/pages/Services'
import { getAvailabilityForRange, getBlockedDates } from '../services/availabilityService'
import { getServices } from '../services/serviceService'
import { money } from '../lib/format'

vi.mock('../services/serviceService', () => ({
    getServices: vi.fn(),
}))

vi.mock('../services/availabilityService', async () => {
    const actual = await vi.importActual<
        typeof import('../services/availabilityService')
    >('../services/availabilityService')

    return {
        ...actual,
        getAvailabilityForRange: vi.fn(),
        getBlockedDates: vi.fn(),
    }
})

vi.mock('../assets/components/ui/InteractiveComponents/ServiceReviews', () => ({
    default: () => null,
}))

const service = {
    id: 1,
    created_by: null,
    kind: 'room',
    name: 'Ocean Room',
    description: null,
    price: '5000.00',
    weekend_price: null,
    additional_head_weekday_price: null,
    additional_head_weekend_price: null,
    weekday_discount_type: null,
    weekday_discount_value: null,
    pax: 2,
    features: null,
    amenities: [],
    status: 'active',
    images: [],
    rating_average: null,
    reviews_count: 0,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
}

const exclusiveService = {
    ...service,
    id: 2,
    kind: 'exclusive',
    name: 'Whole Villa',
}


describe('Services availability flows', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        vi.mocked(getServices).mockResolvedValue({
            data: { success: true, data: [service] },
        } as never)
        vi.mocked(getAvailabilityForRange).mockResolvedValue({
            data: {
                data: {
                    rooms: [{ id: 1, available: true, blocked_intervals: [] }],
                },
            },
        } as never)
        vi.mocked(getBlockedDates).mockResolvedValue({
            data: { data: { unavailable_dates: [] } },
        } as never)
    })

    it('lets a guest add dates first and choose an available room inline on the homepage', async () => {
        render(
            <MemoryRouter>
                <Services bookingOnly />
            </MemoryRouter>,
        )

        fireEvent.click(
            screen.getByRole('button', {
                name: 'Choose check-in date, time, and paid days',
            }),
        )
        fireEvent.change(screen.getByLabelText('Check-in date'), {
            target: { value: '2027-01-10' },
        })

        await waitFor(() => {
            expect(getAvailabilityForRange).toHaveBeenCalled()
        })
        expect(
            await screen.findByRole('button', { name: 'Add Ocean Room' }),
        ).toBeInTheDocument()

        fireEvent.click(screen.getByRole('button', { name: 'Add Ocean Room' }))
        expect(
            screen.getByRole('button', { name: 'Remove Ocean Room' }),
        ).toBeInTheDocument()
    })

    it('blocks a room that is already booked for the same date and time', async () => {
        vi.mocked(getAvailabilityForRange).mockResolvedValue({
            data: {
                data: {
                    rooms: [
                        {
                            id: 1,
                            available: false,
                            blocked_intervals: [
                                {
                                    service_id: 1,
                                    check_in: '2027-01-10T02:00:00.000Z',
                                    check_out: '2027-01-11T00:00:00.000Z',
                                    blocking_end: '2027-01-11T02:00:00.000Z',
                                    status: 'confirmed',
                                },
                            ],
                        },
                    ],
                },
            },
        } as never)

        render(
            <MemoryRouter>
                <Services bookingOnly />
            </MemoryRouter>,
        )

        fireEvent.click(
            screen.getByRole('button', {
                name: 'Choose check-in date, time, and paid days',
            }),
        )
        fireEvent.change(screen.getByLabelText('Check-in date'), {
            target: { value: '2027-01-10' },
        })

        expect(
            await screen.findByText('No room available for this date'),
        ).toBeInTheDocument()
        expect(
            screen.queryByRole('button', { name: 'Add Ocean Room' }),
        ).toBeNull()
    })

    it('re-queries availability when the check-in time changes', async () => {
        render(
            <MemoryRouter>
                <Services bookingOnly />
            </MemoryRouter>,
        )

        fireEvent.click(
            screen.getByRole('button', {
                name: 'Choose check-in date, time, and paid days',
            }),
        )
        fireEvent.change(screen.getByLabelText('Check-in date'), {
            target: { value: '2027-01-10' },
        })

        await waitFor(() => {
            expect(getAvailabilityForRange).toHaveBeenCalledWith(
                '2027-01-10T02:00:00.000Z',
                1,
                expect.anything(),
            )
        })

        fireEvent.change(screen.getByLabelText('Check-in time'), {
            target: { value: '12:00' },
        })

        await waitFor(() => {
            expect(getAvailabilityForRange).toHaveBeenLastCalledWith(
                '2027-01-10T04:00:00.000Z',
                1,
                expect.anything(),
            )
        })
    })

    it('prevents the whole villa and private rooms from being added together', async () => {
        vi.mocked(getServices).mockResolvedValue({
            data: { success: true, data: [service, exclusiveService] },
        } as never)
        vi.mocked(getAvailabilityForRange).mockResolvedValue({
            data: {
                data: {
                    rooms: [
                        { id: 1, available: true, blocked_intervals: [] },
                        { id: 2, available: true, blocked_intervals: [] },
                    ],
                },
            },
        } as never)

        render(
            <MemoryRouter>
                <Services bookingOnly />
            </MemoryRouter>,
        )

        fireEvent.click(
            screen.getByRole('button', {
                name: 'Choose check-in date, time, and paid days',
            }),
        )
        fireEvent.change(screen.getByLabelText('Check-in date'), {
            target: { value: '2027-01-10' },
        })

        await waitFor(() => {
            expect(getAvailabilityForRange).toHaveBeenCalled()
        })
        const addRoom = await screen.findByRole('button', { name: 'Add Ocean Room' })
        await waitFor(() => {
            expect(addRoom).toBeEnabled()
        })
        const addVilla = screen.getByRole('button', { name: /Add Whole Villa/ })
        expect(addVilla).toBeEnabled()

        fireEvent.click(addRoom)
        expect(
            screen.getByRole('button', { name: 'Remove Ocean Room' }),
        ).toBeInTheDocument()
        expect(
            screen.getByRole('button', { name: /Add Whole Villa/ }),
        ).toBeDisabled()

        fireEvent.click(
            screen.getByRole('button', { name: 'Remove Ocean Room' }),
        )
        const addVillaAfterRemoval = screen.getByRole('button', {
            name: 'Add Whole Villa',
        })
        expect(addVillaAfterRemoval).toBeEnabled()
        fireEvent.click(addVillaAfterRemoval)

        expect(
            screen.getByRole('button', { name: 'Remove Whole Villa' }),
        ).toBeInTheDocument()
        expect(
            screen.getByRole('button', { name: /Add Ocean Room/ }),
        ).toBeDisabled()
    })

    it('prevents adding a room on the service page until dates are chosen', async () => {
        render(
            <MemoryRouter
                initialEntries={[
                    { pathname: '/services', state: { step: 1 } },
                ]}
            >
                <Services />
            </MemoryRouter>,
        )

        const addRoom = await screen.findByRole('button', {
            name: 'Ocean Room: choose dates first',
        })
        expect(addRoom).toBeDisabled()

        fireEvent.click(addRoom)
        expect(
            screen.queryByRole('button', {
                name: 'Ocean Room booked. Continue to guest details',
            }),
        ).toBeNull()
    })

    it('shades step 2 only after Confirm room is clicked', async () => {
        render(
            <MemoryRouter
                initialEntries={[
                    { pathname: '/services', state: { step: 1 } },
                ]}
            >
                <Services />
            </MemoryRouter>,
        )

        fireEvent.click(
            screen.getByRole('button', {
                name: 'Choose check-in date, time, and paid days',
            }),
        )
        fireEvent.change(screen.getByLabelText('Check-in date'), {
            target: { value: '2027-01-10' },
        })

        fireEvent.click(
            await screen.findByRole('button', { name: 'Book Ocean Room' }),
        )

        const roomsStep = () =>
            screen.getByRole('button', { name: /Choose Rooms/ })
        expect(roomsStep().querySelector('.lucide-check')).toBeNull()

        fireEvent.click(screen.getByRole('button', { name: 'Confirm room' }))

        expect(roomsStep().querySelector('.lucide-check')).not.toBeNull()
        expect(
            screen.getByRole('button', { name: 'Back to rooms' }),
        ).toBeInTheDocument()

        fireEvent.click(screen.getByRole('button', { name: 'Complete booking' }))

        expect(
            screen.getByRole('button', { name: 'Back to rooms' }),
        ).toBeInTheDocument()
        expect(screen.getByText('Payment method')).toBeInTheDocument()
        expect(screen.queryByRole('radio', { name: 'PayPal' })).toBeNull()
        const privacyLink = screen.getByRole('link', { name: 'Privacy Policy' })
        expect(privacyLink).toHaveAttribute('href', '/privacy')
        expect(screen.getAllByRole('checkbox')).toHaveLength(1)

        const confirmPayment = screen
            .getAllByRole('button', { name: 'Confirm payment' })
            .find(
                (button) =>
                    privacyLink.compareDocumentPosition(button) &
                    Node.DOCUMENT_POSITION_FOLLOWING,
            )!
        expect(confirmPayment).toHaveAttribute('type', 'button')
        expect(
            privacyLink.compareDocumentPosition(confirmPayment) &
                Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy()
        expect(
            screen.queryByRole('button', { name: 'Confirmation' }),
        ).toBeNull()
    })

    it('edits selected add-ons and includes their cost in the step 4 total', async () => {
        render(
            <MemoryRouter
                initialEntries={[
                    {
                        pathname: '/services',
                        state: {
                            step: 4,
                            booking: {
                                checkIn: '2027-01-10T10:00:00+08:00',
                                checkOut: '2027-01-12T08:00:00+08:00',
                                paidDays: 2,
                                rooms: [{ stayId: '1', adults: 2, kids: 0 }],
                            },
                            addOns: [
                                {
                                    activity_id: 9,
                                    name: 'Sunset Cruise',
                                    price: 500,
                                    image_url: null,
                                    quantity: 2,
                                },
                            ],
                        },
                    },
                ]}
            >
                <Services />
            </MemoryRouter>,
        )

        expect(
            await screen.findByText('Add-ons & Activities'),
        ).toBeInTheDocument()
        await waitFor(() => {
            expect(getAvailabilityForRange).toHaveBeenCalled()
        })
        expect(screen.getByText('Editable')).toBeInTheDocument()
        expect(screen.getAllByText(`${money(500)} × 2`)).toHaveLength(2)
        expect(screen.getAllByText(money(11000))).toHaveLength(2)

        fireEvent.click(
            screen.getByRole('button', {
                name: 'Increase quantity of Sunset Cruise',
            }),
        )

        expect(screen.getAllByText(`${money(500)} × 3`)).toHaveLength(2)
        expect(screen.getAllByText(money(1500))).toHaveLength(4)
        expect(screen.getAllByText(money(11500))).toHaveLength(2)

        fireEvent.click(
            screen.getByRole('button', {
                name: 'Remove Sunset Cruise from your booking',
            }),
        )

        await waitFor(() => {
            expect(screen.queryByText('Sunset Cruise')).toBeNull()
        })
        expect(screen.getAllByText(money(10000))).toHaveLength(5)
        expect(screen.queryByText(money(11000))).toBeNull()
    })

    it('disables room tiles when the whole villa is added from the service page', async () => {
        vi.mocked(getServices).mockResolvedValue({
            data: { success: true, data: [service, exclusiveService] },
        } as never)

        render(
            <MemoryRouter
                initialEntries={[
                    { pathname: '/services', state: { step: 1 } },
                ]}
            >
                <Services />
            </MemoryRouter>,
        )

        fireEvent.click(
            screen.getByRole('button', {
                name: 'Choose check-in date, time, and paid days',
            }),
        )
        fireEvent.change(screen.getByLabelText('Check-in date'), {
            target: { value: '2027-01-10' },
        })

        const addVilla = await screen.findByRole('button', {
            name: 'Book Whole Villa',
        })
        const addRoom = screen.getByRole('button', {
            name: 'Book Ocean Room',
        })
        expect(addRoom).toBeEnabled()

        fireEvent.click(addVilla)
        expect(
            screen.getByRole('button', {
                name: 'Whole Villa booked. Continue to guest details',
            }),
        ).toBeInTheDocument()
        expect(
            screen.getByRole('button', {
                name: /Ocean Room cannot be added/,
            }),
        ).toBeDisabled()

        fireEvent.click(
            screen.getByRole('button', {
                name: 'View Ocean Room photos and details',
            }),
        )
        expect(screen.getByRole('button', { name: 'Blocked' })).toBeDisabled()
        fireEvent.click(
            screen.getAllByRole('button', { name: 'Back to rooms' })[0],
        )

        fireEvent.click(
            screen.getByRole('button', {
                name: 'Remove Whole Villa from your booking',
            }),
        )
        expect(
            screen.getByRole('button', {
                name: 'Book Ocean Room',
            }),
        ).toBeEnabled()
    })

    it('marks every room unavailable when the whole villa is booked', async () => {
        vi.mocked(getServices).mockResolvedValue({
            data: { success: true, data: [service, exclusiveService] },
        } as never)
        vi.mocked(getAvailabilityForRange).mockResolvedValue({
            data: {
                data: {
                    rooms: [
                        { id: 1, available: true, blocked_intervals: [] },
                        {
                            id: 2,
                            available: false,
                            blocked_intervals: [
                                {
                                    service_id: 2,
                                    service_kind: 'exclusive',
                                    status: 'confirmed',
                                    check_in: '2027-01-10T02:00:00.000Z',
                                    check_out: '2027-01-12T00:00:00.000Z',
                                },
                            ],
                        },
                    ],
                },
            },
        } as never)

        render(
            <MemoryRouter>
                <Services bookingOnly />
            </MemoryRouter>,
        )

        fireEvent.click(
            screen.getByRole('button', {
                name: 'Choose check-in date, time, and paid days',
            }),
        )
        fireEvent.change(screen.getByLabelText('Check-in date'), {
            target: { value: '2027-01-10' },
        })

        await waitFor(
            () => {
                expect(getAvailabilityForRange).toHaveBeenCalled()
            },
            { timeout: 5000 },
        )
        expect(
            await screen.findByText('No room available for this date'),
        ).toBeInTheDocument()
        expect(
            screen.queryByRole('button', { name: 'Add Ocean Room' }),
        ).toBeNull()
    })

    it('explains a past check-in instead of calling the availability API', async () => {
        render(
            <MemoryRouter>
                <Services bookingOnly />
            </MemoryRouter>,
        )

        fireEvent.click(
            screen.getByRole('button', {
                name: 'Choose check-in date, time, and paid days',
            }),
        )
        fireEvent.change(screen.getByLabelText('Check-in date'), {
            target: { value: '2020-01-01' },
        })

        expect(
            await screen.findByText(
                'Check-in time has passed. Choose a later date or time.',
            ),
        ).toBeInTheDocument()
        expect(getAvailabilityForRange).not.toHaveBeenCalled()
    })
})
