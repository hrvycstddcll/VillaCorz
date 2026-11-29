import { CalendarDays, CheckCircle2, MapPin, UsersRound } from 'lucide-react'
import { money } from '../../../lib/format'
import {
    formatPaidDays,
    formatStayDateTime,
} from '../../../lib/stayDateTime'
import type { RoomGuests } from '../ui/InteractiveComponents/ServicesFooter'
import type { SelectedAddOn } from '../../../services/types'
import type { Stay } from './shared'
import type { GuestDetails } from './GuestDetailsStep'

const wholeVilla =
    'https://res.cloudinary.com/ql4hruc3/image/upload/v1795364279/villacorz/ui/src/assets/images/wholevilla.png'

type ConfirmationStepProps = {
    checkIn: string
    checkOut: string
    paidDays: number
    assignedRooms: Array<{ room: RoomGuests; stay: Stay; index: number }>
    addOns: SelectedAddOn[]
    guest: GuestDetails
    contactPhone: string
    roomTotal: number
    submitting: boolean
    submitError: string
    onConfirm: () => void
    onBack: () => void
}

const ConfirmationStep = ({
    checkIn,
    checkOut,
    paidDays,
    assignedRooms,
    addOns,
    guest,
    contactPhone,
    roomTotal,
    submitting,
    submitError,
    onConfirm,
    onBack,
}: ConfirmationStepProps) => {
    const addOnTotal = addOns.reduce(
        (total, item) => total + item.price * item.quantity,
        0,
    )
    const guestCount = assignedRooms.reduce(
        (total, { room }) => total + room.adults + room.kids,
        0,
    )

    return (
        <section aria-labelledby="confirmation-heading" className="min-w-0">
            <header className="mb-5">
                <h2
                    id="confirmation-heading"
                    className="font-jakarta text-lg font-bold tracking-[-0.02em] text-[#171717] sm:text-xl lg:text-2xl"
                >
                    Review your booking
                </h2>
                <p className="mt-1.5 font-poppins text-[13px] leading-relaxed text-slate-500 sm:text-sm lg:text-base">
                    Check everything below, then confirm to continue to payment.
                </p>
            </header>

            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,0.8fr)]">
                <div className="space-y-4">
                    <section className="rounded-2xl border border-slate-100 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)] sm:p-5">
                        <div className="flex items-center gap-2">
                            <CalendarDays className="size-4 text-[#006dfc]" aria-hidden="true" />
                            <h3 className="font-jakarta text-sm font-semibold text-slate-900 sm:text-base">
                                Dates
                            </h3>
                        </div>
                        <p className="mt-3 font-jakarta text-sm font-semibold text-slate-900 sm:text-base">
                            {formatStayDateTime(checkIn, {
                                month: 'short',
                                day: 'numeric',
                                hour: 'numeric',
                                minute: '2-digit',
                            })}
                            <span aria-hidden="true" className="px-2 text-slate-300">
                                →
                            </span>
                            {formatStayDateTime(checkOut, {
                                month: 'short',
                                day: 'numeric',
                                hour: 'numeric',
                                minute: '2-digit',
                            })}
                        </p>
                        <p className="mt-1 font-poppins text-[13px] text-slate-500 sm:text-sm">
                            {formatPaidDays(paidDays)} · {guestCount} guest{guestCount === 1 ? '' : 's'} ·
                            times in PHT
                        </p>
                    </section>

                    <section className="rounded-2xl border border-slate-100 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)] sm:p-5">
                        <div className="flex items-center gap-2">
                            <MapPin className="size-4 text-[#006dfc]" aria-hidden="true" />
                            <h3 className="font-jakarta text-sm font-semibold text-slate-900 sm:text-base">
                                Rooms ({assignedRooms.length})
                            </h3>
                        </div>
                        <ul className="mt-3 divide-y divide-slate-100">
                            {assignedRooms.map(({ room, stay, index }) => (
                                <li key={`${stay.id}-${index}`} className="flex items-center gap-3 py-3 first:pt-0">
                                    <img
                                        src={stay.image || wholeVilla}
                                        alt=""
                                        loading="lazy"
                                        className="size-14 shrink-0 rounded-lg object-cover ring-1 ring-inset ring-black/5"
                                    />
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate font-jakarta text-sm font-semibold text-slate-900">
                                            {stay.title}
                                        </p>
                                        <p className="mt-0.5 font-poppins text-[13px] text-slate-500">
                                            Room {index + 1} · {room.adults + room.kids} guest
                                            {room.adults + room.kids === 1 ? '' : 's'}
                                        </p>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </section>

                    <section className="rounded-2xl border border-slate-100 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)] sm:p-5">
                        <h3 className="font-jakarta text-sm font-semibold text-slate-900 sm:text-base">
                            Add-ons & activities ({addOns.length})
                        </h3>
                        {addOns.length === 0 ? (
                            <p className="mt-2 font-poppins text-[13px] text-slate-500 sm:text-sm">
                                No add-ons selected.
                            </p>
                        ) : (
                            <ul className="mt-3 divide-y divide-slate-100">
                                {addOns.map((item) => (
                                    <li
                                        key={item.activity_id}
                                        className="flex items-center gap-3 py-3 first:pt-0"
                                    >
                                        <img
                                            src={item.image_url || wholeVilla}
                                            alt=""
                                            loading="lazy"
                                            className="size-12 shrink-0 rounded-lg object-cover ring-1 ring-inset ring-black/5"
                                        />
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate font-jakarta text-sm font-semibold text-slate-900">
                                                {item.name}
                                            </p>
                                            <p className="mt-0.5 font-poppins text-[13px] text-slate-500">
                                                {item.quantity} participant
                                                {item.quantity === 1 ? '' : 's'} × {money(item.price)}
                                            </p>
                                        </div>
                                        <strong className="shrink-0 font-jakarta text-sm font-semibold tabular-nums text-slate-900">
                                            {money(item.price * item.quantity)}
                                        </strong>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>

                    <section className="rounded-2xl border border-slate-100 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)] sm:p-5">
                        <div className="flex items-center gap-2">
                            <UsersRound className="size-4 text-[#006dfc]" aria-hidden="true" />
                            <h3 className="font-jakarta text-sm font-semibold text-slate-900 sm:text-base">
                                Guest details
                            </h3>
                        </div>
                        <dl className="mt-3 grid gap-2 font-poppins text-[13px] text-slate-600 sm:grid-cols-2 sm:text-sm">
                            <div>
                                <dt className="text-slate-400">Name</dt>
                                <dd className="mt-0.5 font-medium text-slate-900">
                                    {guest.firstName} {guest.lastName}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-slate-400">Email</dt>
                                <dd className="mt-0.5 break-all font-medium text-slate-900">
                                    {guest.email}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-slate-400">Contact number</dt>
                                <dd className="mt-0.5 font-medium text-slate-900">
                                    +63{contactPhone}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-slate-400">Payment method</dt>
                                <dd className="mt-0.5 font-medium text-slate-900">
                                    {guest.paymentMethod}
                                </dd>
                            </div>
                        </dl>
                    </section>
                </div>

                <aside className="h-fit rounded-2xl border border-slate-100 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)] sm:p-5 lg:sticky lg:top-24">
                    <h3 className="font-jakarta text-sm font-semibold text-slate-900 sm:text-base">
                        Total calculation
                    </h3>
                    <dl className="mt-4 space-y-3 font-poppins text-[13px] sm:text-sm">
                        <div className="flex items-center justify-between gap-3">
                            <dt className="text-slate-500">Rooms ({assignedRooms.length})</dt>
                            <dd className="font-semibold tabular-nums text-slate-900">
                                {money(roomTotal)}
                            </dd>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                            <dt className="text-slate-500">Add-ons ({addOns.length})</dt>
                            <dd className="font-semibold tabular-nums text-slate-900">
                                {money(addOnTotal)}
                            </dd>
                        </div>
                        <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
                            <dt className="font-jakarta font-semibold text-slate-900">Total</dt>
                            <dd className="font-jakarta text-xl font-bold tabular-nums text-[#006dfc]">
                                {money(roomTotal + addOnTotal)}
                            </dd>
                        </div>
                    </dl>
                    <p className="mt-2 font-poppins text-[11px] leading-relaxed text-slate-400 sm:text-xs">
                        Final amount is confirmed by the server before payment.
                    </p>

                    {submitError && (
                        <p
                            role="alert"
                            className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-3 font-poppins text-[13px] leading-relaxed text-rose-800 sm:text-sm"
                        >
                            {submitError}
                        </p>
                    )}

                    <button
                        type="button"
                        disabled={submitting}
                        onClick={onConfirm}
                        className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#006dfc] px-4 font-poppins text-[13px] font-semibold text-white shadow-[0_4px_12px_rgba(8,117,249,0.3)] transition hover:bg-[#005bd4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc] disabled:cursor-wait disabled:bg-slate-400 disabled:shadow-none sm:text-sm"
                    >
                        {submitting ? 'Creating your booking…' : 'Confirm booking'}
                        {!submitting && <CheckCircle2 className="size-4" aria-hidden="true" />}
                    </button>
                    <button
                        type="button"
                        onClick={onBack}
                        className="mt-2 min-h-11 w-full rounded-lg border border-slate-200 bg-white px-4 font-poppins text-[13px] font-semibold text-slate-600 transition hover:border-[#006dfc]/40 hover:text-[#006dfc] sm:text-sm"
                    >
                        Back to guest details
                    </button>
                </aside>
            </div>
        </section>
    )
}

export default ConfirmationStep
