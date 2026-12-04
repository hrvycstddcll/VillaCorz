import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Navbar from '../assets/components/ui/InteractiveComponents/Navbar'

const authState = vi.hoisted(() => ({ role: 'customer' as 'customer' | 'admin' }))
const notificationState = vi.hoisted(() => ({
    getUnreadContactCount: vi.fn(),
}))
const customerNotificationState = vi.hoisted(() => ({
    getNotifications: vi.fn(),
    markAllNotificationsRead: vi.fn(),
    markNotificationRead: vi.fn(),
}))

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

vi.mock('../services/dashboardService', () => ({
    getUnreadContactCount: notificationState.getUnreadContactCount,
}))

vi.mock('../services/notificationService', () => ({
    getNotifications: customerNotificationState.getNotifications,
    markAllNotificationsRead: customerNotificationState.markAllNotificationsRead,
    markNotificationRead: customerNotificationState.markNotificationRead,
}))

type MockGooeyNavProps = {
    items: Array<{
        label: string
        children?: Array<{
            label: string
            href: string
            badgeCount?: number
            badgeLabel?: string
        }>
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
        onNavigate,
    }: MockGooeyNavProps & { onNavigate?: (href: string) => void }) => (
        <div>
            {items.map((item, index) => (
                <li key={item.label} data-gooey-index={index}>
                    {item.children ? (
                        <>
                            <a href={item.href} data-testid={`nav-link-${index}`} onClick={(e) => { e.preventDefault(); onNavigate?.(item.href) }}>{item.label}</a>
                            <button
                                type="button"
                                aria-haspopup="menu"
                                aria-expanded={dropdownOpenIndex === index}
                                data-testid={`nav-trigger-${index}`}
                                onMouseEnter={() => onDropdownHover?.(index)}
                                onClick={() => onDropdownToggle?.(index, dropdownOpenIndex !== index)}
                            >▾</button>
                        </>
                    ) : (
                        <a href={item.href} data-testid={`nav-link-${index}`}>{item.label}</a>
                    )}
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
        const trigger = screen.queryByTestId(`nav-link-${index}`) ?? screen.getByTestId(`nav-trigger-${index}`)
        vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue(
            mockRect(left, width),
        )
    })
}

describe('Navbar dropdowns', () => {
    beforeEach(() => {
        authState.role = 'customer'
        notificationState.getUnreadContactCount.mockReset()
        notificationState.getUnreadContactCount.mockResolvedValue({
            data: { data: { count: 0 } },
        })
        customerNotificationState.getNotifications.mockReset()
        customerNotificationState.getNotifications.mockResolvedValue({
            data: { data: { notifications: [], unread_count: 0 } },
        })
        customerNotificationState.markAllNotificationsRead.mockReset()
        customerNotificationState.markNotificationRead.mockReset()
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue({ text: async () => '' }),
        )
    })

    afterEach(() => {
        vi.unstubAllGlobals()
        vi.restoreAllMocks()
    })

    it('shows one customer notification bell and loads its unread count once', async () => {
        render(
            <MemoryRouter>
                <Navbar />
            </MemoryRouter>,
        )

        expect(
            await screen.findByRole('button', { name: 'Notifications' }),
        ).toBeInTheDocument()
        expect(customerNotificationState.getNotifications).toHaveBeenCalledTimes(1)
    })

    it('opens only the selected group, then swaps to another group', () => {
        render(
            <MemoryRouter>
                <Navbar />
            </MemoryRouter>,
        )

        fireEvent.mouseEnter(screen.getByTestId('nav-trigger-1'))

        expect(desktopPanel()).toHaveAttribute('aria-hidden', 'false')
        expect(within(desktopPanel()).getByText('Services')).toBeInTheDocument()
        expect(within(desktopPanel()).getByText('Browse services')).toBeInTheDocument()
        expect(within(desktopPanel()).getByText('My bookings')).toBeInTheDocument()
        expect(within(desktopPanel()).queryByText('About us')).not.toBeInTheDocument()

        fireEvent.mouseEnter(screen.getByTestId('nav-trigger-2'))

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

        fireEvent.mouseEnter(screen.getByTestId('nav-trigger-4'))

        expect(within(desktopPanel()).getByText('Admin')).toBeInTheDocument()
        expect(within(desktopPanel()).getByText('Dashboard')).toBeInTheDocument()
        expect(within(desktopPanel()).getByText('Website manager')).toBeInTheDocument()
        expect(within(desktopPanel()).queryByText('Manage activities')).not.toBeInTheDocument()
        expect(within(desktopPanel()).queryByText('About us')).not.toBeInTheDocument()
    })

    it('shows the unread contact count beside Reports and refreshes it after a message is read', async () => {
        authState.role = 'admin'
        notificationState.getUnreadContactCount
            .mockResolvedValueOnce({ data: { data: { count: 2 } } })
            .mockResolvedValueOnce({ data: { data: { count: 1 } } })

        render(
            <MemoryRouter>
                <Navbar />
            </MemoryRouter>,
        )

        fireEvent.mouseEnter(screen.getByTestId('nav-trigger-4'))

        await within(desktopPanel()).findByText('2')
        expect(
            desktopPanel().querySelector(
                'a[href="/reports?report=contacts&status=unread"]',
            ),
        ).toBeInTheDocument()

        window.dispatchEvent(new Event('villacorz:contact-message-read'))

        await within(desktopPanel()).findByText('1')
        expect(notificationState.getUnreadContactCount).toHaveBeenCalledTimes(2)
    })

    it('does not show a Reports badge when there are no unread contacts', async () => {
        authState.role = 'admin'

        render(
            <MemoryRouter>
                <Navbar />
            </MemoryRouter>,
        )

        fireEvent.mouseEnter(screen.getByTestId('nav-trigger-4'))
        await within(desktopPanel()).findByText('Reports')

        expect(desktopPanel().querySelector('.bg-red-600')).not.toBeInTheDocument()
        expect(
            desktopPanel().querySelector('a[href="/reports"]'),
        ).toBeInTheDocument()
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

        fireEvent.mouseEnter(screen.getByTestId('nav-trigger-1'))
        expect(desktopPanel().style.left).toBe('150px')

        fireEvent.mouseEnter(screen.getByTestId('nav-trigger-2'))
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

        fireEvent.mouseEnter(screen.getByTestId('nav-trigger-4'))

        expect(desktopPanel().style.left).toBe('428px')
    })

    it('realigns the panel when the viewport changes', async () => {
        render(
            <MemoryRouter>
                <Navbar />
            </MemoryRouter>,
        )
        mockPanelGeometry({ 1: { left: 250, width: 80 } })

        fireEvent.mouseEnter(screen.getByTestId('nav-trigger-1'))
        expect(desktopPanel().style.left).toBe('150px')

        const trigger = screen.queryByTestId('nav-link-1') ?? screen.getByTestId('nav-trigger-1')
        vi.mocked(trigger.getBoundingClientRect).mockReturnValue(mockRect(900, 80))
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

        fireEvent.mouseEnter(screen.getByTestId('nav-trigger-1'))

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

        fireEvent.mouseEnter(screen.getByTestId('nav-trigger-1'))
        expect(
            within(desktopPanel()).getByText('Browse services'),
        ).toBeInTheDocument()
        expect(desktopPanel().style.left).toBe('150px')

        fireEvent.pointerDown(document.body)
        expect(desktopPanel()).toHaveAttribute('aria-hidden', 'true')
        expect(
            within(desktopPanel()).getByText('Browse services'),
        ).toBeInTheDocument()
        expect(desktopPanel().style.left).toBe('150px')

        fireEvent.mouseEnter(screen.getByTestId('nav-trigger-2'))
        expect(within(desktopPanel()).getByText('About us')).toBeInTheDocument()
        expect(
            within(desktopPanel()).queryByText('Browse services'),
        ).not.toBeInTheDocument()
        expect(desktopPanel().style.left).toBe('300px')
    })

    it('navigates when a dropdown label is clicked', () => {
        render(
            <MemoryRouter initialEntries={['/']}>
                <Navbar />
            </MemoryRouter>,
        )

        fireEvent.mouseEnter(screen.getByTestId('nav-trigger-1'))
        expect(within(desktopPanel()).getByText('Browse services')).toBeInTheDocument()

        fireEvent.click(screen.getByTestId('nav-link-1'))
        expect(desktopPanel()).toHaveAttribute('aria-hidden', 'true')
    })
})
