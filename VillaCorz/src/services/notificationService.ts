import api from './api'
import type { ApiEnvelope, CustomerNotification } from './types'

export const getNotifications = () =>
    api.get<ApiEnvelope<{
        notifications: CustomerNotification[]
        unread_count: number
    }>>('/notifications')

export const markNotificationRead = (id: string) =>
    api.post<ApiEnvelope<{ unread_count: number }>>(
        `/notifications/${encodeURIComponent(id)}/read`,
    )

export const markAllNotificationsRead = () =>
    api.post<ApiEnvelope<{ unread_count: number }>>('/notifications/read-all')
