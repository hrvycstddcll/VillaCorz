import { useMemo } from 'react'
import { ArrowLeft, ArrowUpRight, Clock3, RefreshCw } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { money } from '../../../lib/format'
import { formatPaidDays, formatStayDateTime } from '../../../lib/stayDateTime'

type PaymentViewStatus = 'pending' | 'success' | 'expired' | 'cancelled'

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
    rooms: Array<{ name: string; adults: number; kids: number }>
    total: number
    error?: string
    onConfirm: () => void
    onRefresh: () => void
    onCancel?: () => void
    isCancelling?: boolean
    embedded?: boolean
    hideDetails?: boolean
}

function formatReceiptDate(value: string) {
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
    total,
    error,
    onConfirm,
    onRefresh,
    onCancel,
    isCancelling = false,
    embedded = false,
    hideDetails = false,
}: PaymentSuccessViewProps) {
    const guestCount = rooms.reduce(
        (sum, room) => sum + room.adults + room.kids,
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
    const compact = embedded && hideDetails

    const heading = isSuccessful
        ? 'Reservation confirmed'
        : isCancelled
          ? 'Reservation unavailable'
          : isExpired
            ? 'Payment QR expired'
            : 'Waiting for QR scan'

    const description = isSuccessful
        ? `Payment received. Confirmation sent to ${email || 'your email'}.`
        : isCancelled
          ? 'Another guest confirmed these dates before you did. You were not charged. Go back and choose different dates.'
          : isExpired
            ? 'This payment link has expired. Go back and create a new booking to get a fresh QR code.'
            : 'Scan the QR code with your phone to confirm this reservation. Your dates are reserved after confirmation.'

    const Root = embedded ? 'div' : 'main'
    const accommodation =
        rooms.map((room) => room.name).join(', ') || 'No room selected'
    const stayDetails = `${stayLabel} · ${roomCount} room${roomCount === 1 ? '' : 's'} · ${guestCount} guest${guestCount === 1 ? '' : 's'}`

    return (
        <Root
            className={
                embedded
                    ? 'font-poppins'
                    : 'min-h-dvh bg-slate-50 px-4 py-6 font-poppins sm:px-6 sm:py-8'
            }
        >
            <div className={embedded ? 'w-full' : 'mx-auto w-full max-w-5xl'}>
                {error && (
                    <p
                        role="alert"
                        className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm leading-5 text-rose-800"
                    >
                        {error}
                    </p>
                )}
                {!embedded && (
                    <nav aria-label="Booking progress" className="mb-5">
                        <ol className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
                            <li>Reservation</li>
                            <li aria-hidden="true">/</li>
                            <li aria-current="step" className="text-[#006dfc]">
                                Payment
                            </li>
                        </ol>
                    </nav>
                )}

                {isSuccessful ? (
                    <>
                        <section
                            aria-labelledby="payment-success-title"
                            aria-live="polite"
                            aria-atomic="true"
                            className="overflow-hidden rounded-3xl border border-[#dbeafe] bg-white shadow-[0_16px_40px_rgba(15,23,42,0.08)]"
                        >
                            <div className="flex flex-col md:flex-row">
                                {/* Left main section */}
                                <div className="relative min-w-0 flex-1 bg-white md:w-[70%]">
                                    <div className="bg-gradient-to-r from-[#0b4fd6] via-[#006dfc] to-[#1d8fff] px-5 py-4 text-white sm:px-6">
                                        <div className="flex flex-wrap items-center justify-between gap-3">
                                            <div className="min-w-0">
                                                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-blue-100/90">
                                                    Villa Corz · Booking Update
                                                </p>
                                            </div>
                                            <span className="inline-flex shrink-0 items-center rounded-full bg-white/95 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#006dfc] shadow-sm">
                                                Confirmed
                                            </span>
                                        </div>
                                    </div>

                                    <div className="relative px-5 py-5 sm:px-6 sm:py-6">
                                        <div
                                            aria-hidden="true"
                                            className="pointer-events-none absolute right-4 top-10 select-none text-5xl font-black tracking-[0.2em] text-[#006dfc]/[0.07] sm:right-8 sm:top-12 sm:text-6xl"
                                            style={{ transform: 'rotate(-18deg)' }}
                                        >
                                            PAID
                                        </div>

                                        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#006dfc]">
                                            Official Reservation Pass
                                        </p>
                                        <h1
                                            id="payment-success-title"
                                            className="mt-2 text-2xl font-semibold leading-tight text-slate-900 sm:text-3xl"
                                        >
                                            Reservation Confirmed
                                        </h1>
                                        <p className="mt-2 text-sm leading-6 text-slate-600">
                                            {description}
                                        </p>

                                        <dl className="mt-6 grid gap-4 sm:grid-cols-3">
                                            <TicketField
                                                label="Check-in"
                                                value={formatReceiptDate(checkIn)}
                                            />
                                            <TicketField
                                                label="Check-out"
                                                value={formatReceiptDate(checkOut)}
                                            />
                                            <TicketField
                                                label="Accommodation"
                                                value={accommodation}
                                            />
                                        </dl>

                                        <div className="my-5 border-t border-dashed border-slate-200" />

                                        <dl className="grid gap-4 sm:grid-cols-3">
                                            <TicketField
                                                label="Guest name"
                                                value={guestName || 'Guest'}
                                            />
                                            <TicketField
                                                label="Phone number"
                                                value={phoneNumber || 'Not provided'}
                                            />
                                            <TicketField
                                                label="Stay details"
                                                value={stayDetails}
                                            />
                                        </dl>

                                        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                                            <div
                                                aria-hidden="true"
                                                className="flex items-end gap-[2px] text-slate-300"
                                            >
                                                {[2, 5, 3, 6, 2, 4, 6, 3, 5, 2, 6, 4, 3, 5, 2, 4].map(
                                                    (h, i) => (
                                                        <span
                                                            key={i}
                                                            className="w-[2px] rounded-sm bg-current"
                                                            style={{ height: `${h * 3}px` }}
                                                        />
                                                    ),
                                                )}
                                            </div>
                                            <p className="text-sm font-medium text-slate-600">
                                                Total Amount:{' '}
                                                <span className="text-base font-bold tabular-nums text-[#006dfc]">
                                                    {money(total)}
                                                </span>
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                {/* Perforation */}
                                <div
                                    aria-hidden="true"
                                    className="relative hidden w-0 md:block"
                                >
                                    <div className="absolute inset-y-0 left-0 border-l-2 border-dashed border-[#bfdbfe]" />
                                    <div className={`absolute -left-3 -top-3 size-6 rounded-full shadow-[inset_0_-1px_2px_rgba(15,23,42,0.08)] ${embedded ? 'bg-white' : 'bg-slate-50'}`} />
                                    <div className={`absolute -bottom-3 -left-3 size-6 rounded-full shadow-[inset_0_1px_2px_rgba(15,23,42,0.08)] ${embedded ? 'bg-white' : 'bg-slate-50'}`} />
                                </div>
                                <div
                                    aria-hidden="true"
                                    className="relative h-0 md:hidden"
                                >
                                    <div className="absolute inset-x-0 top-0 border-t-2 border-dashed border-[#bfdbfe]" />
                                    <div className={`absolute -left-3 -top-3 size-6 rounded-full shadow-[inset_-1px_0_2px_rgba(15,23,42,0.08)] ${embedded ? 'bg-white' : 'bg-slate-50'}`} />
                                    <div className={`absolute -right-3 -top-3 size-6 rounded-full shadow-[inset_1px_0_2px_rgba(15,23,42,0.08)] ${embedded ? 'bg-white' : 'bg-slate-50'}`} />
                                </div>

                                {/* Right stub */}
                                <div className="flex min-w-0 flex-col items-center justify-between bg-[#EFF6FF] px-5 py-6 text-center sm:px-6 md:w-[30%]">
                                    <div>
                                        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#006dfc]">
                                            Scan at check-in
                                        </p>
                                    </div>

                                    <div className="my-5 grid place-items-center rounded-2xl border border-[#bfdbfe] bg-white p-3 shadow-sm">
                                        <QRCodeSVG
                                            aria-label="Scannable Villa Corz booking QR code"
                                            className="size-[148px] max-w-full sm:size-[160px]"
                                            value={confirmationUrl}
                                            size={160}
                                            level="Q"
                                            marginSize={2}
                                        />
                                    </div>

                                    <div className="w-full">
                                        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                            Booking reference
                                        </p>
                                        <p className="mt-1 break-words font-mono text-sm font-semibold text-slate-800 [overflow-wrap:anywhere]">
                                            {bookingId}
                                        </p>
                                        <span className="mt-4 inline-flex items-center rounded-full bg-[#dbeafe] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#0b4fd6]">
                                            Paid · {money(total)}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </section>

                        <button
                            type="button"
                            onClick={onConfirm}
                            className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#006dfc] px-4 text-sm font-semibold text-white shadow-[0_4px_12px_rgba(0,109,252,0.25)] transition-colors hover:bg-[#0057c9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc] sm:w-auto"
                        >
                            Return to services
                        </button>
                    </>
                ) : (
                    <>
                        <section
                            aria-labelledby="payment-success-title"
                            aria-live="polite"
                            aria-atomic="true"
                            className={`flex items-start rounded-2xl border border-[rgba(0,0,0,0.06)] bg-white shadow-[0_2px_10px_rgba(15,23,42,0.05)] ${
                                compact ? 'gap-3 p-3' : 'gap-4 p-4 sm:p-5'
                            }`}
                        >
                            <div
                                aria-hidden="true"
                                className={`grid shrink-0 place-items-center rounded-full ${
                                    compact ? 'size-10' : 'size-12'
                                } ${
                                    isExpired || isCancelled
                                        ? 'bg-rose-100 text-rose-700'
                                        : 'bg-amber-100 text-amber-700'
                                }`}
                            >
                                <Clock3 className={compact ? 'size-5' : 'size-6'} />
                            </div>
                            <div className="min-w-0">
                                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                    Villa Corz · Booking update
                                </p>
                                <h1
                                    id="payment-success-title"
                                    className={`mt-1 font-semibold leading-tight ${
                                        compact ? 'text-lg' : 'text-xl sm:text-2xl'
                                    } ${
                                        isExpired || isCancelled
                                            ? 'text-rose-800'
                                            : 'text-slate-800'
                                    }`}
                                >
                                    {heading}
                                </h1>
                                <p
                                    className={`text-slate-600 ${
                                        compact
                                            ? 'mt-1 text-xs leading-5'
                                            : 'mt-2 text-sm leading-6'
                                    }`}
                                >
                                    {description}
                                </p>
                            </div>
                        </section>

                        <div
                            className={`grid items-start ${
                                compact ? 'mt-3 gap-3' : 'mt-5 gap-5'
                            } ${
                                status === 'pending' && !hideDetails
                                    ? 'md:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]'
                                    : 'md:grid-cols-1'
                            }`}
                        >
                            {status === 'pending' && (
                                <section
                                    aria-labelledby="payment-qr-title"
                                    className={`flex min-w-0 flex-col items-center rounded-2xl border border-[rgba(0,0,0,0.06)] bg-white shadow-[0_2px_10px_rgba(15,23,42,0.05)] ${
                                        compact ? 'p-3' : 'p-4 sm:p-5'
                                    }`}
                                >
                                    <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                        Demo payment
                                    </p>
                                    <h2
                                        id="payment-qr-title"
                                        className={`mt-1 font-semibold text-slate-800 ${
                                            compact ? 'text-base' : 'text-lg'
                                        }`}
                                    >
                                        Scan to confirm
                                    </h2>
                                    <p
                                        className={`mt-1 text-center text-slate-600 ${
                                            compact
                                                ? 'text-xs leading-4'
                                                : 'text-sm leading-5'
                                        }`}
                                    >
                                        Scan this code, then complete confirmation on your phone.
                                    </p>
                                    <div
                                        className={`grid w-full place-items-center rounded-xl border border-[rgba(0,0,0,0.06)] bg-white ${
                                            compact ? 'my-3 p-3' : 'my-5 p-4'
                                        }`}
                                    >
                                        <QRCodeSVG
                                            aria-label="Scannable Villa Corz demo payment confirmation QR code"
                                            className={
                                                compact
                                                    ? 'size-[168px] max-w-full'
                                                    : 'size-52 max-w-full sm:size-56'
                                            }
                                            value={confirmationUrl}
                                            size={compact ? 168 : 224}
                                            level="Q"
                                            marginSize={4}
                                        />
                                    </div>
                                    <a
                                        href={confirmationUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className={`inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#006dfc] px-4 font-semibold text-white transition-colors hover:bg-[#0057c9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc] ${
                                            compact ? 'min-h-10 text-[13px]' : 'min-h-11 text-sm'
                                        }`}
                                    >
                                        Open confirmation link
                                        <ArrowUpRight className="size-4" aria-hidden="true" />
                                    </a>

                                    <button
                                        type="button"
                                        onClick={onRefresh}
                                        className={`mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[rgba(0,0,0,0.08)] bg-white px-4 font-semibold text-slate-700 transition hover:border-[#006dfc]/40 hover:text-[#006dfc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc] ${
                                            compact ? 'min-h-10 text-[13px]' : 'mt-3 min-h-11 text-sm'
                                        }`}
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
                                            className={`mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 font-semibold text-rose-700 transition hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc] disabled:cursor-not-allowed disabled:opacity-60 ${
                                                compact ? 'min-h-10 text-[13px]' : 'mt-3 min-h-11 text-sm'
                                            }`}
                                        >
                                            {isCancelling ? 'Cancelling…' : 'Cancel booking'}
                                        </button>
                                    )}

                                    {!compact && (
                                        <p className="mt-4 w-full rounded-xl border border-[rgba(0,0,0,0.06)] bg-slate-50 px-4 py-3 text-xs leading-5 text-slate-600">
                                            Demo only: no real payment is processed. Complete confirmation on the linked page.
                                        </p>
                                    )}
                                </section>
                            )}

                            {!hideDetails && (
                                <section
                                    aria-labelledby="receipt-title"
                                    className="min-w-0 rounded-2xl border border-[rgba(0,0,0,0.06)] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.05)] sm:p-5"
                                >
                                    <h2
                                        id="receipt-title"
                                        className="text-lg font-semibold text-slate-800"
                                    >
                                        Reservation details
                                    </h2>
                                    <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
                                        <ReceiptField label="Guest name" value={guestName || 'Guest'} />
                                        <ReceiptField label="Email" value={email || 'Not provided'} />
                                        <ReceiptField
                                            label="Phone number"
                                            value={phoneNumber || 'Not provided'}
                                        />
                                        <ReceiptField
                                            label="Check-in"
                                            value={formatReceiptDate(checkIn)}
                                        />
                                        <ReceiptField
                                            label="Check-out"
                                            value={formatReceiptDate(checkOut)}
                                        />
                                        <ReceiptField
                                            label="Accommodation"
                                            value={accommodation}
                                        />
                                        <ReceiptField
                                            label="Stay"
                                            value={stayDetails}
                                        />
                                    </dl>
                                    <p className="mt-5 border-t border-slate-100 pt-4 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                        Booking reference
                                        <strong className="mt-1 block break-words font-medium text-slate-700 [overflow-wrap:anywhere]">
                                            {bookingId}
                                        </strong>
                                    </p>
                                    <div className="mt-5 flex items-center justify-between gap-4 border-t border-slate-100 pt-4">
                                        <span className="text-sm font-medium text-slate-600">
                                            Total amount
                                        </span>
                                        <strong className="text-xl font-semibold tabular-nums text-[#006dfc]">
                                            {money(total)}
                                        </strong>
                                    </div>
                                </section>
                            )}
                        </div>

                        <button
                            type="button"
                            onClick={onConfirm}
                            className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc] ${
                                compact ? 'mt-3 min-h-10 text-[13px]' : 'mt-6 min-h-12 text-sm sm:w-auto'
                            } border border-[rgba(0,0,0,0.08)] bg-white text-slate-700 hover:border-[#006dfc]/40 hover:text-[#006dfc]`}
                        >
                            <ArrowLeft aria-hidden="true" className="size-4" />
                            Back to booking
                        </button>
                    </>
                )}
            </div>
        </Root>
    )
}

function ReceiptField({ label, value }: { label: string; value: string }) {
    return (
        <div className="min-w-0">
            <dt className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                {label}
            </dt>
            <dd className="mt-1 break-words text-sm font-medium leading-5 text-slate-800 [overflow-wrap:anywhere]">
                {value}
            </dd>
        </div>
    )
}

function TicketField({ label, value }: { label: string; value: string }) {
    return (
        <div className="min-w-0">
            <dt className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                {label}
            </dt>
            <dd className="mt-1.5 break-words text-sm font-semibold leading-5 text-slate-900 [overflow-wrap:anywhere]">
                {value}
            </dd>
        </div>
    )
}

export default PaymentSuccessView
