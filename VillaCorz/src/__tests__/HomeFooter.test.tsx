import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import HomeFooter from '../assets/components/pages/HomeFooter'

const authState = vi.hoisted(() => ({ role: 'customer' as 'customer' | 'admin' | null }))

vi.mock('../services/useAuth', () => ({
    useAuth: () => ({
        user: authState.role
            ? {
                  id: 1,
                  firstname: 'Juan',
                  lastname: 'Dela Cruz',
                  email: 'juan@example.com',
                  role: authState.role,
              }
            : null,
        loading: false,
    }),
}))

describe('HomeFooter', () => {
    beforeEach(() => {
        authState.role = 'customer'
    })

    it('renders public and customer links without an admin section', () => {
        render(
            <MemoryRouter>
                <HomeFooter />
            </MemoryRouter>,
        )

        const footer = screen.getByRole('contentinfo')
        expect(within(footer).getByText('VillaCorz')).toBeInTheDocument()
        expect(within(footer).getByRole('link', { name: /about us/i })).toHaveAttribute(
            'href',
            '/#about',
        )
        expect(within(footer).getByRole('link', { name: /my bookings/i })).toHaveAttribute(
            'href',
            '/bookings',
        )
        expect(within(footer).queryByText('Admin')).not.toBeInTheDocument()
    })

    it('adds admin quick links for admins', () => {
        authState.role = 'admin'

        render(
            <MemoryRouter>
                <HomeFooter />
            </MemoryRouter>,
        )

        const footer = screen.getByRole('contentinfo')
        expect(within(footer).getByText('Admin')).toBeInTheDocument()
        expect(within(footer).getByRole('link', { name: /website manager/i })).toHaveAttribute(
            'href',
            '/websiteManager',
        )
    })

    it('shows a login link to guests', () => {
        authState.role = null

        render(
            <MemoryRouter>
                <HomeFooter />
            </MemoryRouter>,
        )

        const footer = screen.getByRole('contentinfo')
        expect(within(footer).getByRole('link', { name: /guest login/i })).toHaveAttribute(
            'href',
            '/auth?mode=login',
        )
        expect(within(footer).queryByRole('link', { name: /my bookings/i })).not.toBeInTheDocument()
    })
})
