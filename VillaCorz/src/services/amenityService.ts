import api from './api'
import type { Amenity, AmenityPayload, ApiEnvelope } from './types'

export const getAmenities = () =>
    api.get<ApiEnvelope<Amenity[]>>('/admin/amenities')

export const createAmenity = (payload: AmenityPayload) =>
    api.post<ApiEnvelope<Amenity>>('/admin/amenities', payload)

export const updateAmenity = (id: number, payload: AmenityPayload) =>
    api.put<ApiEnvelope<Amenity>>(`/admin/amenities/${id}`, payload)

export const deleteAmenity = (id: number) =>
    api.delete<ApiEnvelope<null>>(`/admin/amenities/${id}`)
