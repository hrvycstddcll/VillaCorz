import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { getApiErrorMessage } from '../../../lib/apiError'
import { money } from '../../../lib/format'
import { cancelBooking, getBooking } from '../../../services/bookingService'
import { getPaymentStatus } from '../../../services/paymentService'
import type { Booking } from '../../../services/types'
import PaymentSuccessView from '../pages/PaymentSuccessView'
import ConfirmDialog from '../offers/ConfirmDialog'
import StateModal from '../ui/ModalComponents/StateModal'

const POLL_INTERVAL_MS = 2500

type PaymentViewModel = {
    status: 'pending' | 'success' | 'expired' | 'cancelled'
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

const bookingToView = (booking: Booking): PaymentViewModel | null => {
    const payment = booking.payment
    if (!payment) return null

    return {
        status:
            payment.status === 'paid'
                ? 'success'
                : payment.status === 'cancelled' || booking.status === 'cancelled'
                  ? 'cancelled'
                  : payment.status === 'expired' || payment.is_expired
                    ? 'expired'
                    : 'pending',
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

type BookingPaymentStepProps = {
    reference: string
    onDone: () => void
}

export default function BookingPaymentStep({
    reference,
    onDone,
}: BookingPaymentStepProps) {
    const [view, setView] = useState<PaymentViewModel | null>(null)
    const [booking, setBooking] = useState<Booking | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [cancelling, setCancelling] = useState(false)
    const [cancelOpen, setCancelOpen] = useState(false)
    const [cancelError, setCancelError] = useState('')

    const load = useCallback(async () => {
        const response = await getBooking(reference)
        setBooking(response.data.data)
        setView(bookingToView(response.data.data))
        return response.data.data
    }, [reference])

    useEffect(() => {
        let active = true
        void (async () => {
            setLoading(true)
            setError('')
            try {
                await load()
            } catch (requestError: unknown) {
                if (!active) return
                setError(
                    getApiErrorMessage(
                        requestError,
                        'Unable to load this booking.',
                    ),
                )
            } finally {
                if (active) setLoading(false)
            }
        })()

        return () => {
            active = false
        }
    }, [load])

    const status = view?.status
    useEffect(() => {
        if (
            !view ||
            status === 'success' ||
            status === 'expired' ||
            status === 'cancelled'
        ) {
            return
        }

        let active = true

        const poll = async () => {
            try {
                const { data } = await getPaymentStatus(reference)
                if (!active) return
                setBooking((current) => {
                    if (!current || !current.payment) return current
                    return {
                        ...current,
                        status:
                            data.data.status === 'paid'
                                ? 'confirmed'
                                : data.data.status === 'expired'
                                  ? 'expired'
                                  : data.data.status === 'cancelled'
                                    ? 'cancelled'
                                    : current.status,
                        confirmed_at:
                            data.data.status === 'paid'
                                ? data.data.paid_at
                                : current.confirmed_at,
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
                              status:
                                  data.data.status === 'paid'
                                      ? 'success'
                                      : data.data.status === 'cancelled'
                                        ? 'cancelled'
                                        : data.data.status === 'expired' ||
                                            data.data.is_expired
                                          ? 'expired'
                                          : 'pending',
                          }
                        : current,
                )
            } catch {
                // Transient polling errors should not interrupt the page.
            }
        }

        void poll()
        const timer = window.setInterval(() => {
            void poll()
        }, POLL_INTERVAL_MS)
        const handleVisibility = () => {
            if (document.visibilityState === 'visible') void poll()
        }
        document.addEventListener('visibilitychange', handleVisibility)

        return () => {
            active = false
            window.clearInterval(timer)
            document.removeEventListener('visibilitychange', handleVisibility)
        }
    }, [reference, status, view])

    const handleCancel = async () => {
        if (!booking) return

        setCancelling(true)
        setCancelError('')
        try {
            await cancelBooking(reference)
            onDone()
        } catch (requestError) {
            setCancelError(
                getApiErrorMessage(
                    requestError,
                    'Unable to cancel this booking.',
                ),
            )
        } finally {
            setCancelling(false)
        }
    }

    const handleRefresh = async () => {
        try {
            setError('')
            await load()
        } catch (requestError) {
            setError(
                getApiErrorMessage(
                    requestError,
                    'Unable to refresh the payment status.',
                ),
            )
        }
    }

    let content: ReactNode
    if (loading) {
        content = (
            <p
                role="status"
                aria-live="polite"
                className="px-4 py-12 text-center font-poppins text-sm text-slate-600"
            >
                Loading your payment QR…
            </p>
        )
    } else if (!view) {
        content = (
            <StateModal
                state="error"
                title="Unable to load this booking"
                description={error || 'This booking could not be found.'}
                primaryLabel="Return to services"
                onPrimary={onDone}
                secondaryLabel="Try again"
                onSecondary={() => {
                    void handleRefresh()
                }}
            />
        )
    } else {
        content = (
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
                onConfirm={onDone}
                onRefresh={() => {
                    void handleRefresh()
                }}
                onCancel={
                    view.canCancel
                        ? () => {
                              setCancelError('')
                              setCancelOpen(true)
                          }
                        : undefined
                }
                isCancelling={cancelling}
            />
        )
    }

    const isSuccess = view?.status === 'success'

    const cancelDialog = cancelOpen && view && (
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
    )

    if (isSuccess) {
        return (
            <>
                <div className="mx-auto w-full max-w-5xl">{content}</div>
                {cancelDialog}
            </>
        )
    }

    return (
        <>
            <div className="mx-auto w-full max-w-md rounded-3xl bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)] sm:p-5">
                {content}
            </div>
            {cancelDialog}
        </>
    )
}
