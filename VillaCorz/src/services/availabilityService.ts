import { normalizePaidDays } from '../lib/stayDateTime'
import api from './api'
import type { ApiEnvelope } from './types'

export type BlockingInterval = {
    booking_id?: number
    reference?: string
    service_id: number
    service_kind?: 'room' | 'exclusive'
    status?: 'confirmed' | 'pending_payment'
    check_in: string
    check_out: string
    blocking_end?: string
}

export type ServiceAvailability = {
    id: number
    available: boolean
    blocked_intervals: BlockingInterval[]
}

export type AvailabilityRange = {
    as_of: string
    basis: string
    check_in: string
    check_out: string
    paid_days?: number
    rooms: ServiceAvailability[]
}

export type BlockedDates = {
    as_of: string
    basis: string
    service_id: number
    unavailable_dates: string[]
    unavailable_windows?: BlockingInterval[]
}

export type BlockedDatesByService = {
    as_of: string
    basis: string
    unavailable_dates: Record<string, string[]>
}

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS
const TURNOVER_MS = 2 * HOUR_MS

/**
 * Mirrors the backend overlap rule: a stay owns its check-in timestamp through
 * checkout plus turnover, and a new request owns its full paid-day span.
 */
export const intervalBlocksStay = (
    checkIn: string,
    paidDays: number,
    interval: Pick<BlockingInterval, 'check_in' | 'check_out' | 'blocking_end'>,
) => {
    const requestedStart = Date.parse(checkIn)
    const requestedEnd = requestedStart + normalizePaidDays(paidDays) * DAY_MS
    const existingStart = Date.parse(interval.check_in)
    const checkout = Date.parse(interval.check_out)
    const existingEnd = interval.blocking_end
        ? Date.parse(interval.blocking_end)
        : checkout + TURNOVER_MS

    if (
        !Number.isFinite(requestedStart) ||
        !Number.isFinite(existingStart) ||
        !Number.isFinite(existingEnd)
    ) {
        return false
    }

    return existingStart < requestedEnd && existingEnd > requestedStart
}

export const firstBlockingInterval = (
    intervals: BlockingInterval[],
    checkIn: string,
    paidDays: number,
) => intervals.find((interval) => intervalBlocksStay(checkIn, paidDays, interval))

export const getAvailabilityForRange = (
    checkIn: string,
    paidDays: number,
    signal?: AbortSignal,
) =>
    api.get<ApiEnvelope<AvailabilityRange>>('/services/availability', {
        params: { check_in: checkIn, paid_days: normalizePaidDays(paidDays) },
        signal,
    })

export const getBlockedDates = (
    serviceId: number,
    from: string,
    to: string,
    signal?: AbortSignal,
) =>
    api.get<ApiEnvelope<BlockedDates>>(
        `/services/${serviceId}/blocked-dates`,
        { params: { from, to }, signal },
    )

export const getBlockedDatesByService = (
    from: string,
    to: string,
    signal?: AbortSignal,
) =>
    api.get<ApiEnvelope<BlockedDatesByService>>('/services/blocked-dates', {
        params: { from, to },
        signal,
    })

export const wholeVillaIsBooked = (
    rooms: ServiceAvailability[],
    exclusiveServiceId: number | null,
) =>
    exclusiveServiceId !== null &&
    rooms.some(
        (room) =>
            room.id === exclusiveServiceId &&
            room.blocked_intervals.some(
                (interval) => interval.service_id === exclusiveServiceId,
            ),
    )
