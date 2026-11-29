import {
    useCallback,
    useEffect,
    useRef,
    useState,
    type Dispatch,
    type SetStateAction,
} from 'react'
import {
    ArrowRight,
    CalendarDays,
    ChevronDown,
    ChevronUp,
    Minus,
    Plus,
    UsersRound,
    X,
} from 'lucide-react'
import StayDateTimeFields from '../ui/InteractiveComponents/StayDateTimeFields'
import ChoosingMascotPrompt from '../ui/InteractiveComponents/ChoosingMascotPrompt'
import { formatStayDateTime, type StayDateFields } from '../../../lib/stayDateTime'
import type { RoomGuests, BookingRoomChoice } from '../ui/InteractiveComponents/ServicesFooter'

type ServicesStepperFooterProps = {
    fields: StayDateFields
    hasSelectedRooms: boolean
    datesEnabled?: boolean
    onChange: (patch: Partial<StayDateFields>) => void
    checkIn: string
    checkOut: string
    paidDays: number
    roomGuests: RoomGuests[]
    setRoomGuests: Dispatch<SetStateAction<RoomGuests[]>>
    roomChoices: BookingRoomChoice[]
    unavailableDates?: string[]
    onUnavailableDate?: (date: string) => void
    nextLabel: string
    nextDisabled?: boolean
    onNext: () => void
    onBrowseRooms: () => void
}

type Popover = 'dates' | 'guests' | null

const FOCUSABLE_SELECTOR = [
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    '[tabindex]:not([tabindex="-1"]):not([disabled])',
].join(', ')

/**
 * Services-page-only footer. Mirrors the Home footer's date and guest UI but
 * renders inline under the stepper and uses a dynamic next-step button instead
 * of checking availability.
 */
const ServicesStepperFooter = ({
    fields,
    hasSelectedRooms,
    datesEnabled = true,
    onChange,
    checkIn,
    checkOut,
    paidDays,
    roomGuests,
    setRoomGuests,
    roomChoices,
    unavailableDates = [],
    onUnavailableDate,
    nextLabel,
    nextDisabled = false,
    onNext,
    onBrowseRooms,
}: ServicesStepperFooterProps) => {
    const [popover, setPopover] = useState<Popover>(null)
    const [isExpanded, setIsExpanded] = useState(false)
    const containerRef = useRef<HTMLDivElement | null>(null)
    const popoverRef = useRef<HTMLDivElement | null>(null)
    const lastTriggerRef = useRef<HTMLButtonElement | null>(null)

    const adults = roomGuests.reduce((total, room) => total + room.adults, 0)
    const children = roomGuests.reduce((total, room) => total + room.kids, 0)
    const assignedRooms = roomGuests.filter((room) => room.stayId !== null).length
    const publicChoices = roomChoices.filter((choice) => choice.category === 'public')
    const hasExclusiveRoom = roomGuests.some((room) =>
        roomChoices.some(
            (choice) => choice.id === room.stayId && choice.category === 'exclusive',
        ),
    )

    const closePopover = useCallback((restoreFocus = true) => {
        setPopover(null)
        if (restoreFocus) lastTriggerRef.current?.focus()
    }, [])

    useEffect(() => {
        if (popover === null) return

        const onPointerDown = (event: MouseEvent | TouchEvent) => {
            const target = event.target as Node
            if (containerRef.current?.contains(target)) return
            closePopover(false)
        }
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault()
                closePopover()
                return
            }

            if (event.key !== 'Tab' || !popoverRef.current) return

            const focusable = Array.from(
                popoverRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
            )
            if (focusable.length === 0) return

            const first = focusable[0]
            const last = focusable[focusable.length - 1]

            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault()
                last.focus()
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault()
                first.focus()
            }
        }

        document.addEventListener('mousedown', onPointerDown)
        document.addEventListener('touchstart', onPointerDown)
        document.addEventListener('keydown', onKeyDown)

        return () => {
            document.removeEventListener('mousedown', onPointerDown)
            document.removeEventListener('touchstart', onPointerDown)
            document.removeEventListener('keydown', onKeyDown)
        }
    }, [closePopover, popover])

    useEffect(() => {
        if (popover === null) return
        const frame = window.requestAnimationFrame(() => {
            const focusable = popoverRef.current?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR)
            focusable?.focus()
        })
        return () => window.cancelAnimationFrame(frame)
    }, [popover])

    const togglePopover = (next: Popover, trigger: HTMLButtonElement | null) => {
        if (popover === next) {
            closePopover()
            return
        }
        lastTriggerRef.current = trigger
        setPopover(next)
    }

    const updateRoomGuests = (
        roomIndex: number,
        guestType: 'adults' | 'kids',
        amount: number,
    ) => {
        setRoomGuests((currentRooms) =>
            currentRooms.map((room, index) =>
                index === roomIndex
                    ? {
                          ...room,
                          [guestType]: Math.max(
                              guestType === 'adults' ? 1 : 0,
                              room[guestType] + amount,
                          ),
                      }
                    : room,
            ),
        )
    }

    return (
        <section
            data-testid="services-stepper-footer"
            aria-label="Stay dates and guests"
            ref={containerRef}
            className="relative rounded-2xl border border-slate-100 bg-white p-2.5 font-poppins shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)] sm:p-3"
        >
            <div className="grid grid-cols-2 items-center gap-1.5 sm:gap-2 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(150px,0.7fr)]">
                <div
                    className={`relative col-span-2 min-w-0 md:col-span-1 ${
                        !isExpanded ? 'hidden md:block' : ''
                    }`}
                >
                    <button
                        type="button"
                        aria-label="Choose check-in date, time, and paid days"
                        aria-haspopup="dialog"
                        aria-expanded={popover === 'dates'}
                        onClick={(event) => togglePopover('dates', event.currentTarget)}
                        className="grid min-h-12 w-full min-w-0 grid-cols-[28px_minmax(0,1fr)_1px_minmax(0,1fr)_1px_36px] items-center gap-1 rounded-lg bg-[#f1f1f3] px-2 py-1 text-left sm:grid-cols-[34px_minmax(0,1fr)_1px_minmax(0,1fr)_1px_44px] sm:gap-1.5 sm:px-2.5"
                    >
                        <span className="flex size-8 items-center justify-center rounded-full bg-[#006dfc] text-white sm:size-9">
                            <CalendarDays className="size-4" aria-hidden="true" />
                        </span>
                        <span className="min-w-0">
                            <span className="block text-[10px] leading-snug text-slate-600 sm:text-xs">
                                Check-in
                            </span>
                            <span className="block truncate font-jakarta text-xs font-semibold leading-snug text-slate-700 sm:text-sm">
                                {formatStayDateTime(checkIn, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                            </span>
                        </span>
                        <span aria-hidden="true" className="h-5 w-px bg-slate-300" />
                        <span className="min-w-0">
                            <span className="block text-[10px] leading-snug text-slate-600 sm:text-xs">
                                Check-out
                            </span>
                            <span className="block truncate font-jakarta text-xs font-semibold leading-snug text-slate-700 sm:text-sm">
                                {formatStayDateTime(checkOut, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                            </span>
                        </span>
                        <span aria-hidden="true" className="h-5 w-px bg-slate-300" />
                        <span className="min-w-0 text-center">
                            <span className="block text-[10px] text-slate-600 sm:text-xs">Days</span>
                            <span className="block font-jakarta text-xs font-bold text-slate-700 sm:text-sm">
                                {paidDays}
                            </span>
                        </span>
                    </button>
                    {popover === 'dates' && (
                        <div
                            ref={popoverRef}
                            role="dialog"
                            aria-label="Choose your stay date and time"
                            data-lenis-prevent=""
                            tabIndex={-1}
                            className="booking-scrollbar absolute top-full left-1/2 z-50 mt-2 max-h-[min(52svh,420px)] w-[min(92vw,400px)] -translate-x-1/2 overflow-y-auto rounded-xl border border-slate-200 bg-white p-3 shadow-xl md:left-0 md:w-[min(60vw,400px)] md:translate-x-0"
                        >
                            <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2">
                                <p className="font-jakarta text-sm font-semibold text-slate-900">
                                    Choose your dates
                                </p>
                                <button
                                    type="button"
                                    onClick={() => closePopover()}
                                    aria-label="Close date picker"
                                    className="grid size-8 place-items-center rounded-md text-slate-500 hover:bg-slate-100"
                                >
                                    <X className="size-4" aria-hidden="true" />
                                </button>
                            </div>
                            {datesEnabled ? (
                                <StayDateTimeFields
                                    fields={fields}
                                    onChange={onChange}
                                    compact
                                    scrollable={false}
                                    unavailableDates={unavailableDates}
                                    onUnavailableDate={onUnavailableDate}
                                />
                            ) : (
                                <ChoosingMascotPrompt
                                    compact
                                    actionLabel="Browse rooms"
                                    onChooseRoom={() => {
                                        closePopover(false)
                                        onBrowseRooms()
                                    }}
                                />
                            )}
                            <div className="mt-2 flex justify-end border-t border-slate-100 pt-2">
                                <button
                                    type="button"
                                    onClick={() => closePopover()}
                                    className="inline-flex min-h-9 items-center rounded-md bg-[#006dfc] px-3 text-xs font-semibold text-white hover:bg-[#005bd4] sm:text-sm"
                                >
                                    Done
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                <div
                    className={`relative col-span-2 min-w-0 md:col-span-1 ${
                        !isExpanded ? 'hidden md:block' : ''
                    }`}
                >
                    <button
                        type="button"
                        aria-label="Choose rooms, adults, and children"
                        aria-haspopup="dialog"
                        aria-expanded={popover === 'guests'}
                        onClick={(event) => togglePopover('guests', event.currentTarget)}
                        className="flex min-h-12 w-full min-w-0 items-center gap-2 rounded-lg border border-slate-200 px-2.5 text-left sm:px-3"
                    >
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#006dfc] text-white sm:size-9">
                            <UsersRound className="size-4" aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                            <span className="block text-[10px] leading-snug text-slate-600 sm:text-xs">
                                Rooms & guests
                            </span>
                            <span className="block truncate font-jakarta text-xs font-semibold leading-snug text-slate-700 sm:text-sm">
                                {assignedRooms} room{assignedRooms === 1 ? '' : 's'} · {adults} adult
                                {adults === 1 ? '' : 's'}
                                {children > 0 ? ` · ${children} kid${children === 1 ? '' : 's'}` : ''}
                            </span>
                        </span>
                    </button>
                    {popover === 'guests' && (
                        <div
                            ref={popoverRef}
                            role="dialog"
                            aria-label="Choose rooms and guests"
                            data-lenis-prevent=""
                            tabIndex={-1}
                            className="booking-scrollbar absolute top-full left-1/2 z-50 mt-2 max-h-[min(52svh,420px)] w-[min(92vw,400px)] -translate-x-1/2 overflow-y-auto rounded-xl border border-slate-200 bg-white p-3 shadow-xl md:left-0 md:w-[min(60vw,400px)] md:translate-x-0"
                        >
                            <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2">
                                <p className="font-jakarta text-sm font-semibold text-slate-900">
                                    Rooms & guests
                                </p>
                                <button
                                    type="button"
                                    onClick={() => closePopover()}
                                    aria-label="Close guest picker"
                                    className="grid size-8 place-items-center rounded-md text-slate-500 hover:bg-slate-100"
                                >
                                    <X className="size-4" aria-hidden="true" />
                                </button>
                            </div>
                            {roomGuests.map((room, roomIndex) => (
                                <section
                                    key={roomIndex}
                                    className="rounded-lg border border-slate-100 bg-slate-50/60 p-2.5"
                                >
                                    <label className="block">
                                        <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                                            Room {roomIndex + 1}
                                        </span>
                                        <select
                                            value={room.stayId ?? ''}
                                            onChange={(event) =>
                                                setRoomGuests((current) =>
                                                    current.map((entry, index) =>
                                                        index === roomIndex
                                                            ? {
                                                                  ...entry,
                                                                  stayId: event.target.value || null,
                                                              }
                                                            : entry,
                                                    ),
                                                )
                                            }
                                            className="mt-1 min-h-10 w-full rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-800 sm:text-sm"
                                        >
                                            <option value="">No room selected</option>
                                            {roomChoices.map((choice) => (
                                                <option key={choice.id} value={choice.id}>
                                                    {choice.title}
                                                    {choice.category === 'exclusive' ? ' · Whole villa' : ''}
                                                </option>
                                            ))}
                                        </select>
                                    </label>
                                    {(
                                        [
                                            { key: 'adults', label: 'Adults', min: 1 },
                                            { key: 'kids', label: 'Kids', min: 0 },
                                        ] as const
                                    ).map(({ key, label, min }) => (
                                        <div
                                            key={key}
                                            className="mt-2 flex items-center justify-between gap-2"
                                        >
                                            <span className="text-xs text-slate-600 sm:text-sm">{label}</span>
                                            <div className="flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => updateRoomGuests(roomIndex, key, -1)}
                                                    disabled={room[key] <= min}
                                                    aria-label={`Remove one ${label.toLowerCase()} from room ${roomIndex + 1}`}
                                                    className="grid size-8 place-items-center rounded-full border border-[#006dfc] text-[#006dfc] disabled:cursor-not-allowed disabled:opacity-40"
                                                >
                                                    <Minus className="size-3" aria-hidden="true" />
                                                </button>
                                                <span className="w-5 text-center font-jakarta text-sm font-semibold tabular-nums text-slate-800">
                                                    {room[key]}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => updateRoomGuests(roomIndex, key, 1)}
                                                    aria-label={`Add one ${label.toLowerCase()} to room ${roomIndex + 1}`}
                                                    className="grid size-8 place-items-center rounded-full border border-[#006dfc] text-[#006dfc]"
                                                >
                                                    <Plus className="size-3" aria-hidden="true" />
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </section>
                            ))}
                            <button
                                type="button"
                                disabled={
                                    hasExclusiveRoom ||
                                    (roomGuests.length > 0 &&
                                        publicChoices.length > 0 &&
                                        publicChoices.every((choice) =>
                                            roomGuests.some((room) => room.stayId === choice.id),
                                        ))
                                }
                                onClick={() =>
                                    setRoomGuests((current) => [
                                        ...current,
                                        { stayId: null, adults: 2, kids: 0 },
                                    ])
                                }
                                className="mt-2 inline-flex min-h-9 text-xs font-semibold text-[#006dfc] disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm"
                            >
                                + Add room choice
                            </button>
                            <div className="mt-2 flex justify-end border-t border-slate-100 pt-2">
                                <button
                                    type="button"
                                    onClick={() => closePopover()}
                                    className="inline-flex min-h-9 items-center rounded-md bg-[#006dfc] px-3 text-xs font-semibold text-white hover:bg-[#005bd4] sm:text-sm"
                                >
                                    Done
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                <div className="col-span-2 flex items-center gap-2 md:col-span-1">
                    <button
                        type="button"
                        disabled={nextDisabled}
                        onClick={() => {
                            closePopover(false)
                            onNext()
                        }}
                        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#006dfc] px-4 text-[13px] font-semibold text-white transition hover:bg-[#005bd4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc] disabled:cursor-not-allowed disabled:bg-slate-300 sm:text-sm"
                    >
                        {nextLabel}
                        <ArrowRight className="size-4" aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setIsExpanded((previous) => !previous)}
                        aria-label={isExpanded ? 'Collapse booking form' : 'Expand booking form'}
                        aria-expanded={isExpanded}
                        className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#006dfc] text-white md:hidden"
                    >
                        {isExpanded ? <ChevronDown size={20} /> : <ChevronUp size={20} />}
                    </button>
                </div>
            </div>
            <p className="mt-2 text-center text-[11px] text-slate-500 sm:text-xs">
                {hasSelectedRooms
                    ? `${assignedRooms} room${assignedRooms === 1 ? '' : 's'} in this stay`
                    : 'Add rooms above · prices show after you choose your dates'}
            </p>
        </section>
    )
}

export default ServicesStepperFooter
