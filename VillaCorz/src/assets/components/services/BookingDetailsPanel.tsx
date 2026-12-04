import { CalendarDays, Trash2, UsersRound } from 'lucide-react'
import { money } from '../../../lib/format'
import { getReservationPrice } from '../../../lib/reservation'
import { formatStayDateTime } from '../../../lib/stayDateTime'
import type { SelectedAddOn } from '../../../services/types'
import type { RoomGuests } from '../ui/InteractiveComponents/ServicesFooter'
import { getPaxRange, type Stay } from './shared'

type AssignedRoom = { room: RoomGuests; stay: Stay; index: number }

export type BookingDetailsPanelProps = {
    assignedRooms: AssignedRoom[]
    checkIn: string
    checkOut: string
    paidDays: number
    addOns: SelectedAddOn[]
    onRemove: (stay: Stay) => void
}

const BookingDetailsPanel = ({
    assignedRooms,
    checkIn,
    checkOut,
    paidDays,
    addOns,
    onRemove,
}: BookingDetailsPanelProps) => {
    const pricedRooms = assignedRooms.map(({ room, stay, index }) => ({
        room,
        stay,
        index,
        pricing: getReservationPrice(
            stay,
            checkIn,
            paidDays,
            room.adults + room.kids,
        ),
    }))
    const guestCount = pricedRooms.reduce(
        (sum, { room }) => sum + room.adults + room.kids,
        0,
    )
    const additionalGuestCount = pricedRooms.reduce(
        (sum, { pricing }) => sum + pricing.extraHeads,
        0,
    )
    const roomsTotal = pricedRooms.reduce(
        (sum, { pricing }) => sum + pricing.total,
        0,
    )
    const addOnsTotal = addOns.reduce(
        (sum, addOn) => sum + addOn.price * addOn.quantity,
        0,
    )
    const total = roomsTotal + addOnsTotal

    return (
        <aside className="min-w-0 self-start">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)] sm:p-5">
                <header>
                    <h2 className="font-jakarta text-base font-bold tracking-[-0.01em] text-slate-950 sm:text-lg">
                        Your stay
                    </h2>
                    <p className="mt-1 font-jakarta text-xs leading-5 text-slate-500">
                        {pricedRooms.length} room{pricedRooms.length === 1 ? '' : 's'} · {guestCount} guest{guestCount === 1 ? '' : 's'}
                    </p>
                </header>

                <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3">
                    <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-jakarta text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                            <CalendarDays className="size-3.5 text-[#006dfc]" aria-hidden="true" />
                            Check in
                        </div>
                        <p className="mt-1 font-jakarta text-xs font-semibold leading-5 text-slate-900">
                            {formatStayDateTime(checkIn, {
                                month: 'short',
                                day: 'numeric',
                                hour: 'numeric',
                                minute: '2-digit',
                            })}
                        </p>
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-jakarta text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                            <CalendarDays className="size-3.5 text-[#006dfc]" aria-hidden="true" />
                            Check out
                        </div>
                        <p className="mt-1 font-jakarta text-xs font-semibold leading-5 text-slate-900">
                            {formatStayDateTime(checkOut, {
                                month: 'short',
                                day: 'numeric',
                                hour: 'numeric',
                                minute: '2-digit',
                            })}
                        </p>
                    </div>
                </div>

                <div className="mt-3 divide-y divide-slate-100">
                    {pricedRooms.map(({ room, stay, index, pricing }) => {
                        const guests = room.adults + room.kids
                        const roomRateTotal =
                            pricing.total - pricing.additionalHeadTotal

                        return (
                            <div key={`${stay.id}-${index}`} className="py-3 first:pt-1">
                                <div className="flex min-w-0 items-start gap-2">
                                    <div className="min-w-0 flex-1">
                                        <p className="break-words font-jakarta text-sm font-bold text-slate-950">
                                            {stay.title}
                                        </p>
                                        <p className="mt-0.5 font-jakarta text-xs leading-5 text-slate-500">
                                            {stay.category === 'exclusive'
                                                ? 'Whole villa'
                                                : 'Private room'}{' '}
                                            · {guests} guest{guests === 1 ? '' : 's'} · {paidDays} paid day{paidDays === 1 ? '' : 's'}
                                        </p>
                                        <p className="mt-1 inline-flex items-center gap-1 font-jakarta text-[11px] text-slate-500">
                                            <UsersRound className="size-3.5" aria-hidden="true" />
                                            Capacity {getPaxRange(stay)}
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => onRemove(stay)}
                                        aria-label={`Remove ${stay.title} from your booking`}
                                        className="grid size-11 shrink-0 place-items-center rounded-lg text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc]"
                                    >
                                        <Trash2 className="size-4" aria-hidden="true" />
                                    </button>
                                </div>

                                <dl className="mt-2 space-y-1.5 font-jakarta text-xs leading-5">
                                    <div className="flex items-center justify-between gap-3">
                                        <dt className="text-slate-500">Room rate</dt>
                                        <dd className="shrink-0 font-medium tabular-nums text-slate-700">
                                            {money(roomRateTotal)}
                                        </dd>
                                    </div>
                                    {pricing.extraHeads > 0 && (
                                        <div className="flex items-center justify-between gap-3">
                                            <dt className="text-slate-500">
                                                Additional guest fee · {pricing.extraHeads} guest{pricing.extraHeads === 1 ? '' : 's'}
                                            </dt>
                                            <dd className="shrink-0 font-medium tabular-nums text-slate-700">
                                                {money(pricing.additionalHeadTotal)}
                                            </dd>
                                        </div>
                                    )}
                                    <div className="flex items-center justify-between gap-3 pt-1 font-semibold">
                                        <dt className="text-slate-700">Room subtotal</dt>
                                        <dd className="shrink-0 tabular-nums text-slate-900">
                                            {money(pricing.total)}
                                        </dd>
                                    </div>
                                </dl>
                            </div>
                        )
                    })}
                </div>

                <section
                    aria-labelledby="booking-price-breakdown-heading"
                    className="mt-2 border-t border-slate-200 pt-4"
                    aria-live="polite"
                >
                    <h3
                        id="booking-price-breakdown-heading"
                        className="font-jakarta text-sm font-bold tracking-[-0.01em] text-slate-950"
                    >
                        Price breakdown
                    </h3>
                    <p className="mt-1 font-jakarta text-xs leading-5 text-slate-600">
                        {guestCount} guest{guestCount === 1 ? '' : 's'} total
                        {additionalGuestCount > 0
                            ? ` · ${additionalGuestCount} additional guest${additionalGuestCount === 1 ? '' : 's'} charged`
                            : ' · no additional guest fees'}
                    </p>
                    <dl className="mt-3 space-y-2 font-jakarta text-xs leading-5 sm:text-[13px]">
                        <div className="flex items-center justify-between gap-3">
                            <dt className="text-slate-600">
                                Room charges ({pricedRooms.length})
                            </dt>
                            <dd className="font-semibold tabular-nums text-slate-900">
                                {money(roomsTotal)}
                            </dd>
                        </div>
                        {addOns.length === 0 ? (
                            <p className="text-slate-500">No activities added.</p>
                        ) : (
                            addOns.map((addOn) => (
                                <div
                                    key={addOn.activity_id}
                                    className="flex items-start justify-between gap-3"
                                >
                                    <dt className="min-w-0 text-slate-600">
                                        <span className="block font-medium text-slate-800">
                                            {addOn.name}
                                        </span>
                                        {addOn.quantity} participant{addOn.quantity === 1 ? '' : 's'} × {money(addOn.price)}
                                    </dt>
                                    <dd className="shrink-0 font-semibold tabular-nums text-slate-900">
                                        {money(addOn.price * addOn.quantity)}
                                    </dd>
                                </div>
                            ))
                        )}
                        <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-3">
                            <dt className="font-bold text-slate-950">Total</dt>
                            <dd className="font-jakarta text-lg font-bold tabular-nums text-[#006dfc]">
                                {money(total)}
                            </dd>
                        </div>
                    </dl>
                </section>
            </div>
        </aside>
    )
}

export default BookingDetailsPanel
