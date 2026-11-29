import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import PhoneNumberInput from '../ui/FormComponents/PhoneNumberInput'
import SavePhoneModal from '../ui/ModalComponents/SavePhoneModal'
import CancellationPolicyModal from '../ui/ModalComponents/CancellationPolicyModal'
import {
    formatPhoneNumber,
    normalizePhoneNumber,
} from '../../../lib/phoneNumber'
import { getApiErrorMessage } from '../../../lib/apiError'
import { addAccountPhoneNumber } from '../../../services/phoneNumberService'
import { AuthContext } from '../../../services/AuthContextValue'
import type { RoomGuests } from '../ui/InteractiveComponents/ServicesFooter'
import type { Stay } from './shared'

export type GuestDetails = {
    firstName: string
    lastName: string
    email: string
    phoneChoice: string
    customPhoneNumber: string
    paymentMethod: string
    privacyAccepted: boolean
}

export const emptyGuestDetails = (): GuestDetails => ({
    firstName: '',
    lastName: '',
    email: '',
    phoneChoice: 'new',
    customPhoneNumber: '',
    paymentMethod: 'GCash',
    privacyAccepted: false,
})

type GuestCounterProps = {
    label: string
    value: number
    min: number
    onChange: (value: number) => void
}

const GuestCounter = ({ label, value, min, onChange }: GuestCounterProps) => (
    <div className="flex items-center gap-2">
        <span className="font-poppins text-xs text-slate-500">{label}</span>
        <button
            type="button"
            onClick={() => onChange(Math.max(min, value - 1))}
            disabled={value <= min}
            aria-label={`Decrease ${label.toLowerCase()}`}
            className="grid size-9 place-items-center rounded-md border border-slate-200 text-slate-600 transition hover:border-[#006dfc]/40 hover:text-[#006dfc] disabled:cursor-not-allowed disabled:opacity-40"
        >
            <Minus className="size-3.5" aria-hidden="true" />
        </button>
        <strong className="w-5 text-center font-jakarta text-sm font-bold tabular-nums text-slate-950">
            {value}
        </strong>
        <button
            type="button"
            onClick={() => onChange(value + 1)}
            aria-label={`Increase ${label.toLowerCase()}`}
            className="grid size-9 place-items-center rounded-md border border-slate-200 text-slate-600 transition hover:border-[#006dfc]/40 hover:text-[#006dfc]"
        >
            <Plus className="size-3.5" aria-hidden="true" />
        </button>
    </div>
)

type GuestDetailsStepProps = {
    details: GuestDetails
    onChange: (next: GuestDetails) => void
    onReady: (normalizedPhone: string) => void
    rooms: { room: RoomGuests; stay: Stay; index: number }[]
    onRoomGuestChange: (stayId: string, patch: Partial<RoomGuests>) => void
}

const GuestDetailsStep = ({
    details,
    onChange,
    onReady,
    rooms,
    onRoomGuestChange,
}: GuestDetailsStepProps) => {
    const auth = useContext(AuthContext)
    const user = auth?.user ?? null
    const setUser = auth?.setUser ?? (() => {})
    const formRef = useRef<HTMLFormElement>(null)
    const [showCancellationPolicy, setShowCancellationPolicy] = useState(false)
    const [pendingNumber, setPendingNumber] = useState('')
    const [savePromptNumber, setSavePromptNumber] = useState('')
    const [isSavingPhone, setIsSavingPhone] = useState(false)
    const [savePhoneError, setSavePhoneError] = useState('')
    const [error, setError] = useState('')

    const savedNumbers = useMemo(() => user?.phone_numbers ?? [], [user])
    const defaultSavedNumber =
        savedNumbers.find((phone) => phone.is_primary) ?? savedNumbers[0]

    useEffect(() => {
        if (!user) return

        onChange({
            ...details,
            firstName: details.firstName || user.firstname || '',
            lastName: details.lastName || user.lastname || '',
            email: details.email || user.email || '',
            phoneChoice:
                details.phoneChoice === 'new' && defaultSavedNumber
                    ? String(defaultSavedNumber.id)
                    : details.phoneChoice,
        })
        // Prefill only when the logged-in user changes, never on every render.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.id, defaultSavedNumber?.id])

    const usingSavedNumber = details.phoneChoice !== 'new'
    const selectedSavedNumber = usingSavedNumber
        ? savedNumbers.find((phone) => String(phone.id) === details.phoneChoice)
        : undefined
    const contactPhone = usingSavedNumber
        ? (selectedSavedNumber?.phone_number ?? '')
        : details.customPhoneNumber.trim()
    const patch = (next: Partial<GuestDetails>) => {
        onChange({ ...details, ...next })
        setError('')
    }

    const continueToConfirmation = () => {
        if (!formRef.current?.reportValidity()) return

        const normalized = normalizePhoneNumber(contactPhone)
        if (!normalized) {
            setError('Enter a valid 10-digit PH mobile number starting with 9.')
            return
        }

        setError('')
        setPendingNumber(normalized)
        setShowCancellationPolicy(true)
    }

    const handlePolicyContinue = async () => {
        const normalized = pendingNumber
        setShowCancellationPolicy(false)
        setPendingNumber('')
        if (!normalized) return

        if (user && savedNumbers.length === 0) {
            setSavePhoneError('')
            setSavePromptNumber(normalized)
            return
        }

        onReady(normalized)
    }

    const savePhoneAndContinue = async () => {
        if (!savePromptNumber) return

        setIsSavingPhone(true)
        setSavePhoneError('')

        try {
            const response = await addAccountPhoneNumber(savePromptNumber)
            setUser(response.data.user)
            setSavePromptNumber('')
            onReady(savePromptNumber)
        } catch (saveError) {
            setSavePhoneError(
                getApiErrorMessage(
                    saveError,
                    'Unable to save this phone number. Please try again.',
                ),
            )
        } finally {
            setIsSavingPhone(false)
        }
    }

    return (
        <section aria-labelledby="guest-details-heading" className="min-w-0">
            <header className="mb-5">
                <h2
                    id="guest-details-heading"
                    className="font-jakarta text-lg font-bold tracking-[-0.02em] text-[#171717] sm:text-xl lg:text-2xl"
                >
                    Guest details
                </h2>
                <p className="mt-1.5 max-w-2xl font-poppins text-[13px] leading-relaxed text-slate-500 sm:text-sm lg:text-base">
                    {user
                        ? 'Your name and email are prefilled from your account. Confirm your contact number and payment method.'
                        : 'Enter the contact details for this booking.'}
                </p>
            </header>

            <form
                ref={formRef}
                onSubmit={(event) => {
                    event.preventDefault()
                    continueToConfirmation()
                }}
                className="space-y-5"
            >
                <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)] sm:p-5">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <label className="block space-y-1">
                            <span className="block text-xs font-medium text-slate-700 sm:text-sm">
                                First name <span aria-hidden="true">*</span>
                            </span>
                            <input
                                required
                                autoComplete="given-name"
                                value={details.firstName}
                                onChange={(event) => patch({ firstName: event.target.value })}
                                readOnly={Boolean(user?.firstname)}
                                className="min-h-12 w-full rounded-md border border-slate-200 bg-white px-3 text-base text-slate-800 outline-none focus:border-[#006dfc] focus:ring-1 focus:ring-[#006dfc] read-only:bg-slate-50 sm:text-sm"
                            />
                        </label>
                        <label className="block space-y-1">
                            <span className="block text-xs font-medium text-slate-700 sm:text-sm">
                                Last name <span aria-hidden="true">*</span>
                            </span>
                            <input
                                required
                                autoComplete="family-name"
                                value={details.lastName}
                                onChange={(event) => patch({ lastName: event.target.value })}
                                readOnly={Boolean(user?.lastname)}
                                className="min-h-12 w-full rounded-md border border-slate-200 bg-white px-3 text-base text-slate-800 outline-none focus:border-[#006dfc] focus:ring-1 focus:ring-[#006dfc] read-only:bg-slate-50 sm:text-sm"
                            />
                        </label>
                        <label className="block space-y-1 sm:col-span-2">
                            <span className="block text-xs font-medium text-slate-700 sm:text-sm">
                                Email <span aria-hidden="true">*</span>
                            </span>
                            <input
                                required
                                type="email"
                                autoComplete="email"
                                value={details.email}
                                onChange={(event) => patch({ email: event.target.value })}
                                readOnly={Boolean(user?.email)}
                                className="min-h-12 w-full rounded-md border border-slate-200 bg-white px-3 text-base text-slate-800 outline-none focus:border-[#006dfc] focus:ring-1 focus:ring-[#006dfc] read-only:bg-slate-50 sm:text-sm"
                            />
                        </label>
                    </div>

                    <div className="mt-4 space-y-1">
                        <span className="block text-xs font-medium text-slate-700 sm:text-sm">
                            Phone number <span aria-hidden="true">*</span>
                        </span>
                        {savedNumbers.length > 0 ? (
                            <>
                                <select
                                    aria-label="Phone number"
                                    value={details.phoneChoice}
                                    onChange={(event) => patch({ phoneChoice: event.target.value })}
                                    className="min-h-12 w-full rounded-md border border-slate-200 bg-white px-3 text-base text-slate-800 outline-none focus:border-[#006dfc] focus:ring-1 focus:ring-[#006dfc] sm:text-sm"
                                >
                                    {savedNumbers.map((phone) => (
                                        <option key={phone.id} value={String(phone.id)}>
                                            {formatPhoneNumber(phone.phone_number)}
                                            {phone.is_primary ? ' (Primary)' : ''}
                                            {phone.verified_at ? ' · Verified' : ''}
                                        </option>
                                    ))}
                                    <option value="new">Use another number</option>
                                </select>
                                {!usingSavedNumber && (
                                    <PhoneNumberInput
                                        value={details.customPhoneNumber}
                                        onChange={(value) => patch({ customPhoneNumber: value })}
                                        ariaLabel="New phone number"
                                        required
                                        className="min-h-12 rounded-md"
                                    />
                                )}
                            </>
                        ) : (
                            <PhoneNumberInput
                                value={details.customPhoneNumber}
                                onChange={(value) => patch({ customPhoneNumber: value })}
                                ariaLabel="Phone number"
                                required
                                className="min-h-12 rounded-md"
                            />
                        )}
                        <p className="font-poppins text-[13px] leading-relaxed text-slate-500 sm:text-sm">
                            Use your 10-digit PH mobile number (starting with 9). The +63
                            prefix is added automatically.
                        </p>
                    </div>
                </div>

                {rooms.length > 0 && (
                    <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)] sm:p-5">
                        <h3 className="font-jakarta text-sm font-semibold text-slate-900 sm:text-base">
                            Guests per room
                        </h3>
                        <p className="mt-1 font-poppins text-[13px] text-slate-500 sm:text-sm">
                            Adjust each room’s guests here. Room rates update automatically.
                        </p>
                        <div className="mt-3 divide-y divide-slate-100">
                            {rooms.map(({ room, stay, index }) => (
                                <div
                                    key={`${stay.id}-${index}`}
                                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                                >
                                    <div className="min-w-0">
                                        <p className="break-words font-jakarta text-[13px] font-semibold text-slate-950 sm:text-sm">
                                            {stay.title}
                                        </p>
                                        <p className="mt-0.5 font-poppins text-[11px] text-slate-500">
                                            Room {index + 1}
                                        </p>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-3">
                                        <GuestCounter
                                            label="Adults"
                                            value={room.adults}
                                            min={1}
                                            onChange={(value) =>
                                                onRoomGuestChange(stay.id, { adults: value })
                                            }
                                        />
                                        <GuestCounter
                                            label="Kids"
                                            value={room.kids}
                                            min={0}
                                            onChange={(value) =>
                                                onRoomGuestChange(stay.id, { kids: value })
                                            }
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                <label className="flex min-h-11 items-start gap-3 font-poppins text-[13px] leading-relaxed text-slate-600 sm:text-sm">
                    <input
                        required
                        type="checkbox"
                        checked={details.privacyAccepted}
                        onChange={(event) => patch({ privacyAccepted: event.target.checked })}
                        className="mt-0.5 size-5 shrink-0 accent-[#006dfc]"
                    />
                    <span>
                        I have read the information regarding the handling of my personal
                        data and I agree.{' '}
                        <a href="/privacy" className="font-semibold text-[#006dfc] underline underline-offset-2">
                            Privacy Policy
                        </a>
                    </span>
                </label>

                {error && (
                    <p
                        role="alert"
                        className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-3 font-poppins text-[13px] leading-relaxed text-rose-800 sm:text-sm"
                    >
                        {error}
                    </p>
                )}

                <button
                    type="submit"
                    className="min-h-12 w-full rounded-lg bg-[#006dfc] px-4 text-[13px] font-semibold text-white shadow-[0_4px_12px_rgba(8,117,249,0.3)] transition hover:bg-[#005bd4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc] sm:text-sm"
                >
                    Confirmation
                </button>
            </form>

            <CancellationPolicyModal
                open={showCancellationPolicy}
                onContinue={() => void handlePolicyContinue()}
                onClose={() => {
                    setShowCancellationPolicy(false)
                    setPendingNumber('')
                }}
            />

            {savePromptNumber && (
                <SavePhoneModal
                    phoneNumber={formatPhoneNumber(savePromptNumber)}
                    loading={isSavingPhone}
                    error={savePhoneError}
                    onClose={() => {
                        if (!isSavingPhone) {
                            setSavePromptNumber('')
                            setSavePhoneError('')
                            onReady(savePromptNumber)
                        }
                    }}
                    onContinue={() => void savePhoneAndContinue()}
                />
            )}
        </section>
    )
}

export default GuestDetailsStep
