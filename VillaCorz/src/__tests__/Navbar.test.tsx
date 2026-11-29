import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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
                <li key={item.label} data-gooey-index={index}>
                    <button
                        type="button"
                        data-testid={`nav-trigger-${index}`}
                        onMouseEnter={() => {
                            if (item.children) onDropdownHover?.(index)
                        }}
                        onClick={() => {
                            if (item.children) {
                                onDropdownToggle?.(
                                    index,
                                    dropdownOpenIndex !== index,
                                )
                            }
                        }}
                    >
                        {item.label}
                    </button>
                </li>
            ))}
        </div>
    ),
}))

const desktopPanel = () =>
    document.getElementById('desktop-menu') as HTMLElement

const mockRect = (left: number, width: number) =>
    ({
        left,
        right: left + width,
        width,
        top: 0,
        bottom: 0,
        height: 0,
        x: left,
        y: 0,
        toJSON: () => ({}),
    }) as DOMRect

const mockPanelGeometry = (
    triggerRects: Record<number, { left: number; width: number }>,
) => {
    const panel = desktopPanel()
    const host = panel.parentElement as HTMLElement

    Object.defineProperty(document.documentElement, 'clientWidth', {
        configurable: true,
        value: 1024,
    })
    Object.defineProperty(panel, 'offsetWidth', {
        configurable: true,
        value: 352,
    })
    vi.spyOn(host, 'getBoundingClientRect').mockReturnValue(
        mockRect(100, 800),
    )

    Object.entries(triggerRects).forEach(([index, { left, width }]) => {
        const trigger = screen.getByTestId(`nav-trigger-${index}`)
        vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue(
            mockRect(left, width),
        )
    })
}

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
        vi.restoreAllMocks()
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

    it('matches the panel start edge to the active trigger start edge', () => {
        render(
            <MemoryRouter>
                <Navbar />
            </MemoryRouter>,
        )
        mockPanelGeometry({
            1: { left: 250, width: 80 },
            2: { left: 400, width: 120 },
        })

        fireEvent.click(screen.getByTestId('nav-trigger-1'))
        expect(desktopPanel().style.left).toBe('150px')

        fireEvent.click(screen.getByTestId('nav-trigger-2'))
        expect(desktopPanel().style.left).toBe('300px')
    })

    it('start-aligns the admin panel to its trigger', () => {
        authState.role = 'admin'

        render(
            <MemoryRouter>
                <Navbar />
            </MemoryRouter>,
        )
        mockPanelGeometry({ 4: { left: 528, width: 80 } })

        fireEvent.click(screen.getByTestId('nav-trigger-4'))

        expect(desktopPanel().style.left).toBe('428px')
    })

    it('realigns the panel when the viewport changes', async () => {
        render(
            <MemoryRouter>
                <Navbar />
            </MemoryRouter>,
        )
        mockPanelGeometry({ 1: { left: 250, width: 80 } })

        fireEvent.click(screen.getByTestId('nav-trigger-1'))
        expect(desktopPanel().style.left).toBe('150px')

        vi.mocked(
            screen.getByTestId('nav-trigger-1').getBoundingClientRect,
        ).mockReturnValue(mockRect(900, 80))
        window.dispatchEvent(new Event('resize'))

        await waitFor(() => expect(desktopPanel().style.left).toBe('564px'))
    })

    it('clamps the panel to the viewport gutter', () => {
        render(
            <MemoryRouter>
                <Navbar />
            </MemoryRouter>,
        )
        mockPanelGeometry({ 1: { left: -100, width: 80 } })

        fireEvent.click(screen.getByTestId('nav-trigger-1'))

        expect(desktopPanel().style.left).toBe('-92px')
    })

    it('keeps the last panel content and position while closing', () => {
        render(
            <MemoryRouter>
                <Navbar />
            </MemoryRouter>,
        )
        mockPanelGeometry({
            1: { left: 250, width: 80 },
            2: { left: 400, width: 80 },
        })

        const servicesTrigger = screen.getByTestId('nav-trigger-1')
        fireEvent.click(servicesTrigger)
        expect(
            within(desktopPanel()).getByText('Browse services'),
        ).toBeInTheDocument()
        expect(desktopPanel().style.left).toBe('150px')

        fireEvent.click(servicesTrigger)
        expect(desktopPanel()).toHaveAttribute('aria-hidden', 'true')
        expect(
            within(desktopPanel()).getByText('Browse services'),
        ).toBeInTheDocument()
        expect(desktopPanel().style.left).toBe('150px')

        fireEvent.click(screen.getByTestId('nav-trigger-2'))
        expect(within(desktopPanel()).getByText('About us')).toBeInTheDocument()
        expect(
            within(desktopPanel()).queryByText('Browse services'),
        ).not.toBeInTheDocument()
        expect(desktopPanel().style.left).toBe('300px')
    })
})
