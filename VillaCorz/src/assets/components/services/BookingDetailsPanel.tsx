import { useContext, useMemo } from 'react'
import { Trash2, UserRound } from 'lucide-react'
import { money } from '../../../lib/format'
import { getReservationPrice } from '../../../lib/reservation'
import { formatStayDateTime } from '../../../lib/stayDateTime'
import { maskPhoneNumber } from '../../../lib/phoneNumber'
import { AuthContext } from '../../../services/AuthContextValue'
import type { RoomGuests } from '../ui/InteractiveComponents/ServicesFooter'
import PaymentMethodPicker from './PaymentMethodPicker'
import type { GuestDetails } from './GuestDetailsStep'
import { getPaxRange, type Stay } from './shared'

type AssignedRoom = { room: RoomGuests; stay: Stay; index: number }

type BookingDetailsPanelProps = {
    assignedRooms: AssignedRoom[]
    checkIn: string
    checkOut: string
    paidDays: number
    total: number
    guest: GuestDetails
    onPaymentChange: (method: string) => void
    onRemove: (stay: Stay) => void
    onBackToRooms: () => void
}

const BookingDetailsPanel = ({
    assignedRooms,
    checkIn,
    checkOut,
    paidDays,
    total,
    guest,
    onPaymentChange,
    onRemove,
    onBackToRooms,
}: BookingDetailsPanelProps) => {
    const auth = useContext(AuthContext)
    const user = auth?.user ?? null
    const savedNumbers = useMemo(() => user?.phone_numbers ?? [], [user])

    const selectedSavedNumber =
        guest.phoneChoice !== 'new'
            ? savedNumbers.find((phone) => String(phone.id) === guest.phoneChoice)
            : undefined
    const linkedNumber =
        selectedSavedNumber ??
        savedNumbers.find((phone) => phone.is_primary) ??
        savedNumbers[0]
    const paymentDetail = linkedNumber
        ? maskPhoneNumber(linkedNumber.phone_number)
        : 'No mobile number linked'

    return (
        <aside className="min-w-0 self-start lg:sticky lg:top-5">
            <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.06)] sm:p-5">
                <h2 className="font-jakarta text-base font-bold tracking-[-0.01em] text-slate-950 sm:text-lg">
                    Booking Details
                </h2>

                <div className="mt-3 divide-y divide-gray-200">
                    {assignedRooms.map(({ room, stay, index }) => {
                        const guests = room.adults + room.kids
                        const pricing = getReservationPrice(
                            stay,
                            checkIn,
                            paidDays,
                            guests,
                        )

                        return (
                            <div key={`${stay.id}-${index}`} className="py-3 first:pt-0">
                                <div className="flex min-w-0 items-start gap-2">
                                    <div className="min-w-0 flex-1">
                                        <p className="break-words font-jakarta text-[13px] font-bold text-slate-950 sm:text-sm">
                                            {stay.title}
                                        </p>
                                        <p className="mt-0.5 font-poppins text-[11px] text-slate-500">
                                            Room {index + 1} ·{' '}
                                            {stay.category === 'exclusive'
                                                ? 'Whole villa'
                                                : 'Private room'}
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
                                            aria-label={`${getPaxRange(stay)} pax capacity, ${guests} guest${
                                                guests === 1 ? '' : 's'
                                            } selected`}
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
                                            <strong className="mt-1 block font-jakarta text-sm font-bold tabular-nums text-[#006dfc]">
                                                {money(pricing.total)}
                                            </strong>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )
                    })}
                </div>

                <div className="mt-2 flex items-end justify-between gap-3 border-t border-gray-200 pt-3" aria-live="polite">
                    <span className="font-jakarta text-sm font-semibold text-slate-900">
                        Total
                    </span>
                    <strong className="font-jakarta text-lg font-bold tabular-nums text-slate-950">
                        {money(total)}
                    </strong>
                </div>

                <div className="mt-3 rounded-lg border border-gray-200 p-3">
                    <div className="flex items-center justify-between gap-3">
                        <span className="font-jakarta text-sm font-bold text-slate-950">
                            Price Summary
                        </span>
                        <strong className="font-jakarta text-base font-bold tabular-nums text-[#006dfc]">
                            {money(total)}
                        </strong>
                    </div>
                </div>

                <div className="mt-4 border-t border-gray-200 pt-4">
                    <PaymentMethodPicker
                        value={guest.paymentMethod}
                        onChange={onPaymentChange}
                        paymentDetail={paymentDetail}
                    />
                </div>

                <button
                    type="button"
                    onClick={onBackToRooms}
                    className="mt-4 min-h-11 w-full rounded-lg border border-slate-200 bg-white font-poppins text-[13px] font-semibold text-slate-600 transition hover:border-[#006dfc]/40 hover:text-[#006dfc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc] sm:text-sm"
                >
                    Back to rooms
                </button>
            </div>
        </aside>
    )
}

export default BookingDetailsPanel
