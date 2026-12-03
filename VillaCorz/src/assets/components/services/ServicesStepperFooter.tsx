import {
    useCallback,
    useEffect,
    useRef,
    useState,
} from 'react'
import {
    ArrowLeft,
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

type ServicesStepperFooterProps = {
    currentStep: number
    fields: StayDateFields
    hasSelectedRooms: boolean
    selectedRoomCount: number
    adults: number
    children: number
    datesEnabled?: boolean
    onChange: (patch: Partial<StayDateFields>) => void
    checkIn: string
    checkOut: string
    paidDays: number
    unavailableDates?: string[]
    onUnavailableDate?: (date: string) => void
    onGuestCountChange: (guestType: 'adults' | 'kids', amount: number) => void
    onGuestCountSet: (guestType: 'adults' | 'kids', value: number) => void
    nextLabel: string
    nextDisabled?: boolean
    showNext?: boolean
    onNext: () => void
    onPrevious?: () => void
    previousLabel?: string
    onBrowseRooms: () => void
}

type Popover = 'dates' | 'guests' | null

const FOCUSABLE_SELECTOR = [
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    '[tabindex]:not([tabindex="-1"]):not([disabled])',
].join(', ')

/** Sticky booking controls with date and guest editors on Step 1 only. */
const MAX_GUESTS = 60

const ServicesStepperFooter = ({
    currentStep,
    fields,
    hasSelectedRooms,
    selectedRoomCount,
    adults,
    children,
    datesEnabled = true,
    onChange,
    checkIn,
    checkOut,
    paidDays,
    unavailableDates = [],
    onUnavailableDate,
    onGuestCountChange,
    onGuestCountSet,
    nextLabel,
    nextDisabled = false,
    showNext = true,
    onNext,
    onPrevious,
    previousLabel,
    onBrowseRooms,
}: ServicesStepperFooterProps) => {
    const [popover, setPopover] = useState<Popover>(null)
    const [expandedStep, setExpandedStep] = useState<number | null>(null)
    const [guestDrafts, setGuestDrafts] = useState<{ adults: string | null; kids: string | null }>({
        adults: null,
        kids: null,
    })
    const isExpanded = currentStep === 1 && expandedStep === 1
    const containerRef = useRef<HTMLDivElement | null>(null)
    const popoverRef = useRef<HTMLDivElement | null>(null)
    const lastTriggerRef = useRef<HTMLButtonElement | null>(null)
    const bookingSummary = hasSelectedRooms
        ? `${selectedRoomCount} room${selectedRoomCount === 1 ? '' : 's'} selected · ${adults + children} guest${adults + children === 1 ? '' : 's'} in this booking`
        : 'Choose rooms below; guest counts apply to the whole booking'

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

    const guestLimit = (guestType: 'adults' | 'kids') =>
        guestType === 'adults'
            ? { min: Math.max(1, selectedRoomCount), max: MAX_GUESTS }
            : { min: 0, max: MAX_GUESTS }

    const commitGuestDraft = (guestType: 'adults' | 'kids') => {
        const draft = guestDrafts[guestType]
        if (draft === null) return

        if (draft.trim() === '') {
            setGuestDrafts((current) => ({ ...current, [guestType]: null }))
            return
        }

        const parsed = Number.parseInt(draft, 10)
        if (!Number.isNaN(parsed)) {
            onGuestCountSet(guestType, parsed)
        }
        setGuestDrafts((current) => ({ ...current, [guestType]: null }))
    }

    const previousButton = onPrevious && (
        <button
            type="button"
            onClick={() => {
                closePopover(false)
                onPrevious()
            }}
            aria-label={`Back to ${previousLabel ?? 'previous step'}`}
            className="inline-flex min-h-12 items-center justify-start gap-1.5 rounded-lg border border-slate-200 bg-white px-3 font-poppins text-xs font-semibold text-slate-700 transition hover:border-[#006dfc]/40 hover:text-[#006dfc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc] sm:text-sm"
        >
            <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
            <span>Back</span>
        </button>
    )
    const nextButton = showNext && (
        <button
            type="button"
            disabled={nextDisabled}
            onClick={() => {
                closePopover(false)
                onNext()
            }}
            className={`inline-flex min-h-12 min-w-0 items-center justify-center gap-2 rounded-lg bg-[#006dfc] px-4 text-[13px] font-semibold text-white transition hover:bg-[#005bd4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc] disabled:cursor-not-allowed disabled:bg-slate-300 sm:text-sm ${
                currentStep === 1 ? 'flex-1' : ''
            }`}
        >
            {nextLabel}
            <ArrowRight className="size-4" aria-hidden="true" />
        </button>
    )

    return (
        <section
            data-testid="services-stepper-footer"
            aria-label={
                currentStep === 1
                    ? 'Stay dates and guests'
                    : 'Booking summary and navigation'
            }
            ref={containerRef}
            className="sticky top-20 z-30 rounded-2xl border border-slate-100 bg-white p-2.5 font-poppins shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)] sm:p-3"
        >
            <div
                hidden={currentStep !== 1}
                className="grid grid-cols-2 items-center gap-1.5 sm:gap-2 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(150px,0.7fr)]"
            >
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
                        aria-label="Choose guests"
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
                                Guests
                            </span>
                            <span className="block truncate font-jakarta text-xs font-semibold leading-snug text-slate-700 sm:text-sm">
                                {adults} adult{adults === 1 ? '' : 's'}
                                {children > 0
                                    ? ` · ${children} child${children === 1 ? '' : 'ren'} 7+`
                                    : ''}
                            </span>
                        </span>
                    </button>
                    {popover === 'guests' && (
                        <div
                            ref={popoverRef}
                            role="dialog"
                            aria-label="Choose guests"
                            data-lenis-prevent=""
                            tabIndex={-1}
                            className="booking-scrollbar absolute top-full left-1/2 z-50 mt-2 max-h-[min(52svh,420px)] w-[min(92vw,400px)] -translate-x-1/2 overflow-y-auto rounded-xl border border-slate-200 bg-white p-3 shadow-xl md:left-0 md:w-[min(60vw,400px)] md:translate-x-0"
                        >
                            <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2">
                                <p className="font-jakarta text-sm font-semibold text-slate-900">
                                    Guests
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
                            <div className="space-y-2">
                                {(
                                    [
                                        {
                                            key: 'adults',
                                            label: 'Adults',
                                            value: adults,
                                        },
                                        {
                                            key: 'kids',
                                            label: 'Children 7+',
                                            value: children,
                                        },
                                    ] as const
                                    ).map(({ key, label, value }) => {
                                        const { min, max } = guestLimit(key)
                                        const personLabel =
                                            key === 'adults'
                                                ? 'adult'
                                                : 'child aged 7 or older'
                                        const inputId = `guest-count-${key}`

                                        return (
                                            <div
                                                key={key}
                                                className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2"
                                            >
                                                <label htmlFor={inputId} className="font-poppins text-sm text-slate-700">
                                                    {label}
                                                </label>
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setGuestDrafts((current) => ({ ...current, [key]: null }))
                                                            onGuestCountChange(key, -1)
                                                        }}
                                                        disabled={value <= min}
                                                        aria-label={`Remove one ${personLabel}`}
                                                        className="grid size-9 place-items-center rounded-full border border-[#006dfc] text-[#006dfc] disabled:cursor-not-allowed disabled:opacity-40"
                                                    >
                                                        <Minus
                                                            className="size-3.5"
                                                            aria-hidden="true"
                                                        />
                                                    </button>
                                                    <input
                                                        id={inputId}
                                                        type="number"
                                                        inputMode="numeric"
                                                        min={min}
                                                        max={max}
                                                        step={1}
                                                        value={guestDrafts[key] ?? String(value)}
                                                        onChange={(event) => {
                                                            const next = event.target.value
                                                            if (next === '' || /^\d+$/.test(next)) {
                                                                setGuestDrafts((current) => ({ ...current, [key]: next }))
                                                            }
                                                        }}
                                                        onBlur={() => commitGuestDraft(key)}
                                                        onKeyDown={(event) => {
                                                            if (event.key === 'Enter') {
                                                                event.preventDefault()
                                                                commitGuestDraft(key)
                                                            }
                                                        }}
                                                        aria-label={label}
                                                        className="h-9 w-14 rounded-md border border-slate-200 bg-white text-center font-jakarta text-sm font-semibold tabular-nums text-slate-800 focus:border-[#006dfc] focus:outline-none focus:ring-2 focus:ring-[#006dfc]/20"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setGuestDrafts((current) => ({ ...current, [key]: null }))
                                                            onGuestCountChange(key, 1)
                                                        }}
                                                        disabled={value >= max}
                                                        aria-label={`Add one ${personLabel}`}
                                                        className="grid size-9 place-items-center rounded-full border border-[#006dfc] text-[#006dfc] disabled:cursor-not-allowed disabled:opacity-40"
                                                    >
                                                        <Plus
                                                            className="size-3.5"
                                                            aria-hidden="true"
                                                        />
                                                    </button>
                                                </div>
                                            </div>
                                        )
                                    })}
                            </div>
                            <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                                Guest counts apply across the booking; extra-head fees begin
                                after the selected rooms’ combined included capacity.
                            </p>
                            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                                Children under 7 stay free. Please bring ID to confirm age on
                                arrival.
                            </p>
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

                <div className="col-span-2 flex min-w-0 items-center gap-2 md:col-span-1">
                    {nextButton}
                    <button
                        type="button"
                        onClick={() =>
                            setExpandedStep((previous) =>
                                previous === currentStep ? null : currentStep,
                            )
                        }
                        aria-label={isExpanded ? 'Collapse booking form' : 'Expand booking form'}
                        aria-expanded={isExpanded}
                        className="ml-auto grid size-10 shrink-0 place-items-center rounded-lg bg-[#006dfc] text-white md:hidden"
                    >
                        {isExpanded ? <ChevronDown size={20} /> : <ChevronUp size={20} />}
                    </button>
                </div>
            </div>
            {currentStep === 1 ? (
                <p className="mt-2 text-left text-[11px] text-slate-500 sm:text-xs">
                    {bookingSummary}
                </p>
            ) : (
                <div className="mt-2 space-y-2">
                    <p className="text-left text-[11px] text-slate-500 sm:text-xs">
                        {bookingSummary}
                    </p>
                    <div className="flex min-w-0 items-center justify-between gap-2">
                        {previousButton}
                        {nextButton}
                    </div>
                </div>
            )}
        </section>
    )
}

export default ServicesStepperFooter
