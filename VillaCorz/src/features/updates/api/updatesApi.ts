import api from '../../../services/api'
import type { ApiEnvelope } from '../../../services/types'

export type SiteUpdateCategory = 'offer' | 'update'

export type SiteUpdate = {
    id: number
    title: string
    category: SiteUpdateCategory
    content: string
    image_url: string | null
    is_published: boolean
    published_at: string | null
    created_at: string
    updated_at: string
}

export type SiteUpdateInput = {
    title: string
    category: SiteUpdateCategory
    content: string
    is_published: boolean
    image: File | null
}

const multipartConfig = {
    headers: {
        'Content-Type': 'multipart/form-data',
    },
}

const toFormData = (input: SiteUpdateInput) => {
    const formData = new FormData()
    formData.append('title', input.title)
    formData.append('category', input.category)
    formData.append('content', input.content)
    formData.append('is_published', input.is_published ? '1' : '0')

    if (input.image) {
        formData.append('image', input.image)
    }

    return formData
}

export const fetchPublicUpdates = () =>
    api.get<ApiEnvelope<SiteUpdate[]>>('/updates')

export const fetchAdminUpdates = () =>
    api.get<ApiEnvelope<SiteUpdate[]>>('/admin/updates')

export const createSiteUpdate = (input: SiteUpdateInput) =>
    api.post<ApiEnvelope<SiteUpdate>>(
        '/admin/updates',
        toFormData(input),
        multipartConfig,
    )

export const saveSiteUpdate = (id: number, input: SiteUpdateInput) => {
    const formData = toFormData(input)
    formData.append('_method', 'PUT')

    return api.post<ApiEnvelope<SiteUpdate>>(
        `/admin/updates/${id}`,
        formData,
        multipartConfig,
    )
}

export const setSiteUpdatePublished = (id: number, isPublished: boolean) =>
    api.patch<ApiEnvelope<SiteUpdate>>(`/admin/updates/${id}/status`, {
        is_published: isPublished,
    })

export const deleteSiteUpdate = (id: number) =>
    api.delete<ApiEnvelope<null>>(`/admin/updates/${id}`)
