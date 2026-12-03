import api from './api'
import type {
    ApiEnvelope,
    PaymentConfirmationResult,
    PaymentPublicStatus,
    PaymentStatus,
} from './types'

export const getPaymentStatus = (reference: string) =>
    api.get<ApiEnvelope<PaymentStatus>>(
        `/payments/${encodeURIComponent(reference)}/status`,
    )

export const getPublicPaymentStatus = (reference: string, accessToken: string) =>
    api.get<ApiEnvelope<PaymentPublicStatus>>(
        `/payments/${encodeURIComponent(reference)}/public-status`,
        { params: { access_token: accessToken } },
    )

export const confirmPayment = (reference: string) =>
    api.post<ApiEnvelope<PaymentConfirmationResult>>(
        `/payments/${encodeURIComponent(reference)}/confirm`,
    )

export const getPaymentRefunds = (reference: string) =>
    api.get<ApiEnvelope<{ payment: PaymentStatus; refunds: Array<Record<string, unknown>> }>>(
        `/payments/${encodeURIComponent(reference)}/refunds`,
    )

export const refundPayment = (
    reference: string,
    payload: { amount: number; method?: string; reason?: string; notes?: string },
) =>
    api.post<ApiEnvelope<{ refund: Record<string, unknown>; payment: PaymentStatus }>>(
        `/payments/${encodeURIComponent(reference)}/refunds`,
        payload,
    )
