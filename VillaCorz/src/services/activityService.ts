import api from './api'
import type {
    Activity,
    ActivityPayload,
    ApiEnvelope,
} from './types'

export const getActivities = () =>
    api.get<ApiEnvelope<Activity[]>>('/activities')

export const getAdminActivities = () =>
    api.get<ApiEnvelope<Activity[]>>('/admin/activities')

const toFormData = (payload: ActivityPayload) => {
    const formData = new FormData()
    formData.append('name', payload.name)
    formData.append('description', payload.description)
    formData.append('price', String(payload.price))
    formData.append('is_active', payload.is_active ? '1' : '0')
    if (payload.image) formData.append('image', payload.image)
    return formData
}

export const createActivity = (payload: ActivityPayload) =>
    api.post<ApiEnvelope<Activity>>('/admin/activities', toFormData(payload), {
        headers: { 'Content-Type': 'multipart/form-data' },
    })

export const updateActivity = (id: number, payload: ActivityPayload) => {
    const formData = toFormData(payload)
    formData.append('_method', 'PUT')

    return api.post<ApiEnvelope<Activity>>(
        `/admin/activities/${id}`,
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } },
    )
}

export const updateActivityStatus = (id: number, isActive: boolean) =>
    api.patch<ApiEnvelope<Activity>>(`/admin/activities/${id}/status`, {
        is_active: isActive,
    })

export const deleteActivity = (id: number) =>
    api.delete<ApiEnvelope<null>>(`/admin/activities/${id}`)
