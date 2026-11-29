import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import ServicesFooter, {
    type RoomGuests,
} from '../ui/InteractiveComponents/ServicesFooter'
import HomeAvailabilityPanel from '../ui/InteractiveComponents/HomeAvailabilityPanel'
import ServiceReviews from '../ui/InteractiveComponents/ServiceReviews'
import BookingStepper, { BOOKING_STEPS } from '../services/BookingStepper'
import ServicesStepperFooter from '../services/ServicesStepperFooter'
import AddOnsStep from '../services/AddOnsStep'
import GuestDetailsStep, {
    type GuestDetails,
    emptyGuestDetails,
} from '../services/GuestDetailsStep'
import ConfirmationStep from '../services/ConfirmationStep'
import RoomSelectionRow from '../services/RoomSelectionRow'
import BookingDetailsPanel from '../services/BookingDetailsPanel'
import { money } from '../../../lib/format'
import { getReservationPrice } from '../../../lib/reservation'
import {
    fieldsFromStay,
    formatPaidDays,
    formatStayDateTime,
    getStayWindow,
    isPastInstant,
    paidDayStartDates,
    phtToday,
    type StayDateFields,
} from '../../../lib/stayDateTime'
import {
    getAvailabilityForRange,
    getBlockedDates,
    wholeVillaIsBooked,
} from '../../../services/availabilityService'
import { getServices } from '../../../services/serviceService'
import { getActivities } from '../../../services/activityService'
import { createBooking } from '../../../services/bookingService'
import { getApiErrorMessage } from '../../../lib/apiError'
import { AuthContext } from '../../../services/AuthContextValue'
import type {
    Activity,
    SelectedAddOn,
    Service,
} from '../../../services/types'
const wholeVilla = 'https://res.cloudinary.com/ql4hruc3/image/upload/v1795364279/villacorz/ui/src/assets/images/wholevilla.png'
import { ReservationView } from '../services/ReservationView'
import { RoomDetailView } from '../services/RoomDetailView'
import {
    stayCategoryConflicts,
    stayCategoryConflictMessage,
    toExclusiveStay,
    toStay,
    type ServicesRouteState,
    type Stay,
    type StayCategory,
} from '../services/shared'

const isAbortError = (error: unknown) =>
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'ERR_CANCELED'

export default function Services({
    bookingOnly = false,
    reservationOnly = false,
}: {
    bookingOnly?: boolean
    reservationOnly?: boolean
}) {
    const navigate = useNavigate()
    const location = useLocation()
    const auth = useContext(AuthContext)
    const user = auth?.user ?? null
    const routeState = (location.state as ServicesRouteState | null) ?? null
    const incomingBooking = routeState?.booking
    const incomingReservation = routeState?.reservation
    const reviewServiceId = routeState?.reviewServiceId ?? null
    const [activeFilter, setActiveFilter] = useState<'all' | StayCategory>('all')
    const [showAllRooms, setShowAllRooms] = useState(false)
    const [rooms, setRooms] = useState<{
        key: number
        services: Service[]
        error: string
    } | null>(null)
    const [reloadKey, setReloadKey] = useState(0)
    const services = useMemo(() => rooms?.services ?? [], [rooms])
    const roomsLoading = rooms?.key !== reloadKey
    const roomsError = rooms?.key === reloadKey ? rooms.error : ''
    const [selectedStay, setSelectedStay] = useState<Stay | null>(null)
    const [activePhoto, setActivePhoto] = useState(wholeVilla)
    const [isRoomDetailOpen, setIsRoomDetailOpen] = useState(false)
    const [selectedRoomPhoto, setSelectedRoomPhoto] = useState(
        wholeVilla,
    )
    const [stayFields, setStayFields] = useState<StayDateFields>(() =>
        fieldsFromStay(
            incomingReservation?.checkIn ?? incomingBooking?.checkIn ?? '',
            incomingReservation?.checkOut ?? incomingBooking?.checkOut ?? '',
            incomingReservation?.paidDays ?? incomingBooking?.paidDays,
        ),
    )
    const stayWindow = useMemo(() => getStayWindow(stayFields), [stayFields])
    const checkIn = stayWindow.checkIn
    const checkOut = stayWindow.checkOut
    const paidDays = stayWindow.paidDays
    const availabilityFrom = useMemo(() => phtToday(), [])
    const availabilityTo = useMemo(() => {
        const date = new Date(`${availabilityFrom}T00:00:00Z`)
        date.setUTCDate(date.getUTCDate() + 89)
        return date.toISOString().slice(0, 10)
    }, [availabilityFrom])
    const updateStayFields = (patch: Partial<StayDateFields>) => {
        setStayFields((current) => ({ ...current, ...patch }))
        showNotice('')
        setAvailabilityByServiceId({})
        setAvailabilityError('')
        setCheckingAvailability(false)
    }
    const [roomGuests, setRoomGuests] = useState<RoomGuests[]>(
        incomingReservation?.rooms ??
            incomingBooking?.rooms ?? [{ stayId: null, adults: 2, kids: 0 }],
    )
    const [notice, setNotice] = useState('')
    const [noticeTone, setNoticeTone] = useState<'success' | 'error'>('error')
    const showNotice = (message: string, tone: 'success' | 'error' = 'error') => {
        setNotice(message)
        setNoticeTone(tone)
    }
    const [availabilityByServiceId, setAvailabilityByServiceId] = useState<
        Record<number, boolean>
    >({})
    const [blockedDatesByServiceId, setBlockedDatesByServiceId] = useState<
        Record<string, string[]>
    >({})
    const [availabilityError, setAvailabilityError] = useState('')
    const [blockedDatesError, setBlockedDatesError] = useState('')
    const [checkingAvailability, setCheckingAvailability] = useState(false)
    const availabilityRequestRef = useRef(0)

    const initialStep = Math.min(
        BOOKING_STEPS.length,
        Math.max(
            1,
            routeState?.step ?? (incomingReservation ? 4 : incomingBooking ? 2 : 1),
        ),
    )
    const [step, setStep] = useState(initialStep)
    const [maxReachedStep, setMaxReachedStep] = useState(initialStep)
    const [activities, setActivities] = useState<Activity[]>([])
    const [activitiesLoading, setActivitiesLoading] = useState(false)
    const [activitiesError, setActivitiesError] = useState('')
    const [selectedAddOns, setSelectedAddOns] = useState<SelectedAddOn[]>(
        () => routeState?.addOns ?? [],
    )
    const [guest, setGuest] = useState<GuestDetails>(() => ({
        ...emptyGuestDetails(),
        firstName: user?.firstname ?? '',
        lastName: user?.lastname ?? '',
        email: user?.email ?? '',
    }))
    const [contactPhone, setContactPhone] = useState('')
    const [submitting, setSubmitting] = useState(false)
    const [submitError, setSubmitError] = useState('')
    const idempotencyKeyRef = useRef<string | null>(null)

    useEffect(() => {
        let active = true

        getServices()
            .then((response) => {
                if (!active) return
                setRooms({
                    key: reloadKey,
                    services: response.data.data ?? [],
                    error: '',
                })
            })
            .catch(() => {
                if (!active) return
                setRooms({
                    key: reloadKey,
                    services: [],
                    error: 'Unable to load rooms right now. Please try again.',
                })
            })

        return () => {
            active = false
        }
    }, [reloadKey])

    useEffect(() => {
        if (!reservationOnly) return

        navigate('/services', {
            replace: true,
            state: {
                reservation: incomingReservation ?? undefined,
                step: incomingReservation ? 4 : 1,
            },
        })
    }, [incomingReservation, navigate, reservationOnly])

    useEffect(() => {
        if (bookingOnly || reservationOnly) return

        let active = true
        setActivitiesLoading(true)
        setActivitiesError('')

        getActivities()
            .then((response) => {
                if (!active) return
                setActivities(response.data.data ?? [])
            })
            .catch(() => {
                if (!active) return
                setActivitiesError(
                    'Unable to load activities right now. You can skip this step.',
                )
            })
            .finally(() => {
                if (active) setActivitiesLoading(false)
            })

        return () => {
            active = false
        }
    }, [bookingOnly, reservationOnly])

    const publicRooms = useMemo(
        () =>
            services
                .filter(
                    (service) =>
                        service.kind === 'room' && service.status === 'active',
                )
                .map(toStay),
        [services],
    )

    const exclusiveService = useMemo(
        () =>
            services.find(
                (service) =>
                    service.kind === 'exclusive' && service.status === 'active',
            ) ?? null,
        [services],
    )

    const exclusiveStay = useMemo(
        () =>
            exclusiveService ? toExclusiveStay(exclusiveService) : null,
        [exclusiveService],
    )

    const exclusiveServiceId = exclusiveService?.id ?? null

    if (exclusiveStay && selectedStay === null) {
        setSelectedStay(exclusiveStay)
        setActivePhoto(exclusiveStay.image)
        setSelectedRoomPhoto(exclusiveStay.image)
    }

    const roomChoices = useMemo(
        () =>
            incomingReservation?.roomChoices ??
            [...publicRooms, ...(exclusiveStay ? [exclusiveStay] : [])],
        [incomingReservation, publicRooms, exclusiveStay],
    )

    const selectedRoomIds = useMemo(
        () => roomGuests.flatMap((room) => (room.stayId ? [room.stayId] : [])),
        [roomGuests],
    )
    const hasSelectedRooms = selectedRoomIds.length > 0
    const selectedStays = useMemo(() => {
        return [...new Set(selectedRoomIds)].flatMap((id) => {
            const stay =
                publicRooms.find((room) => room.id === id) ??
                (exclusiveStay?.id === id ? exclusiveStay : null)
            return stay ? [stay] : []
        })
    }, [selectedRoomIds, publicRooms, exclusiveStay])
    useEffect(() => {
        if (services.length === 0 || reservationOnly) return

        const controller = new AbortController()
        let active = true

        Promise.all(
            services.map(async (service) => {
                const response = await getBlockedDates(
                    service.id,
                    availabilityFrom,
                    availabilityTo,
                    controller.signal,
                )
                return [
                    String(service.id),
                    response.data.data.unavailable_dates,
                ] as const
            }),
        )
            .then((entries) => {
                if (!active) return
                setBlockedDatesByServiceId(Object.fromEntries(entries))
                setBlockedDatesError('')
            })
            .catch((error: unknown) => {
                if (!active || isAbortError(error)) return
                setBlockedDatesByServiceId({})
                setBlockedDatesError(
                    'Unable to verify booked dates right now. Please try again.',
                )
            })

        return () => {
            active = false
            controller.abort()
        }
    }, [availabilityFrom, availabilityTo, reservationOnly, services])

    useEffect(() => {
        const requestId = ++availabilityRequestRef.current

        if (!stayWindow.valid || services.length === 0 || reservationOnly) {
            return
        }

        if (isPastInstant(checkIn)) {
            setAvailabilityByServiceId({})
            setAvailabilityError(
                'Check-in time has passed. Choose a later date or time.',
            )
            setCheckingAvailability(false)
            return
        }

        const controller = new AbortController()

        const timer = window.setTimeout(() => {
            setCheckingAvailability(true)
            getAvailabilityForRange(checkIn, paidDays, controller.signal)
                .then((response) => {
                    if (requestId !== availabilityRequestRef.current) return
                    const rooms = response.data.data.rooms
                    const next: Record<number, boolean> = {}
                    for (const room of rooms) {
                        next[room.id] = room.available
                    }
                    if (wholeVillaIsBooked(rooms, exclusiveServiceId)) {
                        for (const choice of roomChoices) {
                            next[Number(choice.id)] = false
                        }
                    }
                    setAvailabilityByServiceId(next)
                    setAvailabilityError('')
                })
                .catch((error: unknown) => {
                    if (isAbortError(error)) return
                    if (requestId !== availabilityRequestRef.current) return
                    setAvailabilityByServiceId({})
                    const status = (
                        error as { response?: { status?: number } }
                    ).response?.status
                    setAvailabilityError(
                        status === 422
                            ? 'Check-in time has passed. Choose a later date or time.'
                            : 'Unable to verify room availability right now. Please try again.',
                    )
                })
                .finally(() => {
                    if (requestId === availabilityRequestRef.current) {
                        setCheckingAvailability(false)
                    }
                })
        }, 250)

        return () => {
            window.clearTimeout(timer)
            controller.abort()
        }
    }, [
        checkIn,
        exclusiveServiceId,
        paidDays,
        reservationOnly,
        roomChoices,
        services,
        stayWindow.valid,
    ])

    const hasDates = stayWindow.valid
    const unavailableRoomIds = useMemo(
        () =>
            availabilityError
                ? roomChoices.map((choice) => choice.id)
                : roomChoices
                      .filter(
                          (choice) =>
                              availabilityByServiceId[Number(choice.id)] === false,
                      )
                      .map((choice) => choice.id),
        [availabilityByServiceId, availabilityError, roomChoices],
    )
    const unavailableDates = useMemo(
        () =>
            [
                ...new Set(
                    selectedRoomIds.flatMap(
                        (id) => blockedDatesByServiceId[id] ?? [],
                    ),
                ),
            ].sort(),
        [blockedDatesByServiceId, selectedRoomIds],
    )
    const unavailableSelectedStays = useMemo(
        () =>
            selectedStays.filter((stay) =>
                unavailableRoomIds.includes(stay.id),
            ),
        [selectedStays, unavailableRoomIds],
    )
    const unavailableSelectedDates = useMemo(
        () =>
            paidDayStartDates(stayFields, paidDays).filter((date) =>
                unavailableDates.includes(date),
            ),
        [stayFields, paidDays, unavailableDates],
    )
    const blockedReason =
        availabilityError ||
        blockedDatesError ||
        (unavailableSelectedStays.length > 0
            ? `${unavailableSelectedStays.map((stay) => stay.title).join(', ')} already booked for these dates. Remove or replace the selected stay.`
            : '') ||
        (unavailableSelectedDates.length > 0
            ? 'One of your selected dates is already booked. Choose another date.'
            : '')

    const bookingSummary = useMemo(() => {
        if (!hasDates || paidDays < 1) {
            return { lines: 0, total: 0 }
        }

        return roomGuests.reduce(
            (summary, room) => {
                if (!room.stayId) return summary
                const stay = roomChoices.find((choice) => choice.id === room.stayId)
                if (!stay) return summary

                const pricing = getReservationPrice(
                    stay,
                    checkIn,
                    paidDays,
                    room.adults + room.kids,
                )

                return {
                    lines: summary.lines + 1,
                    total: summary.total + pricing.total,
                }
            },
            { lines: 0, total: 0 },
        )
    }, [checkIn, hasDates, paidDays, roomChoices, roomGuests])

    const assignedRooms = useMemo(
        () =>
            roomGuests
                .flatMap((room) => {
                    const stay = roomChoices.find(
                        (choice) => choice.id === room.stayId,
                    )
                    return stay ? [{ room, stay }] : []
                })
                .map(({ room, stay }, index) => ({ room, stay, index })),
        [roomChoices, roomGuests],
    )
    const assignedGuestCount = assignedRooms.reduce(
        (total, { room }) => total + room.adults + room.kids,
        0,
    )

    const [resolvedIncomingId, setResolvedIncomingId] = useState<string | null>(
        null,
    )
    const incomingStayId =
        incomingBooking?.rooms.find((room) => room.stayId)?.stayId ?? null

    if (incomingStayId && resolvedIncomingId !== incomingStayId) {
        const match = roomChoices.find((stay) => stay.id === incomingStayId)

        if (match) {
            setResolvedIncomingId(incomingStayId)
            setSelectedStay(match)
            setActivePhoto(match.image)
            setSelectedRoomPhoto(match.image)
        }
    }

    const [resolvedReviewId, setResolvedReviewId] = useState<number | null>(null)

    if (
        reviewServiceId != null &&
        resolvedReviewId !== reviewServiceId &&
        roomChoices.length > 0
    ) {
        const match = roomChoices.find(
            (stay) => stay.id === String(reviewServiceId),
        )

        if (match) {
            setResolvedReviewId(reviewServiceId)
            setSelectedStay(match)
            setActivePhoto(match.image)
            setSelectedRoomPhoto(match.image)
            setIsRoomDetailOpen(true)
        }
    }

    const reviewsAnchorRef = useRef<HTMLDivElement | null>(null)

    useEffect(() => {
        if (resolvedReviewId == null || !isRoomDetailOpen) return

        let settled = false
        const align = () => {
            if (settled) return
            const node = reviewsAnchorRef.current
            if (!node) return
            node.scrollIntoView({ block: 'start' })
            // scroll-mt-24 keeps the anchor ~96px from the top once aligned.
            if (node.getBoundingClientRect().top <= 160) settled = true
        }

        const frame = window.requestAnimationFrame(align)
        const observer = new ResizeObserver(align)
        if (reviewsAnchorRef.current) observer.observe(reviewsAnchorRef.current)
        // The reviews load asynchronously, so keep re-aligning while the
        // section grows, then stop so later changes never move the page.
        const timeout = window.setTimeout(() => {
            align()
            settled = true
            observer.disconnect()
        }, 1500)

        return () => {
            window.cancelAnimationFrame(frame)
            window.clearTimeout(timeout)
            observer.disconnect()
        }
    }, [isRoomDetailOpen, resolvedReviewId])

    const selectStay = (stay: Stay) => {
        setSelectedStay(stay)
        setActivePhoto(stay.image)
        setSelectedRoomPhoto(stay.image)
        showNotice('')
        setIsRoomDetailOpen(true)
    }

    const reserveStay = (stay: Stay) => {
        const alreadySelectedIndex = roomGuests.findIndex(
            (room) => room.stayId === stay.id,
        )
        if (alreadySelectedIndex !== -1) {
            showNotice(
                `${stay.title} is already selected in Room ${alreadySelectedIndex + 1}.`,
            )
            return
        }

        if (stayCategoryConflicts(stay, selectedStays)) {
            showNotice(stayCategoryConflictMessage(stay))
            return
        }

        setRoomGuests((current) => {
            if (current.length === 0) {
                return [{ stayId: stay.id, adults: 2, kids: 0 }]
            }

            const empty = current.findIndex((room) => !room.stayId)

            if (empty !== -1) {
                return current.map((room, index) =>
                    index === empty ? { ...room, stayId: stay.id } : room,
                )
            }

            return [...current, { stayId: stay.id, adults: 2, kids: 0 }]
        })
        showNotice(
            bookingOnly
                ? `${stay.title} added. Check availability to edit your booking.`
                : `${stay.title} added. Choose your dates next.`,
            'success',
        )
    }

    const removeStayFromBooking = (stay: Stay) => {
        setRoomGuests((current) =>
            current.filter((room) => room.stayId !== stay.id),
        )
        showNotice(`${stay.title} removed from your booking.`, 'success')
    }

    const updateRoomGuest = (stayId: string, patch: Partial<RoomGuests>) => {
        setRoomGuests((current) =>
            current.map((room) =>
                room.stayId === stayId
                    ? {
                          ...room,
                          ...patch,
                          adults: Math.max(1, patch.adults ?? room.adults),
                          kids: Math.max(0, patch.kids ?? room.kids),
                      }
                    : room,
            ),
        )
    }

    const toggleStayReservation = (stay: Stay) => {
        if (selectedRoomIds.includes(stay.id)) {
            removeStayFromBooking(stay)
            return
        }

        reserveStay(stay)
    }

    const handleCheckAvailability = () => {
        if (!hasSelectedRooms) {
            showNotice(
                bookingOnly
                    ? 'Choose an available room above first.'
                    : 'Choose a room before choosing dates.',
            )
            return
        }

        if (!stayWindow.valid) {
            showNotice(stayWindow.error)
            return
        }

        if (checkingAvailability) {
            showNotice('Checking live availability. Please wait.')
            return
        }

        if (availabilityError || blockedDatesError) {
            showNotice(
                availabilityError ||
                    blockedDatesError ||
                    'Unable to verify availability. Please try again.',
            )
            return
        }

        if (blockedReason) {
            showNotice(blockedReason)
            return
        }

        if (bookingOnly) {
            navigate('/services', {
                state: {
                    booking: {
                        checkIn,
                        checkOut,
                        paidDays,
                        rooms: roomGuests,
                    },
                } satisfies ServicesRouteState,
            })
            return
        }

        showNotice('')
        navigate('/reservation', {
            state: {
                    reservation: {
                        checkIn,
                        checkOut,
                        paidDays,
                        rooms: roomGuests,
                        roomChoices,
                    },
            } satisfies ServicesRouteState,
        })
    }

    const canContinueFromDates =
        stayWindow.valid &&
        !checkingAvailability &&
        !availabilityError &&
        !blockedDatesError &&
        !isPastInstant(checkIn)

    const goToStep = (target: number) => {
        const destination = Math.min(
            BOOKING_STEPS.length,
            Math.max(1, target),
        )

        if (destination <= step) {
            setStep(destination)
            setSubmitError('')
            showNotice('')
            return
        }

        for (let next = Math.min(step + 1, maxReachedStep + 1); next <= destination; next += 1) {
            if (next === 2 && !canContinueFromDates) {
                showNotice(
                    stayWindow.error ||
                        availabilityError ||
                        blockedDatesError ||
                        'Choose valid dates and wait for availability to finish.',
                )
                setStep(1)
                return
            }
            if (next === 3 && !hasSelectedRooms) {
                showNotice('Choose at least one room before continuing.')
                setStep(2)
                return
            }
            if (
                next === 5 &&
                (!contactPhone ||
                    !guest.firstName.trim() ||
                    !guest.lastName.trim() ||
                    !guest.email.trim())
            ) {
                showNotice('Complete your guest details before confirming.')
                setStep(4)
                return
            }
        }

        setStep(destination)
        setMaxReachedStep((current) => Math.max(current, destination))
        setSubmitError('')
        showNotice('')
    }

    const handleReadyForConfirmation = (normalizedPhone: string) => {
        setContactPhone(normalizedPhone)
        setStep(5)
        setMaxReachedStep((current) => Math.max(current, 5))
        setSubmitError('')
        showNotice('')
    }

    const confirmBooking = async () => {
        if (assignedRooms.length === 0) {
            showNotice('Choose at least one room before confirming.')
            setStep(2)
            return
        }
        if (!contactPhone) {
            setStep(4)
            return
        }
        if (!idempotencyKeyRef.current) {
            idempotencyKeyRef.current = window.crypto.randomUUID()
        }

        setSubmitting(true)
        setSubmitError('')

        try {
            const response = await createBooking(
                {
                    check_in: checkIn,
                    paid_days: paidDays,
                    check_out: checkOut,
                    rooms: assignedRooms.map(({ room, stay }) => ({
                        service_id: Number(stay.id),
                        adults: room.adults,
                        kids: room.kids,
                    })),
                    contact_name: [guest.firstName.trim(), guest.lastName.trim()]
                        .filter(Boolean)
                        .join(' '),
                    contact_email: guest.email.trim(),
                    contact_phone: contactPhone,
                    payment_method: guest.paymentMethod,
                    add_ons: selectedAddOns.map((addOn) => ({
                        activity_id: addOn.activity_id,
                        quantity: addOn.quantity,
                    })),
                },
                idempotencyKeyRef.current,
            )

            navigate(`/payment/${response.data.data.reference}`)
        } catch (error) {
            setSubmitError(
                getApiErrorMessage(
                    error,
                    'Unable to create your booking. Please try again.',
                ),
            )
        } finally {
            setSubmitting(false)
        }
    }

    const handleUnavailableDate = (date: string) => {
        showNotice(`${date} is already booked for this stay. Choose another date.`)
    }

    const roomStepReady =
        canContinueFromDates && hasSelectedRooms && blockedReason === ''

    const footerNext =
        step === 5
            ? {
                  label: 'Confirm booking',
                  disabled: submitting,
                  onClick: () => void confirmBooking(),
              }
            : step === 4
              ? {
                    label: BOOKING_STEPS[4].label,
                    disabled: !contactPhone,
                    onClick: () => goToStep(5),
                }
              : step === 1 || step === 2
                ? {
                      label: BOOKING_STEPS[2].label,
                      disabled: !roomStepReady,
                      onClick: () => goToStep(3),
                  }
                : {
                      label: BOOKING_STEPS[step].label,
                      disabled: false,
                      onClick: () => goToStep(step + 1),
                  }

    const showPublic = activeFilter !== 'exclusive'
    const showExclusive = activeFilter !== 'public'
    const visiblePublicRooms = showAllRooms
        ? publicRooms
        : publicRooms.slice(0, 4)

    const renderStayRow = (stay: Stay) => {
        const assigned = roomGuests.find((room) => room.stayId === stay.id)
        const guests = assigned
            ? assigned.adults + assigned.kids
            : stay.pax ?? 2
        const roomNumber = selectedRoomIds.indexOf(stay.id) + 1 || undefined

        return (
            <RoomSelectionRow
                key={stay.id}
                stay={stay}
                guests={guests}
                roomNumber={roomNumber}
                checkIn={checkIn}
                paidDays={paidDays}
                selected={selectedRoomIds.includes(stay.id)}
                unavailable={unavailableRoomIds.includes(stay.id)}
                reservationBlocked={stayCategoryConflicts(stay, selectedStays)}
                onSelectStay={selectStay}
                onToggleReservation={toggleStayReservation}
                onOpenGuestDetails={() => goToStep(4)}
            />
        )
    }

    return (
        <>
        {reservationOnly && incomingReservation && (
            <ReservationView
                checkIn={incomingReservation.checkIn}
                checkOut={incomingReservation.checkOut}
                paidDays={incomingReservation.paidDays}
                roomGuests={incomingReservation.rooms}
                roomChoices={incomingReservation.roomChoices}
            />
        )}
        {!bookingOnly && !reservationOnly && (
        <main className="min-h-svh overflow-x-clip bg-white px-4 pb-24 pt-24 font-poppins sm:px-6 sm:pt-28 md:px-5 md:pb-20 md:pt-20 lg:px-6 lg:pb-16">
            <div className="mx-auto max-w-7xl">
                <div className="mt-1 md:mt-2">
                    <BookingStepper
                        currentStep={step}
                        maxReachedStep={maxReachedStep}
                        onSelect={goToStep}
                    />
                </div>

                <div className="mt-4">
                    <ServicesStepperFooter
                        fields={stayFields}
                        hasSelectedRooms={hasSelectedRooms}
                        datesEnabled
                        onChange={updateStayFields}
                        checkIn={checkIn}
                        checkOut={checkOut}
                        paidDays={paidDays}
                        roomGuests={roomGuests}
                        setRoomGuests={setRoomGuests}
                        roomChoices={roomChoices}
                        unavailableDates={unavailableDates}
                        onUnavailableDate={handleUnavailableDate}
                        nextLabel={footerNext.label}
                        nextDisabled={footerNext.disabled}
                        onNext={footerNext.onClick}
                        onBrowseRooms={() => goToStep(1)}
                    />
                </div>

                {notice && (
                    <p
                        role="status"
                        className={`mt-3 rounded-lg border px-4 py-3 font-poppins text-[13px] sm:text-sm ${
                            noticeTone === 'success'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : 'border-blue-100 bg-blue-50 text-blue-900'
                        }`}
                    >
                        {notice}
                    </p>
                )}

                {step === 5 ? (
                    <div className="mt-6">
                        {step === 5 && (
                        <ConfirmationStep
                            checkIn={checkIn}
                            checkOut={checkOut}
                            paidDays={paidDays}
                            assignedRooms={assignedRooms}
                            addOns={selectedAddOns}
                            guest={guest}
                            contactPhone={contactPhone}
                            roomTotal={bookingSummary.total}
                            submitting={submitting}
                            submitError={submitError}
                            onConfirm={() => void confirmBooking()}
                            onBack={() => goToStep(4)}
                        />
                    )}
                    </div>
                ) : (
                    <div
                        className={`mt-6 grid gap-6 ${
                            assignedRooms.length > 0
                                ? 'lg:grid-cols-[minmax(0,68%)_minmax(300px,32%)]'
                                : ''
                        }`}
                    >
                        <div className="min-w-0 space-y-6">
                            {step === 1 && (
                        <section aria-labelledby="rooms-step-heading" className="min-w-0">
                            {isRoomDetailOpen && selectedStay && (
                                <div className="mb-5">
                                    <RoomDetailView
                                        stay={selectedStay}
                                        selectedPhoto={selectedRoomPhoto || activePhoto}
                                        isReservationSelected={selectedRoomIds.includes(
                                            selectedStay.id,
                                        )}
                                        reservationBlocked={stayCategoryConflicts(
                                            selectedStay,
                                            selectedStays,
                                        )}
                                        onReserve={() => {
                                            reserveStay(selectedStay)
                                            setIsRoomDetailOpen(false)
                                        }}
                                        onSelectPhoto={setSelectedRoomPhoto}
                                        onBack={() => setIsRoomDetailOpen(false)}
                                    />
                                    <div
                                        id="guest-reviews"
                                        ref={reviewsAnchorRef}
                                        className="mt-4 scroll-mt-24"
                                    >
                                        <ServiceReviews
                                            serviceId={Number(selectedStay.id)}
                                            averageRating={
                                                selectedStay.ratingAverage ?? null
                                            }
                                            reviewsCount={selectedStay.reviewsCount ?? 0}
                                            onReviewChange={() =>
                                                setReloadKey((key) => key + 1)
                                            }
                                        />
                                    </div>
                                </div>
                            )}

                            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-gray-200 pb-3">
                                <div className="min-w-0">
                                    <p className="font-poppins text-[11px] font-semibold uppercase tracking-[0.14em] text-[#006dfc]">
                                        Choose date
                                    </p>
                                    <h2
                                        id="rooms-step-heading"
                                        className="mt-1 font-jakarta text-lg font-bold tracking-[-0.02em] text-[#171717] sm:text-xl"
                                    >
                                        Choose your rooms
                                    </h2>
                                    <p className="mt-1 font-poppins text-[13px] leading-relaxed text-slate-500 sm:text-sm">
                                        Set your dates above, then add a private room or the
                                        whole villa. You can add more than one room.
                                    </p>
                                </div>
                                <div
                                    className="flex flex-wrap gap-2"
                                    aria-label="Filter accommodation"
                                >
                                    {[
                                        { value: 'all', label: 'All' },
                                        { value: 'public', label: 'Private rooms' },
                                        { value: 'exclusive', label: 'Whole villa' },
                                    ].map(({ value, label }) => (
                                        <button
                                            key={value}
                                            type="button"
                                            onClick={() => setActiveFilter(value as 'all' | StayCategory)}
                                            aria-pressed={activeFilter === value}
                                            className={`min-h-11 rounded-full border px-4 py-2 font-poppins text-[13px] font-medium shadow-sm transition sm:text-sm ${
                                                activeFilter === value
                                                    ? 'border-[#006dfc] bg-[#006dfc] text-white'
                                                    : 'border-slate-300/80 bg-white text-slate-700 hover:border-[#006dfc]/50 hover:text-[#006dfc]'
                                            }`}
                                        >
                                            {label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {roomsLoading ? (
                                <div role="status" aria-label="Loading rooms" className="divide-y divide-gray-200">
                                    {[1, 2, 3].map((item) => (
                                        <div key={item} className="h-32 animate-pulse border-b border-gray-200 bg-slate-50" />
                                    ))}
                                </div>
                            ) : roomsError ? (
                                <div role="alert" className="border-b border-gray-200 px-4 py-8 text-center">
                                    <p className="font-poppins text-sm font-medium text-rose-700">{roomsError}</p>
                                    <button
                                        type="button"
                                        onClick={() => setReloadKey((key) => key + 1)}
                                        className="mt-3 min-h-11 rounded-md bg-[#006dfc] px-4 font-poppins text-xs font-semibold text-white hover:bg-[#005bd4]"
                                    >
                                        Try again
                                    </button>
                                </div>
                            ) : publicRooms.length === 0 && !exclusiveStay ? (
                                <p className="border-b border-gray-200 px-4 py-8 text-center font-poppins text-sm text-slate-500">
                                    No rooms are available right now. Please check back soon.
                                </p>
                            ) : (
                                <div className="divide-y divide-gray-200">
                                    {showPublic && visiblePublicRooms.map(renderStayRow)}
                                    {showExclusive && exclusiveStay && renderStayRow(exclusiveStay)}
                                </div>
                            )}

                            {!roomsLoading && !roomsError && !showAllRooms && publicRooms.length > 4 && (
                                <div className="flex justify-center py-4">
                                    <button
                                        type="button"
                                        onClick={() => setShowAllRooms(true)}
                                        className="min-h-11 rounded-full border border-slate-200 px-5 font-poppins text-xs font-semibold text-slate-600 transition hover:border-[#006dfc]/40 hover:text-[#006dfc] sm:text-sm"
                                    >
                                        Show more
                                    </button>
                                </div>
                            )}
                        </section>
                    )}
                    {step === 2 && (
                        <section
                            aria-labelledby="review-rooms-heading"
                            className="rounded-2xl border border-slate-100 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)] sm:p-6"
                        >
                            <h2
                                id="review-rooms-heading"
                                className="font-jakarta text-lg font-bold tracking-[-0.02em] text-[#171717] sm:text-xl"
                            >
                                Review your rooms
                            </h2>
                            <p className="mt-1.5 font-poppins text-[13px] leading-relaxed text-slate-500 sm:text-sm">
                                These are the rooms you chose in Step 1. Use the date
                                and guest controls above to make changes, or go back
                                to the room list.
                            </p>

                            {assignedRooms.length === 0 ? (
                                <p className="mt-4 rounded-xl border border-dashed border-slate-200 p-4 font-poppins text-[13px] leading-relaxed text-slate-500 sm:text-sm">
                                    No rooms selected yet. Go back to Step 1 to add a
                                    private room or the whole villa.
                                </p>
                            ) : (
                                <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-100">
                                    {assignedRooms.map(({ room, stay, index }) => {
                                        const guests = room.adults + room.kids
                                        const lineTotal = hasDates
                                            ? getReservationPrice(
                                                  stay,
                                                  checkIn,
                                                  paidDays,
                                                  guests,
                                              ).total
                                            : null

                                        return (
                                            <li
                                                key={`${stay.id}-${index}`}
                                                className="flex min-w-0 items-start gap-3 p-3"
                                            >
                                                <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-[#eff6ff] font-jakarta text-xs font-semibold tabular-nums text-[#006dfc] ring-1 ring-inset ring-[#d7e6ff]">
                                                    {String(index + 1).padStart(2, '0')}
                                                </span>
                                                <img
                                                    src={stay.image || wholeVilla}
                                                    alt=""
                                                    loading="lazy"
                                                    className="size-12 shrink-0 rounded-lg object-cover ring-1 ring-inset ring-black/5"
                                                />
                                                <div className="min-w-0 flex-1">
                                                    <p className="break-words font-jakarta text-xs leading-relaxed text-slate-950 sm:text-sm">
                                                        {stay.title}
                                                    </p>
                                                    <p className="mt-1 font-poppins text-[13px] leading-relaxed text-slate-500">
                                                        {stay.category === 'exclusive'
                                                            ? 'Whole villa'
                                                            : 'Private room'}{' '}
                                                        Â· {guests} guest
                                                        {guests === 1 ? '' : 's'}
                                                    </p>
                                                    {unavailableRoomIds.includes(stay.id) && (
                                                        <p className="mt-1 font-poppins text-[13px] leading-relaxed text-rose-600">
                                                            Unavailable for these dates
                                                        </p>
                                                    )}
                                                </div>
                                                {lineTotal !== null && (
                                                    <strong className="shrink-0 font-jakarta text-xs font-semibold tabular-nums text-slate-900 sm:text-sm">
                                                        {money(lineTotal)}
                                                    </strong>
                                                )}
                                            </li>
                                        )
                                    })}
                                </ul>
                            )}

                            {bookingSummary.lines > 0 && (
                                <div
                                    aria-live="polite"
                                    className="mt-4 flex items-end justify-between gap-3 border-t border-slate-100 pt-4"
                                >
                                    <div className="min-w-0">
                                        <p className="font-poppins text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                                            Estimated total
                                        </p>
                                        <p className="mt-1 font-poppins text-[13px] leading-relaxed text-slate-500">
                                            {bookingSummary.lines} room
                                            {bookingSummary.lines === 1 ? '' : 's'} Â·{' '}
                                            {assignedGuestCount} guest
                                            {assignedGuestCount === 1 ? '' : 's'}
                                        </p>
                                    </div>
                                    <strong className="shrink-0 font-jakarta text-xl font-semibold tracking-[-0.02em] tabular-nums text-[#006dfc]">
                                        {money(bookingSummary.total)}
                                    </strong>
                                </div>
                            )}

                            <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                <button
                                    type="button"
                                    onClick={() => goToStep(1)}
                                    className="min-h-12 rounded-lg border border-slate-200 bg-white px-5 font-poppins text-[13px] font-semibold text-slate-600 transition hover:border-[#006dfc]/40 hover:text-[#006dfc] sm:text-sm"
                                >
                                    Back to rooms
                                </button>
                                <button
                                    type="button"
                                    disabled={!roomStepReady}
                                    onClick={() => goToStep(3)}
                                    className="inline-flex min-h-12 items-center justify-center rounded-lg bg-[#006dfc] px-5 font-poppins text-[13px] font-semibold text-white transition hover:bg-[#005bd4] disabled:cursor-not-allowed disabled:bg-slate-300 sm:text-sm"
                                >
                                    Add-ons &amp; Activities
                                </button>
                            </div>
                        </section>
                    )}
                    {step === 3 && (
                        <>
                            <AddOnsStep
                                activities={activities}
                                loading={activitiesLoading}
                                error={activitiesError}
                                selected={selectedAddOns}
                                onChange={setSelectedAddOns}
                                onSkip={() => goToStep(4)}
                            />
                            <div className="flex justify-end">
                                <button
                                    type="button"
                                    onClick={() => goToStep(4)}
                                    className="inline-flex min-h-12 items-center justify-center rounded-lg bg-[#006dfc] px-5 font-poppins text-[13px] font-semibold text-white transition hover:bg-[#005bd4] sm:text-sm"
                                >
                                    Guest Details
                                </button>
                            </div>
                        </>
                    )}

                    {step === 4 && (
                        <div className="mx-auto max-w-3xl">
                            <GuestDetailsStep
                                details={guest}
                                onChange={setGuest}
                                onReady={handleReadyForConfirmation}
                                rooms={assignedRooms}
                                onRoomGuestChange={updateRoomGuest}
                            />
                            <button
                                type="button"
                                onClick={() => goToStep(3)}
                                className="mt-3 min-h-11 rounded-lg border border-slate-200 bg-white px-5 font-poppins text-[13px] font-semibold text-slate-600 transition hover:border-[#006dfc]/40 hover:text-[#006dfc] sm:text-sm"
                            >
                                Back to add-ons
                            </button>
                        </div>
                    )}

                        </div>                        {assignedRooms.length > 0 && (
                            <BookingDetailsPanel
                                assignedRooms={assignedRooms}
                                checkIn={checkIn}
                                checkOut={checkOut}
                                paidDays={paidDays}
                                total={bookingSummary.total}
                                guest={guest}
                                onPaymentChange={(paymentMethod) =>
                                    setGuest((current) => ({
                                        ...current,
                                        paymentMethod,
                                    }))
                                }
                                onRemove={removeStayFromBooking}
                                onBackToRooms={() => goToStep(1)}
                            />
                        )}                    </div>
                )}
            </div>
        </main>
        )}
        {!bookingOnly && incomingBooking && (
            <section
                aria-live="polite"
                className="mx-auto mt-24 max-w-7xl px-4 pt-6 font-poppins sm:px-7"
            >
                <p className="rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 font-poppins text-[13px] text-blue-900 sm:text-sm md:text-xs lg:text-base">
                    <strong className="font-jakarta">Booking request:</strong>{' '}
                    {formatStayDateTime(incomingBooking.checkIn)}
                    {' – '}
                    {formatStayDateTime(incomingBooking.checkOut)}
                    {' · '}
                    {formatPaidDays(incomingBooking.paidDays)}
                    {' · '}
                    {incomingBooking.rooms.reduce((total, room) => total + room.adults, 0)} adults,{' '}
                    {incomingBooking.rooms.reduce((total, room) => total + room.kids, 0)} kids
                    {' · '}
                    {incomingBooking.rooms.filter((room) => room.stayId).length} room choices selected.
                </p>
            </section>
        )}
        {bookingOnly && (
            <ServicesFooter
                fields={stayFields}
                hasSelectedRooms={hasSelectedRooms}
                datesEnabled={bookingOnly}
                onChange={updateStayFields}
                checkIn={checkIn}
                checkOut={checkOut}
                paidDays={paidDays}
                roomGuests={roomGuests}
                setRoomGuests={setRoomGuests}
                roomChoices={roomChoices}
                notice={notice}
                unavailableRoomIds={unavailableRoomIds}
                unavailableDates={unavailableDates}
                blockedReason={blockedReason}
                checkingAvailability={checkingAvailability}
                onUnavailableDate={handleUnavailableDate}
                onCheckAvailability={handleCheckAvailability}
                onBrowseRooms={() => navigate('/services')}
                availabilityResults={
                    bookingOnly && hasDates ? (
                        <HomeAvailabilityPanel
                            checkIn={checkIn}
                            paidDays={paidDays}
                            choices={roomChoices}
                            availabilityByServiceId={availabilityByServiceId}
                            selectedRoomIds={selectedRoomIds}
                            selectedStays={selectedStays}
                            checkingAvailability={checkingAvailability}
                            availabilityError={availabilityError}
                            roomsLoading={roomsLoading}
                            roomsError={roomsError}
                            onToggleRoom={toggleStayReservation}
                        />
                    ) : undefined
                }
            />
        )}
        </>
    )
}

