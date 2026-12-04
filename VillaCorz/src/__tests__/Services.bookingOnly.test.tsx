import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import {
    fireEvent,
    render as testingLibraryRender,
    screen,
    waitFor,
    within,
} from '@testing-library/react'
import {
    MemoryRouter,
    Route,
    Routes,
    useLocation,
} from 'react-router-dom'
import Services from '../assets/components/pages/Services'
import { AuthContext, type AuthContextType } from '../services/AuthContextValue'
import {
    getAvailabilityForRange,
    getBlockedDatesByService,
} from '../services/availabilityService'
import { getServices } from '../services/serviceService'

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
        getBlockedDatesByService: vi.fn(),
    }
})

vi.mock('../assets/components/ui/InteractiveComponents/ServiceReviews', () => ({
    default: () => null,
}))

const testAuthContext: AuthContextType = {
    user: {
        id: 1,
        firstname: '',
        lastname: '',
        email: '',
        role: 'customer',
        phone_numbers: [
            {
                id: 1,
                phone_number: '9123456789',
                is_primary: true,
                verified_at: null,
            },
        ],
    },
    loading: false,
    refreshUser: vi.fn().mockResolvedValue(undefined),
    setUser: vi.fn(),
    logout: vi.fn().mockResolvedValue(undefined),
}

const render = (ui: ReactNode) =>
    testingLibraryRender(
        <AuthContext.Provider value={testAuthContext}>
            {ui}
        </AuthContext.Provider>,
    )

const renderWithoutAccount = (ui: ReactNode) =>
    testingLibraryRender(
        <AuthContext.Provider value={{ ...testAuthContext, user: null }}>
            {ui}
        </AuthContext.Provider>,
    )

const AuthDestination = () => {
    const location = useLocation()
    return (
        <output data-testid="auth-destination">
            {JSON.stringify(location.state)}
        </output>
    )
}

vi.mock(
    '../assets/components/ui/ModalComponents/CancellationPolicyModal',
    () => ({
        default: ({
            open,
            onContinue,
        }: {
            open: boolean
            onContinue: () => void
        }) =>
            open ? (
                <button type="button" onClick={onContinue}>
                    Accept cancellation policy
                </button>
            ) : null,
    }),
)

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

const prefilledBooking = {
    checkIn: '2027-01-10T14:00:00+08:00',
    checkOut: '2027-01-11T12:00:00+08:00',
    paidDays: 1,
    rooms: [{ stayId: '1', adults: 2, kids: 0 }],
}

const prefilledAddOn = {
    activity_id: 7,
    name: 'Kayak rental',
    price: 500,
    image_url: null,
    quantity: 1,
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
        vi.mocked(getBlockedDatesByService).mockResolvedValue({
            data: { data: { unavailable_dates: { '1': [] } } },
        } as never)
    })

    it('loads blocked dates for all rooms with one request', async () => {
        vi.mocked(getServices).mockResolvedValue({
            data: {
                success: true,
                data: [service, { ...service, id: 2, name: 'Garden Room' }],
            },
        } as never)

        render(
            <MemoryRouter>
                <Services />
            </MemoryRouter>,
        )

        await waitFor(() =>
            expect(getBlockedDatesByService).toHaveBeenCalledTimes(1),
        )
    })

    it('keeps the room photo carousel navigable across the full gallery', async () => {
        const photos = [
            'https://example.test/room-1.jpg',
            'https://example.test/room-2.jpg',
            'https://example.test/room-3.jpg',
        ]
        vi.mocked(getServices).mockResolvedValue({
            data: {
                success: true,
                data: [
                    {
                        ...service,
                        images: photos.map((image_url, index) => ({
                            id: index + 1,
                            service_id: 1,
                            image_url,
                            public_id: `room-${index + 1}`,
                            is_primary: index === 0,
                            sort_order: index,
                            created_at: '',
                            updated_at: '',
                        })),
                    },
                ],
            },
        } as never)

        render(
            <MemoryRouter>
                <Services />
            </MemoryRouter>,
        )

        fireEvent.click(
            await screen.findByRole('button', {
                name: 'View Ocean Room photos and details',
            }),
        )
        expect(
            await screen.findByRole('img', { name: 'Ocean Room photo 1 of 3' }),
        ).toHaveAttribute('src', photos[0])

        fireEvent.click(screen.getByRole('button', { name: 'Next Ocean Room photo' }))
        expect(
            screen.getByRole('img', { name: 'Ocean Room photo 2 of 3' }),
        ).toHaveAttribute('src', photos[1])

        fireEvent.click(
            screen.getByRole('button', { name: 'Previous Ocean Room photo' }),
        )
        expect(
            screen.getByRole('img', { name: 'Ocean Room photo 1 of 3' }),
        ).toHaveAttribute('src', photos[0])

        fireEvent.click(
            screen.getByRole('button', { name: 'Previous Ocean Room photo' }),
        )
        expect(
            screen.getByRole('img', { name: 'Ocean Room photo 3 of 3' }),
        ).toHaveAttribute('src', photos[2])
    })

    it('preserves a prefilled stay when navigating back from Add-ons', async () => {
        render(
            <MemoryRouter
                initialEntries={[
                    {
                        pathname: '/services',
                        state: { booking: prefilledBooking },
                    },
                ]}
            >
                <Services />
            </MemoryRouter>,
        )

        expect(
            await screen.findByRole('heading', { name: 'Make your stay yours' }),
        ).toBeInTheDocument()
        expect(
            screen.getByRole('button', {
                name: 'Step 2 Add-ons & Activities, current',
            }),
        ).toHaveAttribute('aria-current', 'step')
        expect(
            screen.getByRole('button', {
                name: 'Step 1 Dates & Rooms, complete',
            }),
        ).toBeInTheDocument()
        expect(
            screen.queryByRole('heading', { name: 'Booking Details' }),
        ).not.toBeInTheDocument()

        const footer = screen.getByRole('region', {
            name: 'Booking summary and navigation',
        })
        expect(footer).toHaveClass('sticky', 'top-20')
        expect(
            screen.getByRole('navigation', { name: 'Booking progress' }),
        ).not.toHaveClass('sticky')
        expect(
            within(footer).getByRole('button', { name: 'Guest Details' }),
        ).toBeEnabled()
        expect(
            screen.queryByRole('button', { name: 'Skip and continue' }),
        ).not.toBeInTheDocument()

        fireEvent.click(
            screen.getByRole('button', {
                name: 'Step 1 Dates & Rooms, complete',
            }),
        )
        fireEvent.click(
            screen.getByRole('button', {
                name: 'Choose check-in date, time, and paid days',
            }),
        )
        expect(
            screen.getByLabelText('Check-in date'),
        ).toHaveValue('2027-01-10')
        fireEvent.click(screen.getByRole('button', { name: 'Done' }))
        expect(
            within(footer).getByRole('button', {
                name: 'Choose guests',
            }),
        ).toHaveTextContent('2 adults')
        expect(
            screen.getAllByRole('button', {
                name: 'Remove Ocean Room from your booking',
            }),
        ).toHaveLength(1)

        fireEvent.click(
            screen.getByRole('button', {
                name: 'Step 2 Add-ons & Activities, available',
            }),
        )
        expect(
            await screen.findByRole('heading', { name: 'Make your stay yours' }),
        ).toBeInTheDocument()
    })

    it('requires an account before Guest Details and preserves the booking for login', async () => {
        renderWithoutAccount(
            <MemoryRouter
                initialEntries={[
                    {
                        pathname: '/services',
                        state: {
                            booking: prefilledBooking,
                            addOns: [prefilledAddOn],
                        },
                    },
                ]}
            >
                <Routes>
                    <Route path="/services" element={<Services />} />
                    <Route path="/auth" element={<AuthDestination />} />
                </Routes>
            </MemoryRouter>,
        )

        expect(
            await screen.findByRole('heading', { name: 'Make your stay yours' }),
        ).toBeInTheDocument()
        expect(
            screen.getByRole('button', {
                name: 'Step 3 Guest Details, locked',
            }),
        ).toBeDisabled()

        fireEvent.click(
            screen.getByRole('button', { name: 'Guest Details' }),
        )

        const authState = JSON.parse(
            (await screen.findByTestId('auth-destination')).textContent ?? '{}',
        )
        expect(authState.from.pathname).toBe('/services')
        expect(authState.from.state.booking).toEqual({
            ...prefilledBooking,
            checkIn: new Date(prefilledBooking.checkIn).toISOString(),
            checkOut: new Date(prefilledBooking.checkOut).toISOString(),
        })
        expect(authState.from.state.addOns).toEqual([prefilledAddOn])
        expect(screen.queryByRole('heading', { name: 'Booking Details' }))
            .not.toBeInTheDocument()
    })

    it('uses one booking-wide guest count instead of per-room guest selectors', async () => {
        render(
            <MemoryRouter
                initialEntries={[
                    {
                        pathname: '/services',
                        state: { booking: prefilledBooking },
                    },
                ]}
            >
                <Services />
            </MemoryRouter>,
        )

        const footer = screen.getByRole('region', {
            name: 'Stay dates and guests',
        })
        fireEvent.click(
            await within(footer).findByRole('button', { name: 'Choose guests' }),
        )

        const guestPicker = screen.getByRole('dialog', { name: 'Choose guests' })
        expect(within(guestPicker).getByText('Adults')).toBeInTheDocument()
        expect(within(guestPicker).getByText('Children 7+')).toBeInTheDocument()
        expect(
            within(guestPicker).queryByRole('combobox'),
        ).not.toBeInTheDocument()
        expect(within(guestPicker).queryByText('Room 1')).not.toBeInTheDocument()

        fireEvent.click(
            within(guestPicker).getByRole('button', { name: 'Add one adult' }),
        )
        fireEvent.click(
            within(guestPicker).getByRole('button', {
                name: 'Add one child aged 7 or older',
            }),
        )

        expect(
            within(footer).getByRole('button', { name: 'Choose guests' }),
        ).toHaveTextContent('3 adults · 1 child 7+')
        expect(guestPicker).toHaveTextContent('Children under 7 stay free.')
        expect(guestPicker).toHaveTextContent('combined included capacity')
    })

    it('allows typing guest counts for fast entry', async () => {
        render(
            <MemoryRouter
                initialEntries={[
                    {
                        pathname: '/services',
                        state: { booking: prefilledBooking },
                    },
                ]}
            >
                <Services />
            </MemoryRouter>,
        )

        const footer = screen.getByRole('region', {
            name: 'Stay dates and guests',
        })
        fireEvent.click(
            await within(footer).findByRole('button', { name: 'Choose guests' }),
        )

        const guestPicker = screen.getByRole('dialog', { name: 'Choose guests' })
        const adultsInput = within(guestPicker).getByRole('spinbutton', { name: 'Adults' })

        fireEvent.change(adultsInput, { target: { value: '35' } })
        fireEvent.blur(adultsInput)

        expect(adultsInput).toHaveValue(35)
        expect(
            within(footer).getByRole('button', { name: 'Choose guests' }),
        ).toHaveTextContent('35 adults')

        fireEvent.change(adultsInput, { target: { value: '99' } })
        fireEvent.blur(adultsInput)
        expect(adultsInput).toHaveValue(60)
    })

    it('continues from Dates & Rooms to Add-ons only after dates and rooms are valid', async () => {
        render(
            <MemoryRouter>
                <Services />
            </MemoryRouter>,
        )

        const nextToAddOns = screen.getByRole('button', {
            name: 'Continue to Add-ons',
        })
        expect(nextToAddOns).toBeDisabled()
        expect(
            screen.getByRole('button', {
                name: 'Step 2 Add-ons & Activities, locked',
            }),
        ).toBeDisabled()
        expect(
            screen.getByRole('button', {
                name: 'Step 3 Guest Details, locked',
            }),
        ).toBeDisabled()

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
        expect(nextToAddOns).toBeDisabled()
        const addRoom = await screen.findByRole('button', {
            name: 'Book Ocean Room',
        })
        await waitFor(() => expect(addRoom).toBeEnabled())
        fireEvent.click(addRoom)
        await waitFor(() => expect(nextToAddOns).toBeEnabled())
        fireEvent.click(nextToAddOns)

        expect(
            await screen.findByRole('heading', { name: 'Make your stay yours' }),
        ).toBeInTheDocument()
        expect(
            screen.getByRole('button', {
                name: 'Step 2 Add-ons & Activities, current',
            }),
        ).toHaveAttribute('aria-current', 'step')
        expect(
            screen.getByRole('button', {
                name: 'Step 3 Guest Details, available',
            }),
        ).toBeEnabled()
        expect(
            screen.queryByRole('heading', { name: 'Review your rooms' }),
        ).not.toBeInTheDocument()
    })

    it('invalidates later steps when the selected room is removed', async () => {
        render(
            <MemoryRouter
                initialEntries={[
                    {
                        pathname: '/services',
                        state: { booking: prefilledBooking },
                    },
                ]}
            >
                <Services />
            </MemoryRouter>,
        )

        expect(
            await screen.findByRole('heading', { name: 'Make your stay yours' }),
        ).toBeInTheDocument()

        fireEvent.click(
            screen.getByRole('button', {
                name: 'Step 1 Dates & Rooms, complete',
            }),
        )
        fireEvent.click(
            screen.getAllByRole('button', {
                name: 'Remove Ocean Room from your booking',
            })[0],
        )

        expect(
            await screen.findByRole('heading', { name: 'Choose your rooms' }),
        ).toBeInTheDocument()
        expect(
            screen.getByRole('button', {
                name: 'Step 1 Dates & Rooms, current',
            }),
        ).toHaveAttribute('aria-current', 'step')
        expect(
            screen.getByRole('button', {
                name: 'Step 2 Add-ons & Activities, locked',
            }),
        ).toBeDisabled()
        expect(
            screen.getByRole('button', {
                name: 'Step 3 Guest Details, locked',
            }),
        ).toBeDisabled()
        expect(
            screen.queryByRole('button', {
                name: 'Step 1 Dates & Rooms, complete',
            }),
        ).not.toBeInTheDocument()
        expect(
            screen.queryByRole('heading', { name: 'Review your rooms' }),
        ).not.toBeInTheDocument()
    })

    it('invalidates every later step when booking dates are cleared', async () => {
        render(
            <MemoryRouter
                initialEntries={[
                    {
                        pathname: '/services',
                        state: { booking: prefilledBooking },
                    },
                ]}
            >
                <Services />
            </MemoryRouter>,
        )

        expect(
            await screen.findByRole('heading', { name: 'Make your stay yours' }),
        ).toBeInTheDocument()
        fireEvent.click(
            screen.getByRole('button', {
                name: 'Step 1 Dates & Rooms, complete',
            }),
        )
        fireEvent.click(
            screen.getByRole('button', {
                name: 'Choose check-in date, time, and paid days',
            }),
        )
        fireEvent.change(screen.getByLabelText('Check-in date'), {
            target: { value: '' },
        })

        expect(await screen.findByText('Step 1 of 4')).toBeInTheDocument()
        expect(
            screen.getByRole('button', {
                name: 'Step 2 Add-ons & Activities, locked',
            }),
        ).toBeDisabled()
        expect(
            screen.getByRole('button', {
                name: 'Step 3 Guest Details, locked',
            }),
        ).toBeDisabled()
        expect(
            screen.getByRole('button', {
                name: 'Step 4 Confirmation, locked',
            }),
        ).toBeDisabled()
        expect(
            screen.getByRole('button', { name: 'Continue to Add-ons' }),
        ).toBeDisabled()
    })

    it('locks confirmation again when validated guest details change', async () => {
        render(
            <MemoryRouter
                initialEntries={[
                    {
                        pathname: '/services',
                        state: { booking: prefilledBooking },
                    },
                ]}
            >
                <Services />
            </MemoryRouter>,
        )

        await screen.findByRole('heading', { name: 'Make your stay yours' })
        const footer = screen.getByRole('region', {
            name: 'Booking summary and navigation',
        })
        expect(
            within(footer).queryByRole('button', {
                name: 'Choose check-in date, time, and paid days',
            }),
        ).not.toBeInTheDocument()
        expect(
            within(footer).queryByRole('button', { name: 'Choose guests' }),
        ).not.toBeInTheDocument()
        expect(
            within(footer).getByRole('button', {
                name: 'Back to Dates & Rooms',
            }),
        ).toBeInTheDocument()
        fireEvent.click(
            await within(footer).findByRole('button', {
                name: 'Guest Details',
            }),
        )
        expect(
            within(footer).queryByRole('button', { name: 'Confirmation' }),
        ).not.toBeInTheDocument()
        expect(
            screen.getByRole('button', { name: 'Continue to confirmation' }),
        ).toBeEnabled()
        expect(
            screen.getByRole('heading', { name: 'Booking Details' }),
        ).toBeInTheDocument()
        expect(
            screen.getByRole('region', { name: 'Payment method' }),
        ).toBeInTheDocument()

        fireEvent.change(screen.getByLabelText(/First name/), {
            target: { value: 'Demo' },
        })
        fireEvent.change(screen.getByLabelText(/Last name/), {
            target: { value: 'Guest' },
        })
        fireEvent.change(screen.getByLabelText(/Email/), {
            target: { value: 'demo@example.test' },
        })
        fireEvent.click(screen.getByRole('checkbox'))

        const guestForm = screen.getByLabelText(/Email/).closest('form')
        if (!guestForm) throw new Error('Guest details form was not rendered.')
        fireEvent.submit(guestForm)

        fireEvent.click(
            await screen.findByRole('button', {
                name: 'Accept cancellation policy',
            }),
        )
        expect(
            await screen.findByRole('button', {
                name: 'Step 4 Confirmation, current',
            }),
        ).toHaveAttribute('aria-current', 'step')

        fireEvent.click(
            screen.getByRole('button', {
                name: 'Step 3 Guest Details, complete',
            }),
        )
        fireEvent.change(screen.getByLabelText(/First name/), {
            target: { value: 'Updated' },
        })

        expect(
            screen.getByRole('button', {
                name: 'Step 3 Guest Details, current',
            }),
        ).toHaveAttribute('aria-current', 'step')
        expect(
            screen.getByRole('button', {
                name: 'Step 4 Confirmation, locked',
            }),
        ).toBeDisabled()
        expect(
            within(footer).queryByRole('button', { name: 'Confirmation' }),
        ).not.toBeInTheDocument()
    })

    it('returns to Dates & Rooms to edit stay dates and guest counts', async () => {
        render(
            <MemoryRouter
                initialEntries={[
                    {
                        pathname: '/services',
                        state: { booking: prefilledBooking },
                    },
                ]}
            >
                <Services />
            </MemoryRouter>,
        )

        await screen.findByRole('heading', { name: 'Make your stay yours' })
        const footer = screen.getByRole('region', {
            name: 'Booking summary and navigation',
        })
        fireEvent.click(
            within(footer).getByRole('button', {
                name: 'Back to Dates & Rooms',
            }),
        )

        await screen.findByRole('heading', { name: 'Choose your rooms' })
        const stayControls = screen.getByRole('region', {
            name: 'Stay dates and guests',
        })
        fireEvent.click(
            within(stayControls).getByRole('button', {
                name: 'Expand booking form',
            }),
        )
        expect(
            within(stayControls).getByRole('button', {
                name: 'Choose check-in date, time, and paid days',
            }),
        ).toBeInTheDocument()
        expect(
            within(stayControls).getByRole('button', { name: 'Choose guests' }),
        ).toBeInTheDocument()
    })

    it('uses the success color when a room is removed', async () => {
        render(
            <MemoryRouter
                initialEntries={[
                    {
                        pathname: '/services',
                        state: { booking: prefilledBooking },
                    },
                ]}
            >
                <Services />
            </MemoryRouter>,
        )

        await screen.findByRole('heading', { name: 'Make your stay yours' })
        fireEvent.click(
            screen.getByRole('button', {
                name: 'Step 1 Dates & Rooms, complete',
            }),
        )
        fireEvent.click(
            screen.getByRole('button', {
                name: /Remove .* from your booking/,
            }),
        )

        const status = await screen.findByText(/removed from your booking/)
        expect(status).toHaveTextContent('removed from your booking')
        expect(status).toHaveAttribute('role', 'status')
        expect(status).toHaveClass('border-emerald-200', 'text-emerald-800')
    })

    it('redirects an invalid direct step request to the first step', async () => {
        render(
            <MemoryRouter
                initialEntries={[
                    {
                        pathname: '/services',
                        state: { step: 5 },
                    },
                ]}
            >
                <Services />
            </MemoryRouter>,
        )

        expect(await screen.findByText('Step 1 of 4')).toBeInTheDocument()
        expect(
            screen.getByRole('button', {
                name: 'Step 2 Add-ons & Activities, locked',
            }),
        ).toBeDisabled()
        expect(
            screen.getByRole('button', {
                name: 'Step 3 Guest Details, locked',
            }),
        ).toBeDisabled()
        expect(
            screen.queryByRole('heading', { name: 'Review your rooms' }),
        ).not.toBeInTheDocument()
    })

    it('opens a focused room overview and restores the list when returning', async () => {
        render(
            <MemoryRouter>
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
        await waitFor(() => {
            expect(getAvailabilityForRange).toHaveBeenCalled()
        })
        fireEvent.click(
            await screen.findByRole('button', { name: 'Book Ocean Room' }),
        )
        fireEvent.click(screen.getByRole('button', { name: 'More Info' }))

        expect(
            await screen.findByRole('region', { name: 'Ocean Room' }),
        ).toBeInTheDocument()
        expect(
            screen.queryByRole('heading', { name: 'Choose your rooms' }),
        ).not.toBeInTheDocument()
        expect(
            screen.queryByRole('heading', { name: 'Booking Details' }),
        ).not.toBeInTheDocument()

        fireEvent.click(screen.getByRole('button', { name: 'Back to rooms' }))

        expect(
            await screen.findByRole('heading', { name: 'Choose your rooms' }),
        ).toBeInTheDocument()
        expect(
            screen.queryByRole('heading', { name: 'Booking Details' }),
        ).not.toBeInTheDocument()
    })

    it('lets a guest add dates first and choose an available room inline on the homepage', async () => {
        renderWithoutAccount(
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

        const addRoom = await screen.findByRole('button', { name: 'Add Ocean Room' })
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

    it('disables room tiles when the whole villa is added from the service page', async () => {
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
        await waitFor(() => {
            expect(getAvailabilityForRange).toHaveBeenCalled()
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
            screen.getAllByRole('button', {
                name: 'Remove Whole Villa from your booking',
            }),
        ).toHaveLength(1)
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
            screen.getAllByRole('button', {
                name: 'Remove Whole Villa from your booking',
            })[0],
        )
        expect(
            screen.getByRole('button', {
                name: 'Book Ocean Room',
            }),
        ).toBeEnabled()
    })

    it('requires dates before choosing a room and lets Booked deselect it', async () => {
        render(
            <MemoryRouter>
                <Services />
            </MemoryRouter>,
        )

        expect(
            await screen.findByRole('button', {
                name: 'Choose dates to book Ocean Room',
            }),
        ).toBeDisabled()
        fireEvent.click(
            screen.getAllByRole('button', { name: 'More Info' })[0],
        )
        expect(
            await screen.findByRole('button', { name: 'Choose dates first' }),
        ).toBeDisabled()
        fireEvent.click(screen.getByRole('button', { name: 'Back to rooms' }))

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

        const bookButton = await screen.findByRole('button', {
            name: 'Book Ocean Room',
        })
        await waitFor(() => expect(bookButton).toBeEnabled())
        fireEvent.click(bookButton)

        const bookedButton = screen.getAllByRole('button', {
            name: 'Remove Ocean Room from your booking',
        })[0]
        expect(bookedButton).toHaveClass('bg-emerald-600')
        fireEvent.click(bookedButton)

        expect(
            await screen.findByRole('button', { name: 'Book Ocean Room' }),
        ).toBeInTheDocument()
        expect(
            screen.getByRole('button', {
                name: 'Choose guests',
            }),
        ).toHaveTextContent('2 adults')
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

        await waitFor(() => {
            expect(getAvailabilityForRange).toHaveBeenCalled()
        })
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
