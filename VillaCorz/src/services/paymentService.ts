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
