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
        expect(within(footer).getByText('Villa owner')).toBeInTheDocument()
        expect(within(footer).getByText('Jaime Castillo')).toBeInTheDocument()
        expect(
            within(footer).queryByText(
                'A beachfront home for shared meals, group stays, and time by the sea.',
            ),
        ).not.toBeInTheDocument()
        expect(
            within(footer).queryByText(
                'VillaCorz offers room to gather and settle into Matabungkay at your own pace.',
            ),
        ).not.toBeInTheDocument()
        expect(
            within(footer).getByRole('link', { name: /message jaime on facebook/i }),
        ).toHaveAttribute(
            'href',
            'https://www.facebook.com/profile.php?id=61587624550931',
        )
        expect(within(footer).getByRole('link', { name: /about us/i })).toHaveAttribute(
            'href',
            '/#about',
        )
        expect(within(footer).getByRole('heading', { name: 'Developers' })).toBeInTheDocument()
        expect(
            within(footer).getByRole('link', { name: 'Yzabelle Mercado' }),
        ).toHaveAttribute('href', 'https://github.com/24-79768-spec')
        expect(
            within(footer).getByRole('link', { name: 'Harvey Dacillo' }),
        ).toHaveAttribute('href', 'https://github.com/hrvycstddcll')
        expect(
            within(footer).getByRole('link', { name: 'Precious Noreen Cedo' }),
        ).toHaveAttribute('href', 'https://github.com/Preciousno')
        expect(
            within(footer).getByRole('link', { name: 'Gelyn Reyes' }),
        ).toHaveAttribute('href', 'https://github.com/tine-ponkan')
        expect(
            within(footer).getByRole('link', { name: 'Vincent Firmante' }),
        ).toHaveAttribute('href', 'https://github.com/Vincent-Firmante')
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
