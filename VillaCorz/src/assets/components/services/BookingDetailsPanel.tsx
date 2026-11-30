import { Minus, Plus, Trash2, UserRound, X } from 'lucide-react'
import { money } from '../../../lib/format'
import { getReservationPrice } from '../../../lib/reservation'
import { formatStayDateTime } from '../../../lib/stayDateTime'
import type { SelectedAddOn } from '../../../services/types'
import type { RoomGuests } from '../ui/InteractiveComponents/ServicesFooter'
import PaymentMethodPicker from './PaymentMethodPicker'
import { getPaxRange, type Stay } from './shared'

const wholeVilla =
    'https://res.cloudinary.com/ql4hruc3/image/upload/v1795364279/villacorz/ui/src/assets/images/wholevilla.png'
const MAX_ADD_ON_QUANTITY = 50

type AssignedRoom = { room: RoomGuests; stay: Stay; index: number }

type BookingDetailsPanelProps = {
    assignedRooms: AssignedRoom[]
    checkIn: string
    checkOut: string
    paidDays: number
    roomTotal: number
    total: number
    onRemove: (stay: Stay) => void
    onBackToRooms?: () => void
    addOns?: SelectedAddOn[]
    showAddOns?: boolean
    editableAddOns?: boolean
    onAddOnQuantityChange?: (activityId: number, quantity: number) => void
    onRemoveAddOn?: (activityId: number) => void
    showPaymentMethod?: boolean
    paymentMethod?: string
    onPaymentMethodChange?: (method: string) => void
    paymentDetail?: string
    showPrivacyPolicy?: boolean
    privacyAccepted?: boolean
    onPrivacyAcceptedChange?: (accepted: boolean) => void
    primaryAction?: {
        label: string
        onClick?: () => void
        submitForm?: string
        disabled?: boolean
    }
}

const BookingDetailsPanel = ({
    assignedRooms,
    checkIn,
    checkOut,
    paidDays,
    roomTotal,
    total,
    onRemove,
    onBackToRooms,
    addOns = [],
    showAddOns = false,
    editableAddOns = false,
    onAddOnQuantityChange,
    onRemoveAddOn,
    showPaymentMethod = false,
    paymentMethod = 'GCash',
    onPaymentMethodChange,
    paymentDetail = 'No mobile number linked',
    showPrivacyPolicy = false,
    privacyAccepted = false,
    onPrivacyAcceptedChange,
    primaryAction,
}: BookingDetailsPanelProps) => {
    const addOnTotal = addOns.reduce(
        (total, item) => total + item.price * item.quantity,
        0,
    )

    const handlePrimaryAction = () => {
        if (primaryAction?.submitForm) {
            document
                .getElementById(primaryAction.submitForm)
                ?.dispatchEvent(
                    new Event('submit', { bubbles: true, cancelable: true }),
                )
            return
        }

        primaryAction?.onClick?.()
    }

    return (
        <aside className="min-w-0 self-start lg:sticky lg:top-5">
            <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.06)] sm:p-5">
                <div className="flex items-center justify-between gap-3">
                    <h2 className="font-jakarta text-base font-bold tracking-[-0.01em] text-slate-950 sm:text-lg">
                        Booking Details
                    </h2>
                    {onBackToRooms && (
                        <button
                            type="button"
                            onClick={onBackToRooms}
                            className="shrink-0 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-poppins text-[11px] font-semibold text-slate-600 transition hover:border-[#006dfc]/40 hover:text-[#006dfc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc] sm:text-xs"
                        >
                            Back to rooms
                        </button>
                    )}
                </div>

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
                                    <img
                                        src={stay.image || wholeVilla}
                                        alt=""
                                        loading="lazy"
                                        className="size-12 shrink-0 rounded-lg object-cover ring-1 ring-inset ring-black/5"
                                    />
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
                                            <p className="mt-1 font-poppins text-[10px] text-slate-400">
                                                {pricing.paidDays} day
                                                {pricing.paidDays === 1 ? '' : 's'} ·{' '}
                                                {guests} guest{guests === 1 ? '' : 's'}
                                            </p>
                                            <strong className="mt-0.5 block font-jakarta text-sm font-bold tabular-nums text-[#006dfc]">
                                                {money(pricing.total)}
                                            </strong>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )
                    })}
                </div>

                {showAddOns && (
                    <div className="mt-4 border-t border-gray-200 pt-3">
                        <div className="flex items-center justify-between gap-3">
                            <p className="font-jakarta text-sm font-bold text-slate-950">
                                Add-ons &amp; Activities
                            </p>
                            {editableAddOns && (
                                <span className="rounded-full bg-[#eff6ff] px-2 py-0.5 font-poppins text-[10px] font-semibold text-[#006dfc]">
                                    Editable
                                </span>
                            )}
                        </div>

                        {addOns.length === 0 ? (
                            <p className="mt-2 font-poppins text-xs text-slate-500">
                                No activities added yet. You can add them in the
                                Add-ons step.
                            </p>
                        ) : (
                            <div className="mt-2 divide-y divide-gray-200">
                                {addOns.map((item) => (
                                    <div
                                        key={item.activity_id}
                                        className="flex items-start gap-3 py-2.5"
                                    >
                                        <img
                                            src={item.image_url || wholeVilla}
                                            alt={item.name}
                                            loading="lazy"
                                            className="size-10 shrink-0 rounded-lg object-cover"
                                        />
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate font-poppins text-[13px] font-semibold text-slate-900">
                                                {item.name}
                                            </p>
                                            <p className="font-poppins text-[11px] text-slate-500">
                                                {money(item.price)} × {item.quantity}
                                            </p>

                                            {editableAddOns && onAddOnQuantityChange && (
                                                <div className="mt-2 flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            onAddOnQuantityChange(
                                                                item.activity_id,
                                                                item.quantity - 1,
                                                            )
                                                        }
                                                        disabled={item.quantity <= 1}
                                                        aria-label={`Decrease quantity of ${item.name}`}
                                                        className="grid size-7 place-items-center rounded-full border border-[#006dfc] text-[#006dfc] transition hover:bg-[#eff6ff] disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-300"
                                                    >
                                                        <Minus className="size-3" aria-hidden="true" />
                                                    </button>
                                                    <span className="w-5 text-center font-jakarta text-xs font-semibold tabular-nums text-slate-900">
                                                        {item.quantity}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            onAddOnQuantityChange(
                                                                item.activity_id,
                                                                item.quantity + 1,
                                                            )
                                                        }
                                                        disabled={
                                                            item.quantity >= MAX_ADD_ON_QUANTITY
                                                        }
                                                        aria-label={`Increase quantity of ${item.name}`}
                                                        className="grid size-7 place-items-center rounded-full border border-[#006dfc] text-[#006dfc] transition hover:bg-[#eff6ff] disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-300"
                                                    >
                                                        <Plus className="size-3" aria-hidden="true" />
                                                    </button>
                                                </div>
                                            )}
                                        </div>

                                        <div className="flex shrink-0 flex-col items-end gap-1">
                                            <strong className="font-jakarta text-sm font-bold tabular-nums text-slate-950">
                                                {money(item.price * item.quantity)}
                                            </strong>
                                            {editableAddOns && onRemoveAddOn && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        onRemoveAddOn(item.activity_id)
                                                    }
                                                    aria-label={`Remove ${item.name} from your booking`}
                                                    className="inline-flex items-center gap-1 font-poppins text-[10px] font-semibold text-slate-500 transition hover:text-rose-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc]"
                                                >
                                                    <X className="size-3" aria-hidden="true" />
                                                    Remove
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        <div className="mt-2 flex items-center justify-between gap-3">
                            <span className="font-poppins text-xs text-slate-600">
                                Activities total
                            </span>
                            <strong className="font-jakarta text-sm font-bold tabular-nums text-[#006dfc]">
                                {money(addOnTotal)}
                            </strong>
                        </div>
                    </div>
                )}

                <div className="mt-3 rounded-lg border border-gray-200 bg-slate-50/60 p-3" aria-live="polite">
                    <p className="font-jakarta text-sm font-bold text-slate-950">
                        Price Summary
                    </p>

                    <div className="mt-2 space-y-2">
                        <div className="flex items-center justify-between gap-3">
                            <span className="font-poppins text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                                Rooms
                            </span>
                            <span className="font-poppins text-[10px] text-slate-400">
                                {assignedRooms.length} selected
                            </span>
                        </div>

                        {assignedRooms.map(({ room, stay, index }) => {
                            const guests = room.adults + room.kids
                            const pricing = getReservationPrice(
                                stay,
                                checkIn,
                                paidDays,
                                guests,
                            )

                            return (
                                <div
                                    key={`price-${stay.id}-${index}`}
                                    className="flex items-start justify-between gap-3"
                                >
                                    <div className="min-w-0">
                                        <p className="truncate font-poppins text-xs font-semibold text-slate-800">
                                            {stay.title}
                                        </p>
                                        <p className="font-poppins text-[10px] text-slate-500">
                                            {pricing.paidDays} day
                                            {pricing.paidDays === 1 ? '' : 's'} ·{' '}
                                            {guests} guest{guests === 1 ? '' : 's'}
                                        </p>
                                    </div>
                                    <strong className="shrink-0 font-jakarta text-xs font-semibold tabular-nums text-slate-900">
                                        {money(pricing.total)}
                                    </strong>
                                </div>
                            )
                        })}

                        <div className="flex items-center justify-between gap-3">
                            <span className="font-poppins text-xs text-slate-600">
                                Rooms subtotal
                            </span>
                            <strong className="font-jakarta text-xs font-semibold tabular-nums text-slate-900">
                                {money(roomTotal)}
                            </strong>
                        </div>

                        {showAddOns && addOns.length > 0 && (
                            <div className="border-t border-gray-200 pt-2">
                                <div className="flex items-center justify-between gap-3">
                                    <span className="font-poppins text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                                        Add-ons
                                    </span>
                                    <span className="font-poppins text-[10px] text-slate-400">
                                        {addOns.length} selected
                                    </span>
                                </div>
                                <div className="mt-2 space-y-2">
                                    {addOns.map((item) => (
                                        <div
                                            key={`price-${item.activity_id}`}
                                            className="flex items-start justify-between gap-3"
                                        >
                                            <div className="min-w-0">
                                                <p className="truncate font-poppins text-xs font-semibold text-slate-800">
                                                    {item.name}
                                                </p>
                                                <p className="font-poppins text-[10px] text-slate-500">
                                                    {money(item.price)} × {item.quantity}
                                                </p>
                                            </div>
                                            <strong className="shrink-0 font-jakarta text-xs font-semibold tabular-nums text-slate-900">
                                                {money(item.price * item.quantity)}
                                            </strong>
                                        </div>
                                    ))}
                                </div>
                                <div className="mt-2 flex items-center justify-between gap-3">
                                    <span className="font-poppins text-xs text-slate-600">
                                        Add-ons subtotal
                                    </span>
                                    <strong className="font-jakarta text-xs font-semibold tabular-nums text-slate-900">
                                        {money(addOnTotal)}
                                    </strong>
                                </div>
                            </div>
                        )}

                        <div className="flex items-center justify-between gap-3 border-t border-gray-200 pt-2">
                            <span className="font-poppins text-xs text-slate-600">
                                Subtotal
                            </span>
                            <strong className="font-jakarta text-sm font-semibold tabular-nums text-slate-900">
                                {money(total)}
                            </strong>
                        </div>

                        <div className="flex items-end justify-between gap-3 rounded-md bg-[#eff6ff] px-2.5 py-2">
                            <span className="font-jakarta text-sm font-bold text-slate-950">
                                Total amount to pay
                            </span>
                            <strong className="font-jakarta text-lg font-bold tabular-nums text-[#006dfc]">
                                {money(total)}
                            </strong>
                        </div>
                    </div>
                </div>

                {showPaymentMethod && (
                    <div className="mt-4 border-t border-gray-200 pt-3">
                        <PaymentMethodPicker
                            value={paymentMethod}
                            onChange={(method) => onPaymentMethodChange?.(method)}
                            paymentDetail={paymentDetail}
                        />
                    </div>
                )}

                {showPrivacyPolicy && (
                    <label className="mt-4 flex items-start gap-3 border-t border-gray-200 pt-3 font-poppins text-[13px] leading-relaxed text-slate-600 sm:text-sm">
                        <input
                            required
                            type="checkbox"
                            checked={privacyAccepted}
                            onChange={(event) =>
                                onPrivacyAcceptedChange?.(event.target.checked)
                            }
                            className="mt-0.5 size-5 shrink-0 accent-[#006dfc]"
                        />
                        <span>
                            I have read the information regarding the handling of my
                            personal data and I agree.{' '}
                            <a
                                href="/privacy"
                                className="font-semibold text-[#006dfc] underline underline-offset-2"
                            >
                                Privacy Policy
                            </a>
                        </span>
                    </label>
                )}

                {primaryAction && (
                    <button
                        type="button"
                        onClick={handlePrimaryAction}
                        disabled={primaryAction.disabled}
                        className="mt-4 min-h-11 w-full rounded-lg bg-[#006dfc] px-4 font-poppins text-[13px] font-semibold text-white shadow-[0_4px_12px_rgba(8,117,249,0.25)] transition hover:bg-[#005bd4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 disabled:shadow-none sm:text-sm"
                    >
                        {primaryAction.label}
                    </button>
                )}
            </div>
        </aside>
    )
}

export default BookingDetailsPanel
