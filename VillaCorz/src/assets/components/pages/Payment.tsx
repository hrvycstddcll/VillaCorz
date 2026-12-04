import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { getApiErrorMessage } from '../../../lib/apiError'
import { money } from '../../../lib/format'
import { cancelBooking, getBooking } from '../../../services/bookingService'
import { getPaymentStatus, getPublicPaymentStatus } from '../../../services/paymentService'
import type {
    Booking,
    BookingStatus,
    PaymentPublicStatus,
    PaymentStatus,
} from '../../../services/types'
import { useAuth } from '../../../services/useAuth'
import StateModal from '../ui/ModalComponents/StateModal'
import ConfirmDialog from '../offers/ConfirmDialog'
import PaymentSuccessView from './PaymentSuccessView'

const POLL_INTERVAL_MS = 2500

type PaymentViewModel = {
    status:
        | 'pending'
        | 'success'
        | 'expired'
        | 'cancelled'
        | 'refund_pending'
        | 'refunded'
    guestName: string
    email: string
    phoneNumber: string
    bookingId: string
    qrValue: string
    checkIn: string
    checkOut: string
    paidDays?: number
    nights?: number
    rooms: Array<{
        name: string
        adults: number
        kids: number
        additionalHeads: number
        additionalHeadTotal: number
        lineTotal: number
    }>
    addOns: Array<{
        name: string
        unitPrice: number
        quantity: number
        lineTotal: number
    }>
    total: number
    canCancel: boolean
}

const paymentViewStatus = (
    paymentStatus: PaymentStatus['status'],
    bookingStatus: BookingStatus | null,
    isExpired = false,
): PaymentViewModel['status'] => {
    if (bookingStatus === 'cancelled' || paymentStatus === 'cancelled') {
        return 'cancelled'
    }

    if (paymentStatus === 'refund_pending' || paymentStatus === 'refunded') {
        return paymentStatus
    }

    if (paymentStatus === 'paid') return 'success'
    if (paymentStatus === 'expired' || isExpired) return 'expired'

    return 'pending'
}

const bookingToView = (booking: Booking): PaymentViewModel | null => {
    const payment = booking.payment
    if (!payment) return null

    return {
        status: paymentViewStatus(payment.status, booking.status, payment.is_expired),
        guestName: booking.contact.name,
        email: booking.contact.email,
        phoneNumber: booking.contact.phone ?? '',
        bookingId: booking.reference,
        qrValue: payment.qr_url,
        checkIn: booking.check_in,
        checkOut: booking.check_out,
        paidDays: booking.paid_days,
        nights: booking.nights,
        rooms: booking.rooms.map((room) => ({
            name: room.name,
            adults: room.adults,
            kids: room.kids,
            additionalHeads: room.additional_heads,
            additionalHeadTotal: Number(room.additional_head_total),
            lineTotal: Number(room.line_total),
        })),
        addOns: (booking.add_ons ?? []).map((addOn) => ({
            name: addOn.name,
            unitPrice: Number(addOn.unit_price),
            quantity: addOn.quantity,
            lineTotal: Number(addOn.line_total),
        })),
        total: Number(booking.total),
        canCancel: payment.status === 'pending' && !payment.is_expired,
    }
}

const Payment = () => {
    const navigate = useNavigate()
    const location = useLocation()
    const { reference } = useParams<{ reference: string }>()
    const { user, loading: authLoading } = useAuth()
    const accessToken = useMemo(
        () => new URLSearchParams(location.search).get('access_token')?.trim() ?? '',
        [location.search],
    )

    const [view, setView] = useState<PaymentViewModel | null>(null)
    const [booking, setBooking] = useState<Booking | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [cancelling, setCancelling] = useState(false)
    const [cancelOpen, setCancelOpen] = useState(false)
    const [cancelError, setCancelError] = useState('')

    const applyPublicStatus = useCallback((data: PaymentPublicStatus) => {
        const bookingData = data.booking
        if (!bookingData) return

        setView({
            status: paymentViewStatus(data.status, bookingData.status, data.is_expired),
            guestName: bookingData.contact.name,
            email: bookingData.contact.email,
            phoneNumber: bookingData.contact.phone ?? '',
            bookingId: bookingData.reference,
            qrValue: data.qr_url,
            checkIn: bookingData.check_in,
            checkOut: bookingData.check_out,
            paidDays: bookingData.paid_days,
            nights: bookingData.nights,
            rooms: bookingData.rooms.map((room) => ({
                name: room.name,
                adults: room.adults,
                kids: room.kids,
                additionalHeads: room.additional_heads,
                additionalHeadTotal: Number(room.additional_head_total),
                lineTotal: Number(room.line_total),
            })),
            addOns: bookingData.add_ons.map((addOn) => ({
                name: addOn.name,
                unitPrice: Number(addOn.unit_price),
                quantity: addOn.quantity,
                lineTotal: Number(addOn.line_total),
            })),
            total: Number(bookingData.total),
            canCancel: false,
        })
    }, [])

    const load = useCallback(async () => {
        if (!reference) throw new Error('Missing booking reference.')

        if (accessToken) {
            const { data } = await getPublicPaymentStatus(reference, accessToken)
            applyPublicStatus(data.data)
            return data.data
        }

        const response = await getBooking(reference)
        setBooking(response.data.data)
        setView(bookingToView(response.data.data))
        return response.data.data
    }, [accessToken, applyPublicStatus, reference])

    useEffect(() => {
        if (!reference || authLoading) return
        if (!accessToken && !user) return

        let active = true
        void (async () => {
            setLoading(true)
            setError('')
            try {
                await load()
            } catch (requestError: unknown) {
                if (!active) return
                setError(getApiErrorMessage(requestError, 'Unable to load this booking.'))
            } finally {
                if (active) setLoading(false)
            }
        })()

        return () => {
            active = false
        }
    }, [accessToken, authLoading, load, reference, user])

    const status = view?.status
    useEffect(() => {
        if (
            !reference ||
            !view ||
            status === 'success' ||
            status === 'expired' ||
            status === 'cancelled' ||
            status === 'refund_pending' ||
            status === 'refunded'
        ) {
            return
        }

        let active = true

        const poll = async () => {
            try {
                if (accessToken) {
                    const { data } = await getPublicPaymentStatus(reference, accessToken)
                    if (!active) return
                    applyPublicStatus(data.data)
                    return
                }

                const { data } = await getPaymentStatus(reference)
                if (!active) return
                setBooking((current) => {
                    if (!current || !current.payment) return current
                    return {
                        ...current,
                        status:
                            data.data.booking_status === 'cancelled' ||
                            data.data.status === 'cancelled'
                                ? 'cancelled'
                                : data.data.status === 'paid'
                                  ? 'confirmed'
                                  : data.data.status === 'expired'
                                    ? 'expired'
                                    : current.status,
                        confirmed_at:
                            data.data.status === 'paid' ? data.data.paid_at : current.confirmed_at,
                        payment: {
                            ...current.payment,
                            status: data.data.status,
                            paid_at: data.data.paid_at,
                            is_expired: data.data.is_expired,
                        },
                    }
                })
                setView((current) =>
                    current
                        ? {
                              ...current,
                              status: paymentViewStatus(
                                  data.data.status,
                                  data.data.booking_status,
                                  data.data.is_expired,
                              ),
                          }
                        : current,
                )
            } catch {
                // Transient polling errors should not interrupt the page.
            }
        }

        void poll()
        const timer = window.setInterval(() => { void poll() }, POLL_INTERVAL_MS)
        const handleVisibility = () => {
            if (document.visibilityState === 'visible') void poll()
        }
        document.addEventListener('visibilitychange', handleVisibility)

        return () => {
            active = false
            window.clearInterval(timer)
            document.removeEventListener('visibilitychange', handleVisibility)
        }
    }, [accessToken, applyPublicStatus, reference, status, view])

    const handleRefresh = async () => {
        try {
            setError('')
            await load()
        } catch (requestError) {
            setError(getApiErrorMessage(requestError, 'Unable to refresh the payment status.'))
        }
    }

    if (!reference) {
        return (
            <StateModal
                state="empty"
                title="Nothing to confirm"
                description="No booking reference was provided. Return to services to choose a stay."
                primaryLabel="Return to services"
                onPrimary={() => navigate('/services')}
            />
        )
    }

    if (authLoading || (loading && (accessToken || !!user))) {
        return (
            <main className="grid min-h-dvh place-items-center bg-slate-50 px-4 py-8 font-poppins">
                <p role="status" aria-live="polite" className="text-sm text-slate-600">
                    Loading your booking…
                </p>
            </main>
        )
    }

    if (!accessToken && !user) {
        return (
            <StateModal
                state="empty"
                title="Sign in to view this booking"
                description="This payment link was opened in a new tab. Sign in to continue, or open the booking from the confirmation link you scanned."
                primaryLabel="Sign in"
                onPrimary={() => navigate('/auth?mode=login', { state: { from: { pathname: `/payment/${reference}`, search: location.search } } })}
                secondaryLabel="Return to services"
                onSecondary={() => navigate('/services')}
            />
        )
    }

    if (!view) {
        return (
            <StateModal
                state={error ? 'error' : 'empty'}
                title={error ? 'Unable to load this booking' : 'Nothing to confirm'}
                description={error || 'This booking could not be found.'}
                primaryLabel="Return to services"
                onPrimary={() => navigate('/services')}
                secondaryLabel={error ? 'Try again' : undefined}
                onSecondary={error ? () => { void handleRefresh() } : undefined}
            />
        )
    }

    const handleCancel = async () => {
        if (!reference || !booking || !user) return

        setCancelling(true)
        setCancelError('')
        try {
            await cancelBooking(reference)
            navigate('/bookings', { replace: true })
        } catch (requestError) {
            setCancelError(
                getApiErrorMessage(requestError, 'Unable to cancel this booking.'),
            )
        } finally {
            setCancelling(false)
        }
    }

    return (
        <>
            <PaymentSuccessView
                status={view.status}
                guestName={view.guestName}
                email={view.email}
                phoneNumber={view.phoneNumber}
                bookingId={view.bookingId}
                qrValue={view.qrValue}
                returnUrl={`${window.location.origin}/payment/${view.bookingId}`}
                checkIn={view.checkIn}
                checkOut={view.checkOut}
                paidDays={view.paidDays}
                nights={view.nights}
                rooms={view.rooms}
                addOns={view.addOns}
                total={view.total}
                error={error}
                onConfirm={() => {
                    if (view.status === 'success') {
                        navigate(user ? '/services' : '/')
                    } else if (user) {
                        navigate(-1)
                    } else {
                        navigate('/')
                    }
                }}
                onRefresh={() => { void handleRefresh() }}
                onCancel={
                    view.canCancel && user
                        ? () => {
                              setCancelError('')
                              setCancelOpen(true)
                          }
                        : undefined
                }
                isCancelling={cancelling}
            />

            {cancelOpen && (
                <ConfirmDialog
                    title="Cancel this booking?"
                    description="The reservation is cancelled immediately and cannot be restored. Refund eligibility depends on your payment status and the cancellation policy."
                    confirmLabel="Cancel booking"
                    loadingLabel="Cancelling…"
                    loading={cancelling}
                    error={cancelError}
                    summary={[
                        {
                            label: 'Reference',
                            value: view.bookingId,
                            mono: true,
                        },
                        {
                            label: 'Check-in',
                            value: view.checkIn,
                        },
                        {
                            label: 'Total',
                            value: money(view.total),
                            mono: true,
                        },
                    ]}
                    onCancel={() => {
                        if (!cancelling) {
                            setCancelOpen(false)
                            setCancelError('')
                        }
                    }}
                    onConfirm={() => void handleCancel()}
                />
            )}
        </>
    )
}

export default Payment
