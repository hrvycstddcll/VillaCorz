import { useEffect, useRef, useState } from 'react'
import { Bell, CheckCheck } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { getApiErrorMessage } from '../../../lib/apiError'
import {
    getNotifications,
    markAllNotificationsRead,
    markNotificationRead,
} from '../../../services/notificationService'
import type { CustomerNotification } from '../../../services/types'

const formatNotificationTime = (value: string | null) => {
    if (!value) return ''
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return ''

    return new Intl.DateTimeFormat('en-PH', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    }).format(date)
}

const NotificationBell = () => {
    const navigate = useNavigate()
    const rootRef = useRef<HTMLDivElement>(null)
    const [open, setOpen] = useState(false)
    const [notifications, setNotifications] = useState<CustomerNotification[]>([])
    const [unreadCount, setUnreadCount] = useState(0)
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        let active = true
        const refresh = async () => {
            try {
                const response = await getNotifications()
                if (!active) return

                setError('')
                setLoading(false)
                setNotifications(response.data.data.notifications)
                setUnreadCount(response.data.data.unread_count)
            } catch (requestError: unknown) {
                if (!active) return

                setLoading(false)
                setError(
                    getApiErrorMessage(
                        requestError,
                        'Unable to load notifications.',
                    )
                )
            }
        }
        const refreshWhenVisible = () => {
            if (document.visibilityState === 'visible') refresh()
        }

        refresh()
        const interval = window.setInterval(refresh, 30_000)
        window.addEventListener('focus', refreshWhenVisible)
        document.addEventListener('visibilitychange', refreshWhenVisible)
        return () => {
            active = false
            window.clearInterval(interval)
            window.removeEventListener('focus', refreshWhenVisible)
            document.removeEventListener('visibilitychange', refreshWhenVisible)
        }
    }, [])

    useEffect(() => {
        if (!open) return
        const closeOnOutsideClick = (event: PointerEvent) => {
            if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
        }
        const closeOnEscape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setOpen(false)
        }
        document.addEventListener('pointerdown', closeOnOutsideClick)
        document.addEventListener('keydown', closeOnEscape)
        return () => {
            document.removeEventListener('pointerdown', closeOnOutsideClick)
            document.removeEventListener('keydown', closeOnEscape)
        }
    }, [open])

    const openNotification = async (notification: CustomerNotification) => {
        setError('')
        if (!notification.read_at) {
            let unreadCountAfterUpdate: number
            try {
                const response = await markNotificationRead(notification.id)
                unreadCountAfterUpdate = response.data.data.unread_count
            } catch (requestError: unknown) {
                setError(
                    getApiErrorMessage(
                        requestError,
                        'Unable to update this notification.',
                    ),
                )
                return
            }

            setNotifications((current) =>
                current.map((item) =>
                    item.id === notification.id
                        ? { ...item, read_at: new Date().toISOString() }
                        : item,
                ),
            )
            setUnreadCount(unreadCountAfterUpdate)
        }
        setOpen(false)
        navigate(notification.data.action_url || '/bookings')
    }

    const markAllRead = async () => {
        setError('')
        try {
            const response = await markAllNotificationsRead()
            setUnreadCount(response.data.data.unread_count)
            setNotifications((current) =>
                current.map((item) => ({
                        ...item,
                        read_at: item.read_at ?? new Date().toISOString(),
                })),
            )
        } catch (requestError: unknown) {
            setError(
                getApiErrorMessage(
                        requestError,
                        'Unable to mark notifications as read.',
                ),
            )
        }
    }

    return (
        <div ref={rootRef} className="relative">
            <button
                type="button"
                aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
                aria-expanded={open}
                onClick={() => setOpen((current) => !current)}
                className="relative inline-flex h-11 w-11 items-center justify-center rounded-xl border border-black/10 bg-white text-slate-700 transition hover:border-[#006dfc]/30 hover:text-[#006dfc] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3d8bff]/60"
            >
                <Bell className="size-5" aria-hidden="true" />
                {unreadCount > 0 && (
                    <span className="absolute right-1.5 top-1.5 inline-flex min-w-4 -translate-y-1/2 translate-x-1/2 items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-bold leading-4 text-white">
                        {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                )}
            </button>

            {open && (
                <div className="absolute right-0 top-[calc(100%+10px)] z-[2147483647] w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_18px_50px_rgba(15,23,42,0.18)]">
                    <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                        <h2 className="text-sm font-bold text-slate-900">Notifications</h2>
                        {unreadCount > 0 && (
                            <button
                                type="button"
                                onClick={() => void markAllRead()}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#006dfc] hover:text-blue-700"
                            >
                                <CheckCheck className="size-4" aria-hidden="true" />
                                Mark all read
                            </button>
                        )}
                    </div>
                    <div className="max-h-[min(28rem,calc(100vh-9rem))] overflow-y-auto">
                        {error && (
                            <p
                                role="alert"
                                className="border-b border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-700"
                            >
                                {error}
                            </p>
                        )}
                        {loading ? (
                            <p
                                role="status"
                                className="px-4 py-8 text-center text-sm text-slate-500"
                            >
                                Loading notifications…
                            </p>
                        ) : notifications.length === 0 && !error ? (
                            <p className="px-4 py-8 text-center text-sm text-slate-500">
                                No notifications yet.
                            </p>
                        ) : notifications.length > 0 ? (
                            notifications.map((notification) => (
                                <button
                                    key={notification.id}
                                    type="button"
                                    onClick={() => void openNotification(notification)}
                                    className={`flex w-full gap-3 border-b border-slate-100 px-4 py-3 text-left last:border-b-0 hover:bg-slate-50 ${
                                        notification.read_at ? '' : 'bg-blue-50/60'
                                    }`}
                                >
                                    <span
                                        className={`mt-1 size-2 shrink-0 rounded-full ${
                                            notification.read_at ? 'bg-slate-300' : 'bg-[#006dfc]'
                                        }`}
                                        aria-hidden="true"
                                    />
                                    <span className="min-w-0">
                                        <span className="block text-[13px] font-bold text-slate-900">
                                            {notification.data.title}
                                        </span>
                                        <span className="mt-0.5 block text-xs leading-5 text-slate-600">
                                            {notification.data.message}
                                        </span>
                                        {notification.created_at && (
                                            <span className="mt-1 block text-[10px] text-slate-400">
                                                {formatNotificationTime(notification.created_at)}
                                            </span>
                                        )}
                                    </span>
                                </button>
                            ))
                        ) : null}
                    </div>
                </div>
            )}
        </div>
    )
}

export default NotificationBell
