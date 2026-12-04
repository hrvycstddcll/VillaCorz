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
import ConfirmDialog from '../offers/ConfirmDialog'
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
import { money } from '../../../lib/format'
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
    allocateBookingGuests,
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
    const availabilityKey = `${reloadKey}:${checkIn}:${paidDays}`
    const blockedWindow = useMemo(() => {
        const fromCandidate = stayFields.checkInDate || phtToday()
        const from = /^\d{4}-\d{2}-\d{2}$/.test(fromCandidate)
            ? fromCandidate
            : phtToday()
        const date = new Date(`${from}T00:00:00Z`)
        date.setUTCDate(date.getUTCDate() + 89)
        return { from, to: date.toISOString().slice(0, 10) }
    }, [stayFields.checkInDate])
    const availabilityFrom = blockedWindow.from
    const availabilityTo = blockedWindow.to
    const [blockedDatesRetry, setBlockedDatesRetry] = useState(0)
    const updateStayFields = (patch: Partial<StayDateFields>) => {
        // Keep selected rooms/guests intact when dates change (only dates/recheck state change).
        setStayFields((current) => ({ ...current, ...patch }))
        showNotice('')
        setAvailabilityByServiceId({})
        setAvailabilityCheckedFor('')
        setAvailabilityError('')
        setCheckingAvailability(false)
        setBlockedDatesError('')
        setBlockedDatesCheckedFor(null)
        setBlockedDatesRetry((value) => value + 1)
    }
    const initialRoomGuests =
        incomingReservation?.rooms ??
        incomingBooking?.rooms ?? [{ stayId: null, adults: 2, kids: 0 }]
    const [roomGuestSelection, setRoomGuestSelection] =
        useState<RoomGuests[]>(initialRoomGuests)
    const selectedRoomIds = useMemo(
        () =>
            roomGuestSelection.flatMap((room) =>
                room.stayId ? [room.stayId] : [],
            ),
        [roomGuestSelection],
    )
    const [guestCounts, setGuestCounts] = useState(() => ({
        adults: Math.max(
            1,
            initialRoomGuests.filter((room) => room.stayId !== null).length,
            initialRoomGuests.reduce((total, room) => total + room.adults, 0),
        ),
        kids: initialRoomGuests.reduce((total, room) => total + room.kids, 0),
    }))
    const [notice, setNotice] = useState('')
    const [noticeTone, setNoticeTone] = useState<
        'success' | 'error' | 'info'
    >('error')
    const showNotice = (
        message: string,
        tone: 'success' | 'error' | 'info' = 'error',
    ) => {
        setNotice(message)
        setNoticeTone(tone)
    }
    const [availabilityByServiceId, setAvailabilityByServiceId] = useState<
        Record<number, boolean>
    >({})
    const [blockedDatesByServiceId, setBlockedDatesByServiceId] = useState<
        Record<string, string[]>
    >({})
    const [blockedDatesCheckedFor, setBlockedDatesCheckedFor] = useState<
        string | null
    >(null)
    const [availabilityCheckedFor, setAvailabilityCheckedFor] = useState('')
    const [availabilityError, setAvailabilityError] = useState('')
    const [blockedDatesError, setBlockedDatesError] = useState('')
    const [checkingAvailability, setCheckingAvailability] = useState(false)
    const blockedDatesKey = `${reloadKey}:${availabilityFrom}:${availabilityTo}:${blockedDatesRetry}`
    const availabilityRequestRef = useRef(0)

    const hasPrefilledRooms = selectedRoomIds.length > 0
    const hasValidPrefilledDates =
        stayWindow.valid && !isPastInstant(checkIn)
    const initialStep =
        hasValidPrefilledDates && hasPrefilledRooms
            ? incomingReservation
                ? 3
                : incomingBooking
                  ? 2
                  : 1
            : 1
    const [requestedStep, setRequestedStep] = useState(initialStep)
    const [activities, setActivities] = useState<Activity[]>([])
    const [activitiesLoading, setActivitiesLoading] = useState(
        !bookingOnly && !reservationOnly,
    )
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
    const [confirmOpen, setConfirmOpen] = useState(false)
    const [confirmError, setConfirmError] = useState('')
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
            },
        })
    }, [incomingReservation, navigate, reservationOnly])

    useEffect(() => {
        if (bookingOnly || reservationOnly) return

        let active = true
        getActivities()
            .then((response) => {
                if (!active) return
                setActivities(response.data.data ?? [])
                setActivitiesError('')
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

    const roomGuests = useMemo(
        () =>
            bookingOnly
                ? roomGuestSelection
                : allocateBookingGuests(
                      roomGuestSelection,
                      guestCounts,
                      roomChoices,
                      checkIn,
                      paidDays,
                  ),
        [
            bookingOnly,
            checkIn,
            guestCounts,
            paidDays,
            roomChoices,
            roomGuestSelection,
        ],
    )

    const clampGuestCount = (guestType: 'adults' | 'kids', value: number) => {
        const selectedRoomCount = selectedRoomIds.length
        const minimum = guestType === 'adults' ? Math.max(1, selectedRoomCount) : 0
        const maximum = 60
        return Math.min(maximum, Math.max(minimum, Math.floor(value)))
    }

    const updateGuestCount = (guestType: 'adults' | 'kids', amount: number) => {
        setGuestCounts((current) => ({
            ...current,
            [guestType]: clampGuestCount(guestType, current[guestType] + amount),
        }))
    }

    const setGuestCountValue = (guestType: 'adults' | 'kids', value: number) => {
        if (!Number.isFinite(value)) return
        setGuestCounts((current) => ({
            ...current,
            [guestType]: clampGuestCount(guestType, value),
        }))
    }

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
        if (roomsLoading || services.length === 0 || reservationOnly) return

        const controller = new AbortController()
        let active = true
        const delay = (ms: number) =>
            new Promise<void>((resolve) => {
                window.setTimeout(resolve, ms)
            })
        const loadBlockedDates = async () => {
            const entries: Array<readonly [string, string[]]> = []

            for (const service of services) {
                let lastError: unknown

                for (let attempt = 0; attempt < 2; attempt += 1) {
                    try {
                        const response = await getBlockedDates(
                            service.id,
                            availabilityFrom,
                            availabilityTo,
                            controller.signal,
                        )
                        entries.push([
                            String(service.id),
                            response.data.data.unavailable_dates,
                        ] as const)
                        lastError = null
                        break
                    } catch (error) {
                        if (isAbortError(error)) throw error
                        lastError = error
                        if (attempt === 0) {
                            await delay(400)
                        }
                    }
                }

                if (lastError) {
                    throw lastError
                }
            }

            return Object.fromEntries(entries)
        }

        void loadBlockedDates()
            .then((entries) => {
                if (!active) return
                setBlockedDatesByServiceId(entries)
                setBlockedDatesError('')
                setBlockedDatesCheckedFor(blockedDatesKey)
            })
            .catch((error: unknown) => {
                if (!active || isAbortError(error)) return
                setBlockedDatesByServiceId({})
                setBlockedDatesCheckedFor(null)
                    setBlockedDatesError(
                        'Couldn’t check booked dates right now. Please try again.',
                    )
            })

        return () => {
            active = false
            controller.abort()
        }
    }, [
        availabilityFrom,
        availabilityTo,
        blockedDatesKey,
        reservationOnly,
        roomsLoading,
        services,
    ])

    useEffect(() => {
        const requestId = ++availabilityRequestRef.current

        if (
            !stayWindow.valid ||
            roomsLoading ||
            services.length === 0 ||
            reservationOnly
        ) {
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

        const delay = (ms: number) =>
            new Promise<void>((resolve) => {
                window.setTimeout(resolve, ms)
            })
        const loadAvailability = async () => {
            let lastError: unknown

            for (let attempt = 0; attempt < 2; attempt += 1) {
                try {
                    const response = await getAvailabilityForRange(
                        checkIn,
                        paidDays,
                        controller.signal,
                    )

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
                    setAvailabilityCheckedFor(availabilityKey)
                    return
                } catch (error) {
                    if (isAbortError(error)) return
                    const status = (error as { response?: { status?: number } })
                        .response?.status
                    if (status === 422) {
                        throw error
                    }
                    lastError = error
                    if (attempt === 0) {
                        await delay(500)
                    }
                }
            }

            throw lastError
        }

        const timer = window.setTimeout(() => {
            setCheckingAvailability(true)
            void loadAvailability()
                .catch((error: unknown) => {
                    if (isAbortError(error)) return
                    if (requestId !== availabilityRequestRef.current) return
                    const status = (
                        error as { response?: { status?: number } }
                    ).response?.status
                    if (status === 422) {
                        setAvailabilityByServiceId({})
                        setAvailabilityCheckedFor('')
                    }
                    setAvailabilityError(
                        status === 422
                            ? 'Check-in time has passed. Choose a later date or time.'
                            : 'Couldn’t verify room availability right now. Please try again.',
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
        availabilityKey,
        exclusiveServiceId,
        paidDays,
        reservationOnly,
        roomsLoading,
        roomChoices,
        services,
        stayWindow.valid,
    ])

    const hasDates = stayWindow.valid
    const hasValidRoomDates = hasDates && !isPastInstant(checkIn)
    const unavailableRoomIds = useMemo(
        () =>
            roomChoices
                .filter(
                    (choice) =>
                        availabilityByServiceId[Number(choice.id)] === false,
                )
                .map((choice) => choice.id),
        [availabilityByServiceId, roomChoices],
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
            ? 'One of your selected dates is booked. Choose another date.'
            : '')

    const sortRoomsByAvailability = (rooms: Stay[]) => {
        if (!hasValidRoomDates || availabilityError || checkingAvailability) {
            return rooms
        }
        return [...rooms].sort((a, b) => {
            const aState = availabilityByServiceId[Number(a.id)]
            const bState = availabilityByServiceId[Number(b.id)]
            const score = (value: boolean | undefined) =>
                value === true ? 0 : value === false ? 2 : 1
            const diff = score(aState) - score(bState)
            if (diff !== 0) return diff
            return a.title.localeCompare(b.title)
        })
    }

    const bookingTotal = useMemo(() => {
        if (!hasDates || paidDays < 1) {
            return 0
        }

        return roomGuests.reduce(
            (total, room) => {
                if (!room.stayId) return total
                const stay = roomChoices.find((choice) => choice.id === room.stayId)
                if (!stay) return total

                const pricing = getReservationPrice(
                    stay,
                    checkIn,
                    paidDays,
                    room.adults + room.kids,
                )

                return total + pricing.total
            },
            0,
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
        if (!hasValidRoomDates) {
            showNotice(
                stayWindow.error ||
                    (hasDates
                        ? 'Check-in time has passed. Choose a later date or time.'
                        : 'Choose valid dates before selecting a room.'),
            )
            return
        }

        const alreadySelectedIndex = selectedRoomIds.indexOf(stay.id)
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

        setGuestCounts((current) => ({
            ...current,
            adults: Math.max(current.adults, selectedRoomIds.length + 1),
        }))
        setRoomGuestSelection((current) => [
            ...current.filter((room) => room.stayId !== null),
            { stayId: stay.id, adults: 1, kids: 0 },
        ])
        showNotice(
            bookingOnly
                ? `${stay.title} added. Check availability to edit your booking.`
                : `${stay.title} added. Choose your dates next.`,
            'success',
        )
    }

    const removeStayFromBooking = (stay: Stay) => {
        setRoomGuestSelection((current) => {
            const remainingRooms = current.filter(
                (room) => room.stayId !== stay.id,
            )

            return remainingRooms.length > 0
                ? remainingRooms
                : [{ stayId: null, adults: 1, kids: 0 }]
        })
        showNotice(`${stay.title} removed from your booking.`, 'success')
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
            showNotice('Checking live availability. Please wait.', 'info')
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

    const dateAvailabilityReady =
        stayWindow.valid &&
        !roomsLoading &&
        !roomsError &&
        !checkingAvailability &&
        availabilityCheckedFor === availabilityKey &&
        blockedDatesCheckedFor === blockedDatesKey &&
        !availabilityError &&
        !blockedDatesError &&
        !isPastInstant(checkIn)

    const assignedRoomsAvailable =
        assignedRooms.length > 0 &&
        assignedRooms.every(
            ({ stay }) =>
                availabilityByServiceId[Number(stay.id)] === true,
        )
    const datesAndRoomsReady =
        dateAvailabilityReady &&
        assignedRoomsAvailable &&
        guestCounts.adults >= assignedRooms.length &&
        blockedReason === ''
    const guestDetailsReady =
        Boolean(user) &&
        datesAndRoomsReady &&
        Boolean(
            contactPhone &&
                guest.firstName.trim() &&
                guest.lastName.trim() &&
                guest.email.trim() &&
                guest.privacyAccepted,
        )
    const maxAccessibleStep = !datesAndRoomsReady
        ? 1
        : !user
          ? 2
          : guestDetailsReady
            ? 4
            : 3
    const currentStep = Math.min(requestedStep, maxAccessibleStep)
    const completedSteps = [
        ...(datesAndRoomsReady ? [1] : []),
        ...(datesAndRoomsReady && currentStep > 2 ? [2] : []),
        ...(guestDetailsReady ? [3] : []),
    ]
    const previousMaxAccessibleStep = useRef(maxAccessibleStep)

    useEffect(() => {
        if (maxAccessibleStep < previousMaxAccessibleStep.current) {
            setRequestedStep((current) =>
                Math.min(current, maxAccessibleStep),
            )
        }
        previousMaxAccessibleStep.current = maxAccessibleStep
    }, [maxAccessibleStep])

    const requestBookingAccount = () => {
        const bookingState = {
            booking: {
                checkIn,
                checkOut,
                paidDays,
                rooms: roomGuests,
            },
            addOns: selectedAddOns,
        } satisfies ServicesRouteState

        navigate('/auth?mode=login', {
            state: {
                from: {
                    pathname: '/services',
                    state: bookingState,
                },
            },
        })
    }

    const goToStep = (target: number) => {
        const destination = Math.min(
            BOOKING_STEPS.length,
            Math.max(1, target),
        )

        if (destination > maxAccessibleStep) {
            if (datesAndRoomsReady && !user) {
                requestBookingAccount()
                return
            }
            if (!dateAvailabilityReady) {
                showNotice(
                    stayWindow.error ||
                        availabilityError ||
                        blockedDatesError ||
                        'Choose valid dates and wait for availability to finish.',
                )
            } else if (!datesAndRoomsReady) {
                showNotice(
                    blockedReason ||
                        'Choose at least one room before continuing.',
                )
            } else {
                showNotice('Complete your guest details before confirming.')
            }
            setRequestedStep(maxAccessibleStep)
            return
        }

        if (destination <= currentStep) {
            setRequestedStep(destination)
            setSubmitError('')
            showNotice('')
            return
        }

        setRequestedStep(destination)
        setSubmitError('')
        showNotice('')
    }

    const handleReadyForConfirmation = (normalizedPhone: string) => {
        if (!user) {
            requestBookingAccount()
            return
        }

        setContactPhone(normalizedPhone)
        setRequestedStep(4)
        setSubmitError('')
        showNotice('')
    }

    const updateGuestDetails = (next: GuestDetails) => {
        if (
            next.firstName !== guest.firstName ||
            next.lastName !== guest.lastName ||
            next.email !== guest.email ||
            next.phoneChoice !== guest.phoneChoice ||
            next.customPhoneNumber !== guest.customPhoneNumber ||
            next.privacyAccepted !== guest.privacyAccepted
        ) {
            setContactPhone('')
        }

        setGuest(next)
    }

    const confirmBooking = () => {
        if (!user) {
            requestBookingAccount()
            return
        }

        if (!datesAndRoomsReady) {
            showNotice(
                blockedReason || 'Choose at least one available room before confirming.',
            )
            setRequestedStep(maxAccessibleStep)
            return
        }
        if (!guestDetailsReady) {
            showNotice('Complete your guest details before confirming.')
            setRequestedStep(3)
            return
        }

        setConfirmError('')
        setConfirmOpen(true)
    }

    const submitBooking = async () => {
        if (!user) {
            requestBookingAccount()
            return
        }

        if (!idempotencyKeyRef.current) {
            idempotencyKeyRef.current = window.crypto.randomUUID()
        }

        setSubmitting(true)
        setSubmitError('')
        setConfirmError('')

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
            const message = getApiErrorMessage(
                error,
                'Unable to create your booking. Please try again.',
            )
            setSubmitError(message)
            setConfirmError(message)
        } finally {
            setSubmitting(false)
        }
    }

    const handleUnavailableDate = (date: string) => {
        showNotice(
            `${date} is already booked for this stay. Choose another date.`,
        )
    }

    const isFocusedRoomOverview =
        currentStep === 1 && isRoomDetailOpen && selectedStay !== null
    const footerNext =
        currentStep === 4
            ? {
                  label: 'Confirm booking',
                  disabled: submitting,
                  onClick: () => void confirmBooking(),
              }
            : currentStep === 3
              ? {
                    label: BOOKING_STEPS[3].label,
                    disabled: !guestDetailsReady,
                    onClick: () => goToStep(4),
                }
              : currentStep === 2
                ? {
                      label: BOOKING_STEPS[2].label,
                      disabled: !datesAndRoomsReady,
                      onClick: () => goToStep(3),
                  }
                : {
                      label: 'Continue to Add-ons',
                      disabled: !datesAndRoomsReady,
                      onClick: () => goToStep(2),
                  }

    const showPublic = activeFilter !== 'exclusive'
    const showExclusive = activeFilter !== 'public'
    const sortedPublicRooms = sortRoomsByAvailability(publicRooms)
    const visiblePublicRooms = showAllRooms
        ? sortedPublicRooms
        : sortedPublicRooms.slice(0, 4)

    const renderStayRow = (stay: Stay) => {
        const assigned = roomGuests.find((room) => room.stayId === stay.id)
        const guests = assigned
            ? assigned.adults + assigned.kids
            : stay.pax ?? 2

        return (
            <RoomSelectionRow
                key={stay.id}
                stay={stay}
                guests={guests}
                checkIn={checkIn}
                paidDays={paidDays}
                selected={selectedRoomIds.includes(stay.id)}
                datesValid={hasValidRoomDates}
                unavailable={unavailableRoomIds.includes(stay.id)}
                reservationBlocked={stayCategoryConflicts(stay, selectedStays)}
                onSelectStay={selectStay}
                onToggleReservation={toggleStayReservation}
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
                <div className="mb-3">
                    <BookingStepper
                        currentStep={currentStep}
                        furthestAccessibleStep={maxAccessibleStep}
                        completedSteps={completedSteps}
                        onSelect={goToStep}
                    />
                </div>
                <ServicesStepperFooter
                    currentStep={currentStep}
                    fields={stayFields}
                    hasSelectedRooms={hasSelectedRooms}
                    selectedRoomCount={selectedRoomIds.length}
                    adults={guestCounts.adults}
                    children={guestCounts.kids}
                    datesEnabled
                    onChange={updateStayFields}
                    checkIn={checkIn}
                    checkOut={checkOut}
                    paidDays={paidDays}
                    unavailableDates={unavailableDates}
                    onUnavailableDate={handleUnavailableDate}
                    onGuestCountChange={updateGuestCount}
                    onGuestCountSet={setGuestCountValue}
                    nextLabel={footerNext.label}
                    nextDisabled={footerNext.disabled}
                    showNext={currentStep < 3}
                    onNext={footerNext.onClick}
                    onPrevious={
                        currentStep > 1
                            ? () => goToStep(currentStep - 1)
                            : undefined
                    }
                    previousLabel={
                        currentStep > 1
                            ? BOOKING_STEPS[currentStep - 2]?.label
                            : undefined
                    }
                    onBrowseRooms={() => goToStep(1)}
                />

                {notice && (
                    <p
                        role="status"
                        className={`mt-3 rounded-lg border px-4 py-3 font-poppins text-[13px] sm:text-sm ${
                            noticeTone === 'success'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : noticeTone === 'error'
                                  ? 'border-rose-200 bg-rose-50 text-rose-800'
                                  : 'border-blue-100 bg-blue-50 text-blue-900'
                        }`}
                    >
                        {notice}
                    </p>
                )}

                {(availabilityError || blockedDatesError) && (
                    <div
                        role="alert"
                        className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3"
                    >
                        <p className="font-poppins text-[13px] text-rose-800 sm:text-sm">
                            {availabilityError || blockedDatesError}
                        </p>
                        {(blockedDatesError ||
                            !availabilityError.startsWith(
                                'Check-in time has passed.',
                            )) && (
                            <button
                                type="button"
                                onClick={() => setReloadKey((key) => key + 1)}
                                className="min-h-10 rounded-md border border-rose-300 bg-white px-3 font-poppins text-xs font-semibold text-rose-800 transition hover:bg-rose-100 sm:text-sm"
                            >
                                Retry availability check
                            </button>
                        )}
                    </div>
                )}

                {currentStep === 4 ? (
                    <div className="mt-6">
                        <ConfirmationStep
                            checkIn={checkIn}
                            checkOut={checkOut}
                            paidDays={paidDays}
                            assignedRooms={assignedRooms}
                            addOns={selectedAddOns}
                            guest={guest}
                            contactPhone={contactPhone}
                            roomTotal={bookingTotal}
                            submitting={submitting}
                            submitError={submitError}
                            onConfirm={() => void confirmBooking()}
                        />
                    </div>
                ) : (
                    <div className="mt-6">
                        <div className="min-w-0 space-y-6">
                            {currentStep === 1 && (
                        <section
                            aria-labelledby={
                                isFocusedRoomOverview ? undefined : 'rooms-step-heading'
                            }
                            aria-label={
                                isFocusedRoomOverview && selectedStay
                                    ? `${selectedStay.title} overview`
                                    : undefined
                            }
                            className="min-w-0"
                        >
                            {isFocusedRoomOverview && selectedStay && (
                                <div className="mb-5">
                                    <RoomDetailView
                                        stay={selectedStay}
                                        selectedPhoto={selectedRoomPhoto || activePhoto}
                                        isReservationSelected={selectedRoomIds.includes(
                                            selectedStay.id,
                                        )}
                                        datesValid={hasValidRoomDates}
                                        reservationBlocked={stayCategoryConflicts(
                                            selectedStay,
                                            selectedStays,
                                        )}
                                        onToggleReservation={() => {
                                            toggleStayReservation(selectedStay)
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

                            {!isFocusedRoomOverview && (
                                <>
                            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-gray-200 pb-3">
                                <div className="min-w-0">
                                    <p className="font-poppins text-[11px] font-semibold uppercase tracking-[0.14em] text-[#006dfc]">
                                        Step 1 • Dates & Rooms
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
                                </>
                            )}
                        </section>
                    )}
                    {currentStep === 2 && (
                        <AddOnsStep
                            activities={activities}
                            loading={activitiesLoading}
                            error={activitiesError}
                            selected={selectedAddOns}
                            onChange={setSelectedAddOns}
                        />
                    )}

                    {currentStep === 3 && (
                        <div className="mx-auto max-w-5xl">
                            <GuestDetailsStep
                                details={guest}
                                onChange={updateGuestDetails}
                                onReady={handleReadyForConfirmation}
                                bookingDetails={{
                                    assignedRooms,
                                    checkIn,
                                    checkOut,
                                    paidDays,
                                    addOns: selectedAddOns,
                                    onRemove: removeStayFromBooking,
                                }}
                            />
                        </div>
                    )}

                        </div>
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
                setRoomGuests={setRoomGuestSelection}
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

            {confirmOpen && (
                <ConfirmDialog
                    title="Confirm this booking?"
                    description="Review the stay details below. Confirming creates the reservation and takes you to the payment step."
                    confirmLabel="Confirm booking"
                    loadingLabel="Creating booking…"
                    confirmVariant="primary"
                    loading={submitting}
                    error={confirmError}
                    summary={[
                        {
                            label: 'Check-in',
                            value: formatStayDateTime(checkIn),
                        },
                        {
                            label: 'Check-out',
                            value: formatStayDateTime(checkOut),
                        },
                        {
                            label: 'Length',
                            value: formatPaidDays(paidDays),
                        },
                        {
                            label: 'Rooms',
                            value: `${assignedRooms.length} selected`,
                        },
                        ...(selectedAddOns.length > 0
                            ? [
                                  {
                                      label: 'Add-ons',
                                      value: `${selectedAddOns.length} selected`,
                                  },
                              ]
                            : []),
                        {
                            label: 'Total',
                            value: money(bookingTotal),
                            mono: true,
                        },
                    ]}
                    onCancel={() => {
                        if (!submitting) {
                            setConfirmOpen(false)
                            setConfirmError('')
                        }
                    }}
                    onConfirm={() => void submitBooking()}
                />
            )}
        </>
    )
}

