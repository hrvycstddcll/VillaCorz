import { useMemo } from 'react'
import { ArrowLeft, ArrowUpRight, Clock3, RefreshCw } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { money } from '../../../lib/format'
import { formatPaidDays, formatStayDateTime } from '../../../lib/stayDateTime'
import { stateMascots } from '../ui/ModalComponents/stateModalConfig'
import ReservationTicket from './ReservationTicket'

type PaymentViewStatus =
    | 'pending'
    | 'success'
    | 'expired'
    | 'cancelled'
    | 'refund_pending'
    | 'refunded'

type PaymentSuccessViewProps = {
    status: PaymentViewStatus
    guestName: string
    email: string
    phoneNumber: string
    bookingId: string
    qrValue: string
    returnUrl?: string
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
    error?: string
    onConfirm: () => void
    onRefresh: () => void
    onCancel?: () => void
    isCancelling?: boolean
}

function formatReservationDate(value: string) {
    return formatStayDateTime(value, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    })
}

function PaymentSuccessView({
    status,
    guestName,
    email,
    phoneNumber,
    bookingId,
    qrValue,
    returnUrl,
    checkIn,
    checkOut,
    paidDays,
    nights,
    rooms,
    addOns,
    total,
    error,
    onConfirm,
    onRefresh,
    onCancel,
    isCancelling = false,
}: PaymentSuccessViewProps) {
    const guestCount = rooms.reduce(
        (sum, room) => sum + room.adults + room.kids,
        0,
    )
    const additionalGuestCount = rooms.reduce(
        (sum, room) => sum + room.additionalHeads,
        0,
    )
    const confirmationUrl = useMemo(() => {
        const url = new URL(qrValue, window.location.origin)

        url.searchParams.set(
            'return_url',
            returnUrl ?? `${window.location.origin}/payment/${bookingId}`,
        )

        return url.toString()
    }, [bookingId, qrValue, returnUrl])
    const roomCount = rooms.length
    const stayLabel =
        paidDays != null
            ? formatPaidDays(paidDays)
            : `${nights ?? 1} night${(nights ?? 1) === 1 ? '' : 's'}`
    const isSuccessful = status === 'success'
    const isExpired = status === 'expired'
    const isCancelled = status === 'cancelled'
    const isRefundPending = status === 'refund_pending'
    const isRefunded = status === 'refunded'
    const statusMascot = isSuccessful
        ? stateMascots.success
        : isExpired
          ? stateMascots.interrupted
          : isCancelled || isRefundPending || isRefunded
            ? stateMascots.cancelled
            : null

    const heading = isSuccessful
        ? 'Reservation confirmed'
        : isRefundPending
          ? 'Refund in progress'
          : isRefunded
            ? 'Reservation refunded'
        : isCancelled
          ? 'Reservation unavailable'
          : isExpired
            ? 'Payment QR expired'
            : 'Waiting for QR scan'

    const description = isSuccessful
        ? `Payment received. Your confirmation email was sent to ${email || 'your email'}.`
        : isRefundPending
          ? 'A refund is being processed for this reservation. Its ticket is no longer valid.'
          : isRefunded
            ? 'This reservation has been refunded. Its ticket is no longer valid.'
        : isCancelled
          ? 'Another guest confirmed these dates before you did. You were not charged. Go back and choose different dates.'
          : isExpired
            ? 'This payment link has expired. Go back and create a new booking to get a fresh QR code.'
            : 'Scan the QR code with your phone to confirm this reservation. Your dates are reserved after confirmation.'

    return (
        <main className="min-h-dvh bg-slate-50 px-4 py-6 font-poppins sm:px-6 sm:py-8">
            <div className="mx-auto w-full max-w-6xl">
                <button
                    type="button"
                    onClick={onConfirm}
                    className={`mb-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc] ${
                        isSuccessful
                            ? 'bg-[#006dfc] text-white shadow-[0_4px_12px_rgba(0,109,252,0.2)] hover:bg-[#0057c9]'
                            : 'border border-slate-200 bg-white text-slate-700 shadow-sm hover:border-[#006dfc]/40 hover:text-[#006dfc]'
                    }`}
                >
                    {!isSuccessful && <ArrowLeft aria-hidden="true" className="size-4" />}
                    {isSuccessful ? 'Return to services' : 'Back to booking'}
                </button>
                {error && (
                    <p
                        role="alert"
                        className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 font-jakarta text-sm leading-6 text-rose-800"
                    >
                        {error}
                    </p>
                )}

                <section
                    aria-labelledby="payment-success-title"
                    aria-live="polite"
                    aria-atomic="true"
                    className={`flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)] sm:p-6 ${
                        isSuccessful
                            ? 'border-emerald-200'
                            : isExpired || isCancelled
                              ? 'border-rose-200'
                              : 'border-amber-200'
                    }`}
                >
                    {statusMascot ? (
                        <img
                            src={statusMascot}
                            alt=""
                            aria-hidden="true"
                            className="size-16 shrink-0 object-contain"
                            loading="lazy"
                            decoding="async"
                        />
                    ) : (
                        <div
                            aria-hidden="true"
                            className="grid size-12 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-700"
                        >
                            <Clock3 className="size-6" />
                        </div>
                    )}
                    <div className="min-w-0">
                        <p className="font-jakarta text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                            Villa Corz · Booking update
                        </p>
                        <h1
                            id="payment-success-title"
                            className={`mt-1 font-jakarta text-xl font-bold leading-tight tracking-[-0.02em] sm:text-2xl ${
                                isSuccessful
                                    ? 'text-emerald-800'
                                    : isExpired || isCancelled
                                      ? 'text-rose-800'
                                      : 'text-slate-800'
                            }`}
                        >
                            {heading}
                        </h1>
                        <p className="mt-2 font-jakarta text-sm leading-6 text-slate-700">
                            {description}
                        </p>
                    </div>
                </section>

                {isSuccessful && (
                    <ReservationTicket
                        bookingId={bookingId}
                        guestName={guestName}
                        checkIn={checkIn}
                        checkOut={checkOut}
                        accommodation={
                            rooms.map((room) => room.name).join(', ') ||
                            'Villa Corz stay'
                        }
                        amount={money(total)}
                    />
                )}

                <div
                    className={`mt-5 grid items-start gap-5 ${
                        status === 'pending'
                            ? 'md:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)]'
                            : 'md:grid-cols-1'
                    }`}
                >
                    {status === 'pending' && (
                        <section
                            aria-labelledby="payment-qr-title"
                            className="flex min-w-0 flex-col items-center rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_4px_16px_rgba(15,23,42,0.06)] sm:p-5"
                        >
                            <p className="font-jakarta text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                                Demo payment
                            </p>
                            <h2
                                id="payment-qr-title"
                                className="mt-1 font-jakarta text-lg font-bold tracking-[-0.01em] text-slate-900"
                            >
                                Scan to confirm
                            </h2>
                            <p className="mt-1 text-center font-jakarta text-sm leading-6 text-slate-600">
                                Scan this code, then complete confirmation on your phone.
                            </p>
                            <div className="my-5 grid w-full place-items-center rounded-xl border border-slate-200 bg-slate-50 p-4">
                                <QRCodeSVG
                                    aria-label="Scannable Villa Corz demo payment confirmation QR code"
                                    className="size-52 max-w-full sm:size-56"
                                    value={confirmationUrl}
                                    size={224}
                                    level="Q"
                                    marginSize={4}
                                />
                            </div>
                            <a
                                href={confirmationUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#006dfc] px-4 font-jakarta text-sm font-semibold text-white transition-colors hover:bg-[#0057c9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc]"
                            >
                                Open confirmation link
                                <ArrowUpRight className="size-4" aria-hidden="true" />
                            </a>

                            <button
                                type="button"
                                onClick={onRefresh}
                                className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 font-jakarta text-sm font-semibold text-slate-700 transition hover:border-[#006dfc]/40 hover:text-[#006dfc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc]"
                            >
                                <RefreshCw
                                    className="size-4"
                                    aria-hidden="true"
                                />
                                Check payment status
                            </button>

                            {onCancel && (
                                <button
                                    type="button"
                                    onClick={onCancel}
                                    disabled={isCancelling}
                                    className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 font-jakarta text-sm font-semibold text-rose-700 transition hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc] disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                    {isCancelling ? 'Cancelling…' : 'Cancel booking'}
                                </button>
                            )}

                            <p className="mt-4 w-full rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 font-jakarta text-sm leading-6 text-blue-900">
                                Demo only: no real payment is processed. Complete confirmation on the linked page.
                            </p>
                        </section>
                    )}

                    {status !== 'success' && (
                        <section
                            aria-labelledby="stay-overview-title"
                            className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 font-jakarta shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)] sm:p-6"
                        >
                            <h2
                                id="stay-overview-title"
                                className="text-lg font-bold leading-snug tracking-[-0.02em] text-slate-900 sm:text-xl"
                            >
                                Stay overview
                            </h2>
                            <p className="mt-1 break-words font-mono text-xs font-medium text-slate-500">
                                Reference · {bookingId}
                            </p>
                            <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
                                <StayField label="Check-in" value={formatReservationDate(checkIn)} />
                                <StayField label="Check-out" value={formatReservationDate(checkOut)} />
                                <StayField
                                    label="Accommodation"
                                    value={
                                        rooms.map((room) => room.name).join(', ') ||
                                        'No room selected'
                                    }
                                />
                                <StayField
                                    label="Stay"
                                    value={`${stayLabel} · ${roomCount} room${roomCount === 1 ? '' : 's'} · ${guestCount} guest${guestCount === 1 ? '' : 's'}`}
                                />
                                <StayField label="Guest name" value={guestName || 'Guest'} />
                                <StayField label="Email" value={email || 'Not provided'} />
                                <StayField
                                    label="Phone number"
                                    value={phoneNumber || 'Not provided'}
                                />
                            </dl>
                            <section
                                aria-labelledby="payment-price-breakdown-heading"
                                className="mt-6 border-t border-slate-200 pt-5"
                            >
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div>
                                        <h3
                                            id="payment-price-breakdown-heading"
                                            className="font-jakarta text-base font-bold tracking-[-0.01em] text-slate-900"
                                        >
                                            Price breakdown
                                        </h3>
                                        <p className="mt-1 font-jakarta text-xs leading-5 text-slate-600 sm:text-sm">
                                            {guestCount} guest{guestCount === 1 ? '' : 's'} total
                                            {additionalGuestCount > 0
                                                ? ` · ${additionalGuestCount} additional guest${additionalGuestCount === 1 ? '' : 's'} charged`
                                                : ' · no additional guest fees'}
                                        </p>
                                    </div>
                                </div>

                                <dl className="mt-4 space-y-3 font-jakarta text-sm leading-5">
                                    {rooms.map((room, index) => {
                                        const roomTotal = Math.max(
                                            0,
                                            room.lineTotal - room.additionalHeadTotal,
                                        )
                                        const roomGuests = room.adults + room.kids

                                        return (
                                            <div
                                                key={`${room.name}-${index}`}
                                                className="border-b border-slate-100 pb-3 last:border-0 last:pb-0"
                                            >
                                                <div className="flex items-start justify-between gap-3">
                                                    <dt className="font-semibold text-slate-900">
                                                        {room.name}
                                                        <span className="ml-1 font-normal text-slate-500">
                                                            · {roomGuests} guest{roomGuests === 1 ? '' : 's'}
                                                        </span>
                                                    </dt>
                                                </div>
                                                <div className="mt-2 space-y-1.5 text-xs leading-5 text-slate-600 sm:text-[13px]">
                                                    <div className="flex items-start justify-between gap-3">
                                                        <span>Room rate · {stayLabel}</span>
                                                        <span className="shrink-0 font-medium tabular-nums text-slate-800">
                                                            {money(roomTotal)}
                                                        </span>
                                                    </div>
                                                    {room.additionalHeads > 0 && (
                                                        <div className="flex items-start justify-between gap-3">
                                                            <span>
                                                                Additional guest fee · {room.additionalHeads} guest{room.additionalHeads === 1 ? '' : 's'}
                                                            </span>
                                                            <span className="shrink-0 font-medium tabular-nums text-slate-800">
                                                                {money(room.additionalHeadTotal)}
                                                            </span>
                                                        </div>
                                                    )}
                                                    <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-1.5 font-semibold text-slate-800">
                                                        <span>Room subtotal</span>
                                                        <span className="shrink-0 tabular-nums">
                                                            {money(room.lineTotal)}
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>
                                        )
                                    })}

                                    {addOns.length > 0 ? (
                                        addOns.map((addOn, index) => (
                                            <div
                                                key={`${addOn.name}-${index}`}
                                                className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 last:border-0 last:pb-0"
                                            >
                                                <dt className="min-w-0 text-slate-700">
                                                    <span className="block font-semibold text-slate-900">
                                                        {addOn.name}
                                                    </span>
                                                    <span className="mt-0.5 block text-xs leading-5 text-slate-600 sm:text-[13px]">
                                                        {addOn.quantity} participant{addOn.quantity === 1 ? '' : 's'} × {money(addOn.unitPrice)}
                                                    </span>
                                                </dt>
                                                <dd className="shrink-0 font-semibold tabular-nums text-slate-900">
                                                    {money(addOn.lineTotal)}
                                                </dd>
                                            </div>
                                        ))
                                    ) : (
                                        <p className="text-xs leading-5 text-slate-500 sm:text-[13px]">
                                            No activities added.
                                        </p>
                                    )}
                                </dl>
                            </section>
                            <div className="mt-5 flex items-center justify-between gap-4 border-t border-slate-200 pt-4">
                                <span className="font-jakarta text-sm font-semibold text-slate-700">
                                    Total amount
                                </span>
                                <strong className="font-jakarta text-xl font-bold tabular-nums text-[#006dfc] sm:text-2xl">
                                    {money(total)}
                                </strong>
                            </div>
                        </section>
                    )}
                </div>
            </div>
        </main>
    )
}

function StayField({ label, value }: { label: string; value: string }) {
    return (
        <div className="min-w-0">
            <dt className="font-jakarta text-[10px] font-semibold uppercase leading-4 tracking-[0.12em] text-slate-500">
                {label}
            </dt>
            <dd className="mt-1 break-words font-jakarta text-sm font-medium leading-6 text-slate-800 [overflow-wrap:anywhere]">
                {value}
            </dd>
        </div>
    )
}

export default PaymentSuccessView
