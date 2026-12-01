import { Trash2, UserRound } from 'lucide-react'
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
            <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.06)] sm:p-5">
                <h2 className="font-jakarta text-base font-bold tracking-[-0.01em] text-slate-950 sm:text-lg">
                    Booking Details
                </h2>

                <div className="mt-3 divide-y divide-gray-200">
                    {pricedRooms.map(({ room, stay, index, pricing }) => {
                        const guests = room.adults + room.kids
                        const roomRateTotal =
                            pricing.total - pricing.additionalHeadTotal

                        return (
                            <div key={`${stay.id}-${index}`} className="py-3 first:pt-0">
                                <div className="flex min-w-0 items-start gap-2">
                                    <div className="min-w-0 flex-1">
                                        <p className="break-words font-jakarta text-[13px] font-bold text-slate-950 sm:text-sm">
                                            {stay.title}
                                        </p>
                                        <p className="mt-0.5 font-jakarta text-xs leading-5 text-slate-600">
                                            {stay.category === 'exclusive'
                                                ? 'Whole villa'
                                                : 'Private room'}{' '}
                                            · {guests} guest{guests === 1 ? '' : 's'}
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => onRemove(stay)}
                                        aria-label={`Remove ${stay.title} from your booking`}
                                        className="grid size-9 shrink-0 place-items-center rounded-md text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc]"
                                    >
                                        <Trash2 className="size-4" aria-hidden="true" />
                                    </button>
                                </div>

                                <div className="mt-2 rounded-lg border border-gray-200 p-3">
                                    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
                                        <div className="min-w-0">
                                            <span className="block font-poppins text-[10px] uppercase tracking-[0.12em] text-slate-400">
                                                Check In
                                            </span>
                                            <strong className="block font-jakarta text-[11px] leading-tight text-slate-900 sm:text-xs">
                                                {formatStayDateTime(checkIn, {
                                                    month: 'short',
                                                    day: 'numeric',
                                                    hour: 'numeric',
                                                    minute: '2-digit',
                                                })}
                                            </strong>
                                        </div>

                                        <div
                                            className="flex items-center justify-center gap-1.5 sm:order-2"
                                            aria-label={`${getPaxRange(stay)} pax capacity`}
                                        >
                                            <strong className="font-jakarta text-xs font-bold tabular-nums text-slate-950">
                                                {getPaxRange(stay)}
                                            </strong>
                                            <UserRound
                                                className="size-4 fill-slate-950 text-slate-950"
                                                aria-hidden="true"
                                            />
                                        </div>

                                        <div className="min-w-0 text-left sm:text-right">
                                            <span className="block font-poppins text-[10px] uppercase tracking-[0.12em] text-slate-400">
                                                Check Out
                                            </span>
                                            <strong className="block font-jakarta text-[11px] leading-tight text-slate-900 sm:text-xs">
                                                {formatStayDateTime(checkOut, {
                                                    month: 'short',
                                                    day: 'numeric',
                                                    hour: 'numeric',
                                                    minute: '2-digit',
                                                })}
                                            </strong>
                                        </div>
                                    </div>
                                    <dl className="mt-3 space-y-2 border-t border-slate-200 pt-3 font-jakarta text-xs leading-5 sm:text-[13px]">
                                        <div className="flex items-start justify-between gap-3">
                                            <dt className="text-slate-600">
                                                Room rate · {paidDays} paid day{paidDays === 1 ? '' : 's'}
                                            </dt>
                                            <dd className="shrink-0 font-semibold tabular-nums text-slate-900">
                                                {money(roomRateTotal)}
                                            </dd>
                                        </div>
                                        {pricing.extraHeads > 0 && (
                                            <div className="flex items-start justify-between gap-3">
                                                <dt className="text-slate-600">
                                                    Additional guest fee · {pricing.extraHeads} guest{pricing.extraHeads === 1 ? '' : 's'}
                                                </dt>
                                                <dd className="shrink-0 font-semibold tabular-nums text-slate-900">
                                                    {money(pricing.additionalHeadTotal)}
                                                </dd>
                                            </div>
                                        )}
                                        <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-2">
                                            <dt className="font-semibold text-slate-800">
                                                Room subtotal
                                            </dt>
                                            <dd className="shrink-0 font-bold tabular-nums text-slate-950">
                                                {money(pricing.total)}
                                            </dd>
                                        </div>
                                    </dl>
                                </div>
                            </div>
                        )
                    })}
                </div>

                <section
                    aria-labelledby="booking-price-breakdown-heading"
                    className="mt-3 rounded-lg border border-blue-100 bg-blue-50/60 p-3"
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
                        <div className="flex items-center justify-between gap-3 border-t border-blue-100 pt-3">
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
