import type { Amenity, SelectedAddOn, Service } from '../../../services/types'
import type { RoomGuests } from '../ui/InteractiveComponents/ServicesFooter'
import { getOfferBadgeLabel, getOfferPricing } from '../../../lib/pricing'
import { getReservationPrice } from '../../../lib/reservation'

export type StayCategory = 'public' | 'exclusive'
export type BookingRequest = {
    checkIn: string
    checkOut: string
    paidDays: number
    rooms: RoomGuests[]
}
export type Stay = {
    id: string
    title: string
    category: StayCategory
    image: string
    gallery: string[]
    price: number
    weekendPrice?: number
    pax?: number | null
    additionalHeadWeekdayPrice?: number
    additionalHeadWeekendPrice?: number
    originalPrice?: number
    weekendOriginalPrice?: number
    discountLabel?: string
    description: string
    amenities: string[]
    amenityItems?: Amenity[]
    capacity: string
    rating?: string
    ratingAverage?: number | null
    reviewsCount?: number
    badge?: string
}
export type ReservationRequest = BookingRequest & { roomChoices: Stay[] }
export type ServicesRouteState = {
    booking?: BookingRequest
    reservation?: ReservationRequest
    reviewServiceId?: number
    addOns?: SelectedAddOn[]
}

export const stayCategoryConflicts = (stay: Stay, selectedStays: Stay[]) =>
    selectedStays.some(
        (selected) =>
            selected.id !== stay.id && selected.category !== stay.category,
    )

export const stayCategoryConflictMessage = (stay: Stay) =>
    stay.category === 'exclusive'
        ? 'Remove your private rooms before adding the whole villa.'
        : 'Remove the whole villa before adding a private room.'

export const getPaxRange = (stay: Stay) => {
    const match = stay.capacity.match(/\d+(?:\s*-\s*\d+)?/)
    if (match) return match[0].replace(/\s*-\s*/g, '-')
    return stay.pax != null ? String(stay.pax) : '—'
}

export const allocateBookingGuests = (
    rooms: RoomGuests[],
    guestCounts: Pick<RoomGuests, 'adults' | 'kids'>,
    stays: Pick<
        Stay,
        | 'id'
        | 'pax'
        | 'price'
        | 'weekendPrice'
        | 'additionalHeadWeekdayPrice'
        | 'additionalHeadWeekendPrice'
    >[],
    checkIn: string,
    paidDays: number,
): RoomGuests[] => {
    const selectedRooms = rooms.filter(
        (room): room is RoomGuests & { stayId: string } => room.stayId !== null,
    )

    if (selectedRooms.length === 0) {
        return [
            {
                stayId: null,
                adults: guestCounts.adults,
                kids: guestCounts.kids,
            },
        ]
    }

    if (guestCounts.adults < selectedRooms.length) {
        throw new RangeError('Each selected room requires at least one adult.')
    }

    const allocatedRooms = selectedRooms.map((room) => ({
        ...room,
        adults: 1,
        kids: 0,
    }))
    const includedPaxFor = (room: RoomGuests) => {
        const pax = stays.find((stay) => stay.id === room.stayId)?.pax
        return pax == null || !Number.isFinite(Number(pax))
            ? 0
            : Math.max(0, Math.floor(Number(pax)))
    }
    const additionalHeadTotalFor = (room: RoomGuests) => {
        const stay = stays.find((choice) => choice.id === room.stayId)
        if (!stay) return 0

        return getReservationPrice(
            stay,
            checkIn,
            paidDays,
            includedPaxFor(room) + 1,
        ).additionalHeadTotal
    }
    // Keep included guests in selection order and assign paid overflow to the
    // room with the highest surcharge over the actual stay dates.
    let overflowRoomIndex = 0
    for (let index = 1; index < allocatedRooms.length; index += 1) {
        if (
            additionalHeadTotalFor(allocatedRooms[index]) >
            additionalHeadTotalFor(allocatedRooms[overflowRoomIndex])
        ) {
            overflowRoomIndex = index
        }
    }

    let remainingAdults = guestCounts.adults - allocatedRooms.length
    allocatedRooms.forEach((room) => {
        const additionalAdults = Math.min(
            remainingAdults,
            Math.max(0, includedPaxFor(room) - room.adults),
        )
        room.adults += additionalAdults
        remainingAdults -= additionalAdults
    })
    if (remainingAdults > 0) {
        allocatedRooms[overflowRoomIndex].adults += remainingAdults
    }

    let remainingKids = guestCounts.kids
    allocatedRooms.forEach((room) => {
        const availableIncludedPax = Math.max(
            0,
            includedPaxFor(room) - room.adults - room.kids,
        )
        const includedKids = Math.min(remainingKids, availableIncludedPax)
        room.kids += includedKids
        remainingKids -= includedKids
    })
    if (remainingKids > 0) {
        allocatedRooms[overflowRoomIndex].kids += remainingKids
    }

    return allocatedRooms
}

export const exclusiveDefaults = {
    badge: 'Best Value',
    capacity: 'Good for 30-35 pax',
    description:
        'Make the whole beach house yours. Gather in the shared spaces, unwind in comfortable rooms, and enjoy an easygoing seaside stay with your group.',
    amenities: ['TV', 'Private CR', 'Airconditioned', '2 Fans'],
}

export const toStay = (service: Service): Stay => {
    const images = [...(service.images ?? [])].sort(
        (a, b) => a.sort_order - b.sort_order,
    )
    const primaryImage =
        images.find((image) => image.is_primary)?.image_url ??
        images[0]?.image_url ??
        ''
    const gallery = images.map((image) => image.image_url)
    const weekdayPricing = getOfferPricing(
        Number(service.price),
        service.weekday_discount_type,
        service.weekday_discount_value,
    )
    const weekendBase =
        service.weekend_price != null
            ? Number(service.weekend_price)
            : Number(service.price)
    const weekendPricing = getOfferPricing(
        weekendBase,
        service.weekend_discount_type,
        service.weekend_discount_value,
    )
    const pricing = {
        weekday: weekdayPricing,
        weekend: weekendPricing,
        hasDiscount: weekdayPricing.hasDiscount || weekendPricing.hasDiscount,
    }

    const ratingAverage =
        service.rating_average != null && !Number.isNaN(Number(service.rating_average))
            ? Number(service.rating_average)
            : null

    return {
        id: String(service.id),
        title: service.name,
        category: 'public',
        image: primaryImage,
        gallery: gallery.length > 0 ? gallery : [primaryImage],
        price: pricing.weekday.price,
        weekendPrice: pricing.weekend.price,
        pax: service.pax,
        additionalHeadWeekdayPrice: Number(
            service.additional_head_weekday_price ?? 0,
        ),
        additionalHeadWeekendPrice: Number(
            service.additional_head_weekend_price ?? 0,
        ),
        originalPrice: pricing.weekday.originalPrice ?? undefined,
        weekendOriginalPrice: pricing.weekend.originalPrice ?? undefined,
        discountLabel: getOfferBadgeLabel(pricing) || undefined,
        description:
            service.description?.trim() ||
            'A comfortable room for a relaxed beach-house stay.',
        amenities: service.amenities ?? [],
        amenityItems: service.amenity_items ?? [],
        capacity:
            service.pax != null
                ? `Good for ${service.pax} pax`
                : 'Good for 2-4 pax',
        rating: ratingAverage != null ? ratingAverage.toFixed(1) : undefined,
        ratingAverage,
        reviewsCount: Number(service.reviews_count ?? 0),
    }
}

export const toExclusiveStay = (service: Service): Stay => {
    const images = [...(service.images ?? [])].sort(
        (a, b) => a.sort_order - b.sort_order,
    )
    const primaryImage =
        images.find((image) => image.is_primary)?.image_url ??
        images[0]?.image_url ??
        ''
    const gallery =
        images.length > 0
            ? images.map((image) => image.image_url)
            : []
    const weekdayPricing = getOfferPricing(
        Number(service.price),
        service.weekday_discount_type,
        service.weekday_discount_value,
    )
    const weekendBase =
        service.weekend_price != null
            ? Number(service.weekend_price)
            : Number(service.price)
    const weekendPricing = getOfferPricing(
        weekendBase,
        service.weekend_discount_type,
        service.weekend_discount_value,
    )
    const pricing = {
        weekday: weekdayPricing,
        weekend: weekendPricing,
        hasDiscount: weekdayPricing.hasDiscount || weekendPricing.hasDiscount,
    }

    const ratingAverage =
        service.rating_average != null && !Number.isNaN(Number(service.rating_average))
            ? Number(service.rating_average)
            : null

    return {
        id: String(service.id),
        title: service.name,
        category: 'exclusive',
        image: primaryImage,
        gallery,
        price: weekdayPricing.price,
        weekendPrice: weekendPricing.price,
        pax: service.pax,
        additionalHeadWeekdayPrice: Number(
            service.additional_head_weekday_price ?? 0,
        ),
        additionalHeadWeekendPrice: Number(
            service.additional_head_weekend_price ?? 0,
        ),
        originalPrice: weekdayPricing.originalPrice ?? undefined,
        weekendOriginalPrice: weekendPricing.originalPrice ?? undefined,
        discountLabel: getOfferBadgeLabel(pricing) || undefined,
        description:
            service.description?.trim() || exclusiveDefaults.description,
        amenities: service.amenities ?? exclusiveDefaults.amenities,
        amenityItems: service.amenity_items ?? [],
        capacity:
            service.pax != null
                ? `Good for ${service.pax} pax`
                : exclusiveDefaults.capacity,
        rating: ratingAverage != null ? ratingAverage.toFixed(1) : undefined,
        ratingAverage,
        reviewsCount: Number(service.reviews_count ?? 0),
        badge: exclusiveDefaults.badge,
    }
}

export const dateParts = (value: string) => {
    if (!value) return { day: '--', monthYear: 'Select date', weekday: '' }

    const date = new Date(`${value}T00:00:00`)
    return {
        day: new Intl.DateTimeFormat('en', { day: 'numeric' }).format(date),
        monthYear: new Intl.DateTimeFormat('en', {
            month: 'long',
            year: 'numeric',
        }).format(date),
        weekday: new Intl.DateTimeFormat('en', { weekday: 'long' }).format(date),
    }
}
