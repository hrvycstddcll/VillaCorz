import { Check } from 'lucide-react'

export const BOOKING_STEPS = [
    { id: 1, label: 'Choose Date', short: 'Date' },
    { id: 2, label: 'Choose Rooms', short: 'Rooms' },
    { id: 3, label: 'Add-ons & Activities', short: 'Add-ons' },
    { id: 4, label: 'Guest Details', short: 'Details' },
    { id: 5, label: 'Confirmation', short: 'Confirm' },
] as const

export type BookingStepperProps = {
    currentStep: number
    maxReachedStep: number
    roomsConfirmed: boolean
    onSelect: (step: number) => void
}

const BookingStepper = ({
    currentStep,
    maxReachedStep,
    roomsConfirmed,
    onSelect,
}: BookingStepperProps) => {
    const current = BOOKING_STEPS.find((step) => step.id === currentStep)

    return (
        <nav
            aria-label="Booking progress"
            className="w-full rounded-2xl border border-slate-100 bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)] sm:p-4"
        >
            <div className="flex items-center justify-between gap-3 sm:hidden">
                <div className="min-w-0">
                    <p className="font-poppins text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                        Step {currentStep} of {BOOKING_STEPS.length}
                    </p>
                    <p className="mt-0.5 truncate font-jakarta text-sm font-semibold text-slate-950">
                        {current?.label}
                    </p>
                </div>
                <div className="flex shrink-0 items-center gap-1" aria-hidden="true">
                    {BOOKING_STEPS.map((step) => (
                        <span
                            key={step.id}
                            className={`h-1.5 rounded-full transition-all ${
                                step.id === currentStep
                                    ? 'w-5 bg-[#006dfc]'
                                    : step.id <= maxReachedStep
                                      ? 'w-1.5 bg-[#006dfc]/45'
                                      : 'w-1.5 bg-slate-200'
                            }`}
                        />
                    ))}
                </div>
            </div>

            <ol className="hidden items-center sm:flex">
                {BOOKING_STEPS.map((step, index) => {
                    const isCurrent = step.id === currentStep
                    const isComplete =
                        step.id === 2
                            ? roomsConfirmed
                            : step.id < currentStep ||
                              (step.id < maxReachedStep && !isCurrent)
                    const canNavigate = step.id <= maxReachedStep && !isCurrent

                    return (
                        <li
                            key={step.id}
                            className={`flex min-w-0 items-center ${
                                index < BOOKING_STEPS.length - 1 ? 'flex-1' : ''
                            }`}
                        >
                            <button
                                type="button"
                                disabled={!canNavigate}
                                aria-current={isCurrent ? 'step' : undefined}
                                onClick={() => canNavigate && onSelect(step.id)}
                                className={`group flex min-w-0 shrink-0 items-center gap-2 rounded-lg px-1.5 py-1 text-left transition ${
                                    canNavigate
                                        ? 'cursor-pointer hover:bg-slate-50'
                                        : 'cursor-default'
                                }`}
                            >
                                <span
                                    className={`grid size-8 shrink-0 place-items-center rounded-full border font-jakarta text-xs font-semibold tabular-nums transition ${
                                        isCurrent
                                            ? 'border-[#006dfc] bg-[#006dfc] text-white shadow-[0_4px_12px_rgba(0,109,252,0.25)]'
                                            : isComplete
                                              ? 'border-[#006dfc]/30 bg-[#eff6ff] text-[#006dfc]'
                                              : 'border-slate-200 bg-white text-slate-400'
                                    }`}
                                >
                                    {isComplete ? <Check className="size-4" aria-hidden="true" /> : step.id}
                                </span>
                                <span className="min-w-0">
                                    <span className="block font-poppins text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                                        Step {step.id}
                                    </span>
                                    <span
                                        className={`block truncate font-jakarta text-[11px] font-semibold lg:text-xs ${
                                            isCurrent ? 'text-slate-950' : 'text-slate-500'
                                        }`}
                                    >
                                        {step.label}
                                    </span>
                                </span>
                            </button>
                            {index < BOOKING_STEPS.length - 1 && (
                                <span
                                    aria-hidden="true"
                                    className={`mx-1 h-px min-w-3 flex-1 ${
                                        step.id < currentStep ? 'bg-[#006dfc]/40' : 'bg-slate-200'
                                    }`}
                                />
                            )}
                        </li>
                    )
                })}
            </ol>
        </nav>
    )
}

export default BookingStepper
