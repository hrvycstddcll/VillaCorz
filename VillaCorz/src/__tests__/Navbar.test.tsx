import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Navbar from '../assets/components/ui/InteractiveComponents/Navbar'

const authState = vi.hoisted(() => ({ role: 'customer' as 'customer' | 'admin' }))

vi.mock('../services/useAuth', () => ({
    useAuth: () => ({
        user: {
            id: 1,
            firstname: 'Juan',
            lastname: 'Dela Cruz',
            email: 'juan@example.com',
            role: authState.role,
        },
        loading: false,
    }),
}))

type MockGooeyNavProps = {
    items: Array<{
        label: string
        children?: Array<{ label: string }>
    }>
    dropdownOpenIndex?: number | null
    onDropdownHover?: (index: number) => void
    onDropdownToggle?: (index: number, open: boolean) => void
}

vi.mock('../assets/components/ui/CssComponents/GooeyNav', () => ({
    default: ({
        items,
        dropdownOpenIndex,
        onDropdownHover,
        onDropdownToggle,
    }: MockGooeyNavProps) => (
        <div>
            {items.map((item, index) => (
                <button
                    key={item.label}
                    type="button"
                    data-testid={`nav-trigger-${index}`}
                    onMouseEnter={() => {
                        if (item.children) onDropdownHover?.(index)
                    }}
                    onClick={() => {
                        if (item.children) {
                            onDropdownToggle?.(index, dropdownOpenIndex !== index)
                        }
                    }}
                >
                    {item.label}
                </button>
            ))}
        </div>
    ),
}))

const desktopPanel = () =>
    document.getElementById('desktop-menu') as HTMLElement

describe('Navbar dropdowns', () => {
    beforeEach(() => {
        authState.role = 'customer'
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue({ text: async () => '' }),
        )
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('opens only the selected group, then swaps to another group', () => {
        render(
            <MemoryRouter>
                <Navbar />
            </MemoryRouter>,
        )

        fireEvent.click(screen.getByTestId('nav-trigger-1'))

        expect(desktopPanel()).toHaveAttribute('aria-hidden', 'false')
        expect(within(desktopPanel()).getByText('Services')).toBeInTheDocument()
        expect(within(desktopPanel()).getByText('Browse services')).toBeInTheDocument()
        expect(within(desktopPanel()).getByText('My bookings')).toBeInTheDocument()
        expect(within(desktopPanel()).queryByText('About us')).not.toBeInTheDocument()

        fireEvent.click(screen.getByTestId('nav-trigger-2'))

        expect(within(desktopPanel()).getByText('Explore')).toBeInTheDocument()
        expect(within(desktopPanel()).getByText('About us')).toBeInTheDocument()
        expect(within(desktopPanel()).queryByText('Browse services')).not.toBeInTheDocument()
    })

    it('opens a separate admin dropdown only for admins', () => {
        authState.role = 'admin'

        render(
            <MemoryRouter>
                <Navbar />
            </MemoryRouter>,
        )

        fireEvent.click(screen.getByTestId('nav-trigger-4'))

        expect(within(desktopPanel()).getByText('Admin')).toBeInTheDocument()
        expect(within(desktopPanel()).getByText('Dashboard')).toBeInTheDocument()
        expect(within(desktopPanel()).getByText('Manage offers')).toBeInTheDocument()
        expect(within(desktopPanel()).queryByText('About us')).not.toBeInTheDocument()
    })
})
