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
    GUEST_DETAILS_FORM_ID,
    type GuestDetails,
    emptyGuestDetails,
} from '../services/GuestDetailsStep'
import BookingPaymentStep from '../services/BookingPaymentStep'
import RoomSelectionRow from '../services/RoomSelectionRow'
import BookingDetailsPanel from '../services/BookingDetailsPanel'
import { getReservationPrice } from '../../../lib/reservation'
import {
    DEFAULT_CHECK_IN_TIME,
    fieldsFromStay,
    formatPaidDays,
    formatStayDateTime,
    getStayWindow,
    isPastInstant,
    paidDayStartDates,
    phtDateTimeToIso,
    phtToday,
    type StayDateFields,
} from '../../../lib/stayDateTime'
import {
    firstBlockingInterval,
    getAvailabilityForRange,
    getBlockedDates,
    intervalBlocksStay,
    wholeVillaIsBooked,
    type BlockingInterval,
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
        setBlockedIntervalsByServiceId({})
        setAvailabilityError('')
        setCheckingAvailability(false)
        setRoomsConfirmed(false)
        setCreatedBookingReference(null)
        idempotencyKeyRef.current = null
    }

    const resetBookingFlow = () => {
        setStayFields(fieldsFromStay('', '', undefined))
        setRoomGuests([{ stayId: null, adults: 2, kids: 0 }])
        setStep(1)
        setMaxReachedStep(1)
        setRoomsConfirmed(false)
        setSelectedAddOns([])
        setGuest({
            ...emptyGuestDetails(),
            firstName: user?.firstname ?? '',
            lastName: user?.lastname ?? '',
            email: user?.email ?? '',
        })
        setContactPhone('')
        setPaymentDetail('No mobile number linked')
        setSubmitting(false)
        setCreatedBookingReference(null)
        idempotencyKeyRef.current = null
        setNotice('')
        setNoticeTone('error')
        setAvailabilityByServiceId({})
        setBlockedDatesByServiceId({})
        setBlockedWindowsByServiceId({})
        setBlockedIntervalsByServiceId({})
        setAvailabilityError('')
        setBlockedDatesError('')
        setCheckingAvailability(false)
        setSelectedStay(null)
        setIsRoomDetailOpen(false)
        navigate('/services', { replace: true, state: null })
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
    const [blockedWindowsByServiceId, setBlockedWindowsByServiceId] = useState<
        Record<string, BlockingInterval[]>
    >({})
    const [blockedIntervalsByServiceId, setBlockedIntervalsByServiceId] =
        useState<Record<number, BlockingInterval[]>>({})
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
    const [roomsConfirmed, setRoomsConfirmed] = useState(false)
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
    const [paymentDetail, setPaymentDetail] = useState('No mobile number linked')
    const [submitting, setSubmitting] = useState(false)
    const [createdBookingReference, setCreatedBookingReference] = useState<
        string | null
    >(null)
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
                return {
                    id: String(service.id),
                    dates: response.data.data.unavailable_dates ?? [],
                    windows: Array.isArray(response.data.data.unavailable_windows)
                        ? response.data.data.unavailable_windows
                        : null,
                }
            }),
        )
            .then((entries) => {
                if (!active) return
                setBlockedDatesByServiceId(
                    Object.fromEntries(entries.map((entry) => [entry.id, entry.dates])),
                )
                setBlockedWindowsByServiceId(
                    Object.fromEntries(
                        entries
                            .filter(
                                (entry): entry is typeof entry & { windows: BlockingInterval[] } =>
                                    entry.windows !== null,
                            )
                            .map((entry) => [entry.id, entry.windows]),
                    ),
                )
                setBlockedDatesError('')
            })
            .catch((error: unknown) => {
                if (!active || isAbortError(error)) return
                setBlockedDatesByServiceId({})
                setBlockedWindowsByServiceId({})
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
                    const intervals: Record<number, BlockingInterval[]> = {}
                    for (const room of rooms) {
                        next[room.id] = room.available
                        intervals[room.id] = room.blocked_intervals ?? []
                    }
                    if (wholeVillaIsBooked(rooms, exclusiveServiceId)) {
                        const villaIntervals =
                            intervals[Number(exclusiveServiceId)] ?? []
                        for (const choice of roomChoices) {
                            const choiceId = Number(choice.id)
                            next[choiceId] = false
                            if (!intervals[choiceId]?.length) {
                                intervals[choiceId] = villaIntervals
                            }
                        }
                    }
                    setAvailabilityByServiceId(next)
                    setBlockedIntervalsByServiceId(intervals)
                    setAvailabilityError('')
                })
                .catch((error: unknown) => {
                    if (isAbortError(error)) return
                    if (requestId !== availabilityRequestRef.current) return
                    setAvailabilityByServiceId({})
                    setBlockedIntervalsByServiceId({})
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
    const datesReadyForRooms = !bookingOnly && hasDates
    const candidateDates = useMemo(
        () =>
            Array.from({ length: 90 }, (_, index) => {
                const date = new Date(`${availabilityFrom}T00:00:00Z`)
                date.setUTCDate(date.getUTCDate() + index)
                return date.toISOString().slice(0, 10)
            }),
        [availabilityFrom],
    )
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
    const unavailableDates = useMemo(() => {
        const datesForService = (serviceId: number | string): string[] => {
            const key = String(serviceId)

            if (Object.prototype.hasOwnProperty.call(blockedWindowsByServiceId, key)) {
                const checkInTime = stayFields.checkInTime || DEFAULT_CHECK_IN_TIME

                return candidateDates.filter((date) => {
                    const candidateCheckIn = phtDateTimeToIso(date, checkInTime)

                    if (!candidateCheckIn || isPastInstant(candidateCheckIn)) {
                        return false
                    }

                    return (blockedWindowsByServiceId[key] ?? []).some(
                        (interval) =>
                            intervalBlocksStay(candidateCheckIn, paidDays, interval),
                    )
                })
            }

            return blockedDatesByServiceId[key] ?? []
        }

        const selectedKeys = selectedRoomIds.map(String)

        if (selectedKeys.length > 0) {
            return [
                ...new Set(selectedKeys.flatMap((id) => datesForService(id))),
            ].sort()
        }

        const choiceKeys = roomChoices.map((choice) => String(choice.id))

        if (choiceKeys.length === 0) {
            return []
        }

        return candidateDates.filter((date) =>
            choiceKeys.every((id) => datesForService(id).includes(date)),
        )
    }, [
        blockedDatesByServiceId,
        blockedWindowsByServiceId,
        candidateDates,
        paidDays,
        roomChoices,
        selectedRoomIds,
        stayFields.checkInTime,
    ])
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
    const conflictInterval = unavailableSelectedStays
        .flatMap((stay) => blockedIntervalsByServiceId[Number(stay.id)] ?? [])
        .find((interval) => intervalBlocksStay(checkIn, paidDays, interval))
        ?? firstBlockingInterval(
            unavailableSelectedStays.flatMap(
                (stay) => blockedIntervalsByServiceId[Number(stay.id)] ?? [],
            ),
            checkIn,
            paidDays,
        )
    const conflictTimeRange = conflictInterval
        ? ` from ${formatStayDateTime(conflictInterval.check_in, {
              month: 'short',
              day: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
          })} to ${formatStayDateTime(conflictInterval.check_out, {
              month: 'short',
              day: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
          })}`
        : ' for these dates and times'
    const blockedReason =
        availabilityError ||
        blockedDatesError ||
        (unavailableSelectedStays.length > 0
            ? `${unavailableSelectedStays.map((stay) => stay.title).join(', ')} already booked${conflictTimeRange}. Remove or replace the selected stay.`
            : '') ||
        (unavailableSelectedDates.length > 0
            ? `One of your selected dates at ${stayFields.checkInTime || DEFAULT_CHECK_IN_TIME} is already booked. Choose another date or time.`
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
        if (!bookingOnly && !hasDates) {
            showNotice('Choose your dates before adding a room.')
            return
        }

        if (hasDates) {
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

            if (unavailableRoomIds.includes(stay.id)) {
                showNotice(
                    `${stay.title} is already booked for this check-in time and stay. Choose another date or time.`,
                )
                return
            }
        }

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
        setRoomsConfirmed(false)
        idempotencyKeyRef.current = null
        showNotice(
            bookingOnly
                ? `${stay.title} added. Check availability to edit your booking.`
                : `${stay.title} added to your booking.`,
            'success',
        )
    }

    const removeStayFromBooking = (stay: Stay) => {
        setRoomGuests((current) =>
            current.filter((room) => room.stayId !== stay.id),
        )
        setRoomsConfirmed(false)
        idempotencyKeyRef.current = null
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
        blockedReason === '' &&
        !isPastInstant(checkIn)

    const goToStep = (target: number) => {
        const destination = Math.min(
            BOOKING_STEPS.length,
            Math.max(1, target),
        )

        if (createdBookingReference && destination < 5) {
            showNotice(
                'Your booking has already been created. Complete the QR payment below.',
            )
            return
        }

        if (destination <= step) {
            setStep(destination)
            showNotice('')
            return
        }

        for (let next = Math.min(step + 1, maxReachedStep + 1); next <= destination; next += 1) {
            if (next === 2 && !canContinueFromDates) {
                showNotice(
                    stayWindow.error ||
                        availabilityError ||
                        blockedDatesError ||
                        blockedReason ||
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
            if (next > 2 && blockedReason) {
                showNotice(blockedReason)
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
        showNotice('')
    }

    const handleReadyForConfirmation = async (normalizedPhone: string) => {
        if (blockedReason || checkingAvailability) {
            showNotice(
                blockedReason || 'Checking live availability. Please wait.',
            )
            setStep(4)
            return
        }

        setContactPhone(normalizedPhone)
        showNotice('')
        await confirmBooking(normalizedPhone)
    }

    const confirmBooking = async (phoneOverride?: string) => {
        const phone = phoneOverride ?? contactPhone
        if (assignedRooms.length === 0) {
            showNotice('Choose at least one room before confirming.')
            setStep(2)
            return
        }
        if (checkingAvailability || blockedReason) {
            showNotice(
                blockedReason || 'Checking live availability. Please wait.',
            )
            setStep(2)
            return
        }
        if (!phone) {
            setStep(4)
            return
        }
        if (!idempotencyKeyRef.current) {
            idempotencyKeyRef.current = window.crypto.randomUUID()
        }

        setSubmitting(true)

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
                    contact_phone: phone,
                    payment_method: guest.paymentMethod,
                    add_ons: selectedAddOns.map((addOn) => ({
                        activity_id: addOn.activity_id,
                        quantity: addOn.quantity,
                    })),
                },
                idempotencyKeyRef.current,
            )

            setCreatedBookingReference(response.data.data.reference)
            setStep(5)
            setMaxReachedStep((current) => Math.max(current, 5))
            showNotice('')
        } catch (error) {
            showNotice(
                getApiErrorMessage(
                    error,
                    'Unable to create your booking. Please try again.',
                ),
                'error',
            )
        } finally {
            setSubmitting(false)
        }
    }

    const handleUnavailableDate = (date: string) => {
        showNotice(
            `${date} at ${stayFields.checkInTime || DEFAULT_CHECK_IN_TIME} is already booked for this stay. Choose another date or time.`,
        )
    }

    const roomStepReady =
        canContinueFromDates && hasSelectedRooms && blockedReason === ''

    const footerNext =
        step === 5
            ? {
                  label: 'Return to services',
                  disabled: false,
                  onClick: resetBookingFlow,
              }
            : step === 4
              ? {
                    label: 'Confirm payment',
                    disabled:
                        submitting ||
                        Boolean(blockedReason) ||
                        checkingAvailability,
                    onClick: () => {
                        document
                            .getElementById(GUEST_DETAILS_FORM_ID)
                            ?.dispatchEvent(
                                new Event('submit', {
                                    bubbles: true,
                                    cancelable: true,
                                }),
                            )
                    },
                }
              : step === 1 || step === 2
                ? {
                      label: BOOKING_STEPS[2].label,
                      disabled: !roomStepReady || !roomsConfirmed,
                      onClick: () => goToStep(3),
                  }
                : {
                      label: BOOKING_STEPS[step].label,
                      disabled: Boolean(blockedReason) || checkingAvailability,
                      onClick: () => goToStep(step + 1),
                  }

    const addOnTotal = useMemo(
        () =>
            selectedAddOns.reduce(
                (total, item) => total + item.price * item.quantity,
                0,
            ),
        [selectedAddOns],
    )
    const bookingDetailsTotal =
        step === 3 || step === 4
            ? bookingSummary.total + addOnTotal
            : bookingSummary.total

    const updateAddOnQuantity = (activityId: number, quantity: number) => {
        const nextQuantity = Math.max(1, Math.min(50, quantity))
        setSelectedAddOns((current) =>
            current.map((item) =>
                item.activity_id === activityId
                    ? { ...item, quantity: nextQuantity }
                    : item,
            ),
        )
    }

    const removeAddOn = (activityId: number) => {
        setSelectedAddOns((current) =>
            current.filter((item) => item.activity_id !== activityId),
        )
    }

    const confirmRooms = () => {
        if (!hasSelectedRooms) {
            showNotice('Choose at least one room before confirming.')
            return
        }

        if (checkingAvailability || blockedReason) {
            showNotice(
                blockedReason || 'Checking live availability. Please wait.',
            )
            return
        }

        setRoomsConfirmed(true)
        goToStep(3)
    }

    const bookingDetailsPanel =
        assignedRooms.length > 0 ? (
            <BookingDetailsPanel
                assignedRooms={assignedRooms}
                checkIn={checkIn}
                checkOut={checkOut}
                paidDays={paidDays}
                roomTotal={bookingSummary.total}
                total={bookingDetailsTotal}
                onRemove={removeStayFromBooking}
                onBackToRooms={
                    step === 3 || step === 4 ? () => goToStep(1) : undefined
                }
                addOns={step === 3 || step === 4 ? selectedAddOns : []}
                showAddOns={step === 3 || step === 4}
                editableAddOns={step === 4}
                onAddOnQuantityChange={updateAddOnQuantity}
                onRemoveAddOn={removeAddOn}
                showPaymentMethod={step === 4}
                paymentMethod={guest.paymentMethod}
                onPaymentMethodChange={(method) =>
                    setGuest((current) => ({ ...current, paymentMethod: method }))
                }
                paymentDetail={paymentDetail}
                showPrivacyPolicy={step === 4}
                privacyAccepted={guest.privacyAccepted}
                onPrivacyAcceptedChange={(accepted) =>
                    setGuest((current) => ({ ...current, privacyAccepted: accepted }))
                }
                primaryAction={
                    step === 1 || step === 2
                        ? {
                              label: 'Confirm room',
                              onClick: confirmRooms,
                              disabled: !roomStepReady,
                          }
                        : step === 3
                            ? {
                                  label: 'Complete booking',
                                  onClick: () => goToStep(4),
                                  disabled: Boolean(blockedReason) || checkingAvailability,
                              }
                            : step === 4
                                ? {
                                      label: submitting
                                          ? 'Creating booking...'
                                          : 'Confirm payment',
                                      submitForm: GUEST_DETAILS_FORM_ID,
                                      disabled:
                                          submitting ||
                                          Boolean(blockedReason) ||
                                          checkingAvailability,
                                  }
                                : undefined
                }
            />
        ) : null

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
                datesSelected={datesReadyForRooms}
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
                        roomsConfirmed={roomsConfirmed}
                        onSelect={goToStep}
                    />
                </div>

                {step !== 5 && (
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
                )}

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
                        {createdBookingReference ? (
                            <BookingPaymentStep
                                reference={createdBookingReference}
                                onDone={resetBookingFlow}
                            />
                        ) : (
                            <div className="rounded-2xl border border-slate-100 bg-white px-4 py-8 text-center font-poppins text-sm text-slate-600 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)]">
                                <p>No pending booking payment was found.</p>
                                <button
                                    type="button"
                                    onClick={() => goToStep(4)}
                                    className="mt-3 inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 font-semibold text-slate-700 transition hover:border-[#006dfc]/40 hover:text-[#006dfc]"
                                >
                                    Back to guest details
                                </button>
                            </div>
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
                            {(step === 1 || step === 2) && (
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
                                        datesSelected={datesReadyForRooms}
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
                    {step === 3 && (
                        <AddOnsStep
                            activities={activities}
                            loading={activitiesLoading}
                            error={activitiesError}
                            selected={selectedAddOns}
                            onChange={setSelectedAddOns}
                            onSkip={() => goToStep(4)}
                        />
                    )}

                    {step === 4 && (
                        <div className="mx-auto max-w-3xl">
                            <GuestDetailsStep
                                details={guest}
                                onChange={setGuest}
                                onReady={handleReadyForConfirmation}
                                onPaymentDetailChange={setPaymentDetail}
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

                        </div>
                        {bookingDetailsPanel}
                    </div>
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

