import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import NotificationBell from '../assets/components/ui/NotificationBell'
import {
    getNotifications,
    markAllNotificationsRead,
    markNotificationRead,
} from '../services/notificationService'

vi.mock('../services/notificationService', () => ({
    getNotifications: vi.fn(),
    markAllNotificationsRead: vi.fn(),
    markNotificationRead: vi.fn(),
}))

const notification = {
    id: 'notice-1',
    data: {
        title: 'Payment confirmed',
        message: 'Payment was confirmed for reservation VC-TEST-1.',
        type: 'payment_confirmed',
        reference: 'VC-TEST-1',
        action_url: '/bookings',
    },
    read_at: null,
    created_at: '2026-12-04T10:00:00.000Z',
}

const CurrentPath = () => {
    const location = useLocation()
    return <output data-testid="current-path">{location.pathname}</output>
}

const renderBell = () =>
    render(
        <MemoryRouter initialEntries={['/services']}>
            <NotificationBell />
            <CurrentPath />
        </MemoryRouter>,
    )

describe('NotificationBell', () => {
    beforeEach(() => {
        vi.mocked(getNotifications).mockReset().mockResolvedValue({
            data: {
                data: {
                    notifications: [notification],
                    unread_count: 1,
                },
            },
        } as never)
        vi.mocked(markNotificationRead).mockReset().mockResolvedValue({
            data: { data: { unread_count: 0 } },
        } as never)
        vi.mocked(markAllNotificationsRead).mockReset().mockResolvedValue({
            data: { data: { unread_count: 0 } },
        } as never)
    })

    it('marks a notification read before navigating to its action', async () => {
        renderBell()

        fireEvent.click(
            await screen.findByRole('button', {
                name: 'Notifications, 1 unread',
            }),
        )
        fireEvent.click(
            await screen.findByRole('button', { name: /Payment confirmed/ }),
        )

        await waitFor(() =>
            expect(markNotificationRead).toHaveBeenCalledWith('notice-1'),
        )
        await waitFor(() =>
            expect(screen.getByTestId('current-path')).toHaveTextContent(
                '/bookings',
            ),
        )
        expect(
            await screen.findByRole('button', { name: 'Notifications' }),
        ).toBeInTheDocument()
    })

    it('shows a readable error and keeps the unread notification when marking it fails', async () => {
        vi.mocked(markNotificationRead).mockRejectedValueOnce(
            new Error('request failed'),
        )
        renderBell()

        fireEvent.click(
            await screen.findByRole('button', {
                name: 'Notifications, 1 unread',
            }),
        )
        fireEvent.click(
            await screen.findByRole('button', { name: /Payment confirmed/ }),
        )

        expect(
            await screen.findByRole('alert'),
        ).toHaveTextContent('Unable to update this notification.')
        expect(screen.getByTestId('current-path')).toHaveTextContent('/services')
        expect(
            screen.getByRole('button', { name: 'Notifications, 1 unread' }),
        ).toBeInTheDocument()
    })

    it('shows a load error instead of an empty-notifications message', async () => {
        vi.mocked(getNotifications).mockRejectedValueOnce(
            new Error('request failed'),
        )
        renderBell()

        fireEvent.click(screen.getByRole('button', { name: 'Notifications' }))

        expect(await screen.findByRole('alert')).toHaveTextContent(
            'Unable to load notifications.',
        )
        expect(screen.queryByText('No notifications yet.')).not.toBeInTheDocument()
    })
})
