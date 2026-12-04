import { getPostAuthDestination } from '../services/authRouting'

describe('getPostAuthDestination', () => {
    it('sends admins to the dashboard', () => {
        expect(getPostAuthDestination({ role: 'admin' }, null)).toEqual({
            pathname: '/dashboard',
        })
    })

    it('returns an admin to the exact scanned ticket report after sign-in', () => {
        expect(
            getPostAuthDestination(
                { role: 'admin' },
                {
                    from: {
                        pathname: '/reports',
                        search: '?report=payments&ticket=VC-TICKET-VALID',
                    },
                },
            ),
        ).toEqual({
            pathname: '/reports',
            search: '?report=payments&ticket=VC-TICKET-VALID',
        })
    })

    it('sends customers home', () => {
        expect(getPostAuthDestination({ role: 'customer' }, null)).toEqual({
            pathname: '/',
        })
    })

    it('returns customers to their booking and preserves its route state', () => {
        const bookingState = {
            booking: {
                checkIn: '2027-01-10T14:00:00+08:00',
                checkOut: '2027-01-11T12:00:00+08:00',
                paidDays: 1,
                rooms: [{ stayId: '1', adults: 2, kids: 0 }],
            },
        }

        expect(
            getPostAuthDestination(
                { role: 'customer' },
                {
                    from: {
                        pathname: '/services',
                        state: bookingState,
                    },
                },
            ),
        ).toEqual({
            pathname: '/services',
            state: bookingState,
        })
    })

    it('does not read role from an undefined user', () => {
        expect(getPostAuthDestination(undefined, null)).toEqual({ pathname: '/' })
    })
})
