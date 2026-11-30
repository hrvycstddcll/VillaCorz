import { useState } from 'react'
import {
    ArrowUpRight,
    Award,
    ChevronLeft,
    ChevronRight,
    Star,
    UserRound,
} from 'lucide-react'
import { money } from '../../../lib/format'
import { getReservationPrice } from '../../../lib/reservation'
import {
    getPaxRange,
    stayCategoryConflictMessage,
    type Stay,
} from './shared'

type RoomSelectionRowProps = {
    stay: Stay
    guests: number
    roomNumber?: number
    checkIn: string
    paidDays: number
    selected: boolean
    unavailable: boolean
    reservationBlocked: boolean
    datesSelected?: boolean
    onSelectStay: (stay: Stay) => void
    onToggleReservation: (stay: Stay) => void
    onOpenGuestDetails: () => void
}

const RoomSelectionRow = ({
    stay,
    guests,
    roomNumber,
    checkIn,
    paidDays,
    selected,
    unavailable,
    reservationBlocked,
    datesSelected = true,
    onSelectStay,
    onToggleReservation,
    onOpenGuestDetails,
}: RoomSelectionRowProps) => {
    const gallery = stay.gallery.length > 0 ? stay.gallery : [stay.image]
    const [photoIndex, setPhotoIndex] = useState(0)
    const activeImage = gallery[Math.min(photoIndex, gallery.length - 1)]

    const pricing = getReservationPrice(stay, checkIn, paidDays, guests)
    const nights = pricing.paidDays || 1
    const rateLabel = `Rate for ${nights} Night${nights === 1 ? '' : 's'} / Tax Inclusive`

    const specPills = [
        stay.capacity.replace(/^Good for\s*/i, ''),
        ...stay.amenities.slice(0, 2),
    ].filter(Boolean)

    const amenityPills = stay.amenityItems?.length
        ? stay.amenityItems.slice(0, 3).map((item) => item.name)
        : stay.amenities.slice(0, 3)

    const paxRange = getPaxRange(stay)

    const ratingValue =
        stay.ratingAverage ??
        (stay.rating ? Number(stay.rating) : 0)
    const hasRating = Number.isFinite(ratingValue) && ratingValue > 0
    const ratingScore = hasRating ? ratingValue.toFixed(1) : ''
    const filledStars = hasRating
        ? Math.min(5, Math.max(1, Math.round(ratingValue)))
        : 0

    const movePhoto = (direction: -1 | 1) => {
        setPhotoIndex((current) => {
            const next = current + direction
            if (next < 0) return gallery.length - 1
            if (next >= gallery.length) return 0
            return next
        })
    }

    const datesMissing = !datesSelected && !selected
    const actionDisabled =
        !selected && (datesMissing || unavailable || reservationBlocked)

    return (
        <article className="flex min-w-0 flex-col border-b border-gray-200 bg-white py-4 first:border-t first:border-gray-200 sm:flex-row sm:gap-4">
            <div className="relative h-40 w-full shrink-0 overflow-hidden bg-slate-100 sm:h-auto sm:w-[32%] sm:min-h-[168px] lg:w-[30%]">
                <button
                    type="button"
                    onClick={() => onSelectStay(stay)}
                    aria-label={`View ${stay.title} photos and details`}
                    className="absolute inset-0 block w-full focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#006dfc]"
                >
                    {activeImage ? (
                        <img
                            src={activeImage}
                            alt={`${stay.title} interior`}
                            loading="lazy"
                            decoding="async"
                            className="size-full object-cover"
                        />
                    ) : (
                        <span className="grid size-full place-items-center font-poppins text-xs text-slate-400">
                            No image
                        </span>
                    )}
                </button>

                {gallery.length > 1 && (
                    <>
                        <button
                            type="button"
                            onClick={() => movePhoto(-1)}
                            aria-label={`Previous ${stay.title} photo`}
                            className="absolute left-2 top-1/2 z-10 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-slate-950/45 text-white transition hover:bg-slate-950/65 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                        >
                            <ChevronLeft className="size-4" aria-hidden="true" />
                        </button>
                        <button
                            type="button"
                            onClick={() => movePhoto(1)}
                            aria-label={`Next ${stay.title} photo`}
                            className="absolute right-2 top-1/2 z-10 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-slate-950/45 text-white transition hover:bg-slate-950/65 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                        >
                            <ChevronRight className="size-4" aria-hidden="true" />
                        </button>
                    </>
                )}

                {stay.discountLabel && (
                    <span className="pointer-events-none absolute left-2 top-2 z-10 rounded bg-[#006dfc] px-2 py-1 font-poppins text-[10px] font-bold text-white shadow-sm sm:text-[11px]">
                        {stay.discountLabel}
                    </span>
                )}
                <span className="pointer-events-none absolute bottom-2 left-2 z-10 inline-flex items-center gap-1 rounded bg-slate-950/75 px-2 py-1 font-poppins text-[10px] font-semibold text-white sm:text-[11px]">
                    <Award className="size-3 shrink-0" aria-hidden="true" />
                    {stay.badge ?? 'Best Value'}
                </span>
                {selected && (
                    <span className="pointer-events-none absolute bottom-2 right-2 z-10 rounded bg-slate-950/75 px-2 py-1 font-poppins text-[10px] font-semibold text-white sm:text-[11px]">
                        Room {roomNumber ?? 1}
                    </span>
                )}
                {unavailable && (
                    <span className="pointer-events-none absolute right-2 top-2 z-10 rounded bg-slate-950/75 px-2 py-1 font-poppins text-[10px] font-semibold text-white">
                        Unavailable
                    </span>
                )}
            </div>

            <div className="flex min-w-0 flex-1 flex-col pt-3 sm:pt-0">
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5">
                    <h3 className="min-w-0 font-jakarta text-sm font-bold text-[#006dfc] sm:text-base">
                        {stay.title}
                    </h3>
                    <button
                        type="button"
                        onClick={() => onSelectStay(stay)}
                        className="inline-flex items-center gap-1 font-poppins text-xs font-semibold text-slate-600 underline underline-offset-2 transition hover:text-[#006dfc] sm:text-[13px]"
                    >
                        More Info
                        <ArrowUpRight
                            className="size-3.5 shrink-0"
                            aria-hidden="true"
                        />
                    </button>
                    <div className="ml-auto flex flex-wrap justify-end gap-1.5">
                        {specPills.map((pill) => (
                            <span
                                key={pill}
                                className="rounded-full bg-slate-100 px-2 py-0.5 font-poppins text-[10px] font-medium text-slate-600 sm:text-[11px]"
                            >
                                {pill}
                            </span>
                        ))}
                    </div>
                </div>

                <div className="mt-3 grid min-w-0 gap-3 border-t border-gray-200 pt-3 sm:grid-cols-[minmax(0,1fr)_88px_112px_auto] sm:items-center sm:gap-2">
                    <div className="min-w-0">
                        <p className="min-w-0 font-jakarta text-[13px] font-semibold text-slate-900 sm:text-sm">
                            {stay.category === 'exclusive'
                                ? 'Whole villa'
                                : 'Private room'}{' '}
                            · {stay.title}
                        </p>
                        {amenityPills.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                                {amenityPills.map((amenity) => (
                                    <span
                                        key={amenity}
                                        className="rounded border border-slate-200 px-1.5 py-0.5 font-poppins text-[10px] text-slate-600"
                                    >
                                        {amenity}
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>

                    <div
                        className="flex items-center justify-start gap-1.5 sm:justify-center"
                        aria-label={`${paxRange} pax capacity, ${guests} guest${
                            guests === 1 ? '' : 's'
                        } selected`}
                    >
                        <strong className="font-jakarta text-sm font-bold tabular-nums text-slate-950">
                            {paxRange}
                        </strong>
                        <UserRound
                            className="size-5 fill-slate-950 text-slate-950"
                            aria-hidden="true"
                        />
                    </div>

                    <div
                        className="flex items-center justify-start gap-1.5 sm:justify-center"
                        aria-label={
                            hasRating
                                ? `Rated ${ratingScore} out of 5`
                                : 'No ratings yet'
                        }
                    >
                        <span className="inline-flex items-center" aria-hidden="true">
                            {Array.from({ length: 5 }, (_, index) => (
                                <Star
                                    key={index}
                                    className={`size-3.5 shrink-0 ${
                                        index < filledStars
                                            ? 'fill-amber-400 text-amber-400'
                                            : 'fill-none text-slate-300'
                                    }`}
                                    strokeWidth={1.5}
                                />
                            ))}
                        </span>
                        {hasRating && (
                            <strong className="font-jakarta text-xs font-bold tabular-nums text-slate-950">
                                {ratingScore}
                            </strong>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                        <div className="text-left sm:text-right">
                            <strong className="block font-jakarta text-sm font-bold tabular-nums text-slate-950 sm:text-base">
                                {money(pricing.total)}
                            </strong>
                            <span className="block font-poppins text-[10px] leading-tight text-slate-500 sm:text-[11px]">
                                {rateLabel}
                            </span>
                        </div>
                        <ChevronRight
                            className="size-4 shrink-0 text-slate-400"
                            aria-hidden="true"
                        />
                        <button
                            type="button"
                            onClick={() =>
                                selected ? onOpenGuestDetails() : onToggleReservation(stay)
                            }
                            disabled={actionDisabled}
                            title={
                                datesMissing
                                    ? 'Choose your dates before adding a room'
                                    : reservationBlocked && !selected
                                      ? stayCategoryConflictMessage(stay)
                                      : undefined
                            }
                            aria-label={
                                selected
                                    ? `${stay.title} booked. Continue to guest details`
                                    : datesMissing
                                      ? `${stay.title}: choose dates first`
                                      : unavailable
                                        ? `${stay.title} is unavailable for these dates`
                                        : reservationBlocked
                                          ? `${stay.title} cannot be added. ${stayCategoryConflictMessage(stay)}`
                                          : `Book ${stay.title}`
                            }
                            className="inline-flex min-h-11 min-w-[88px] items-center justify-center rounded-md bg-[#006dfc] px-3 font-poppins text-xs font-bold text-white transition hover:bg-[#005bd4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc] disabled:cursor-not-allowed disabled:bg-slate-300 sm:text-[13px]"
                        >
                            {selected
                                ? 'Booked'
                                : datesMissing
                                  ? 'Choose dates'
                                  : unavailable
                                    ? 'Unavailable'
                                    : reservationBlocked
                                      ? 'Blocked'
                                      : 'Book'}
                        </button>
                    </div>
                </div>
            </div>
        </article>
    )
}

export default RoomSelectionRow
