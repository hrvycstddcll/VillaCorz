import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react'
import { money } from '../../../lib/format'
import { AmenityTag } from '../ui/AmenityTag'
import { stayCategoryConflictMessage, type Stay } from './shared'

export function RoomDetailView({
    stay,
    selectedPhoto,
    isReservationSelected,
    datesValid,
    reservationBlocked = false,
    onToggleReservation,
    onSelectPhoto,
    onBack,
}: {
    stay: Stay
    selectedPhoto: string
    isReservationSelected: boolean
    datesValid: boolean
    reservationBlocked?: boolean
    onToggleReservation: () => void
    onSelectPhoto: (photo: string) => void
    onBack: () => void
}) {
    const titleId = `${stay.id}-detail-title`
    const gallery = stay.gallery
    const selectedPhotoIndex = gallery.indexOf(selectedPhoto)
    const activePhotoIndex = selectedPhotoIndex >= 0 ? selectedPhotoIndex : 0
    const activePhoto = gallery[activePhotoIndex] || selectedPhoto
    const amenityItems = stay.amenityItems ?? []
    const catalogNames = new Set(
        amenityItems.map((amenity) => amenity.name.toLocaleLowerCase()),
    )
    const legacyAmenities = stay.amenities.filter(
        (amenity) => !catalogNames.has(amenity.toLocaleLowerCase()),
    )
    const hasAmenities = amenityItems.length > 0 || legacyAmenities.length > 0

    const selectAdjacentPhoto = (offset: number) => {
        if (gallery.length < 2) return

        const nextIndex =
            (activePhotoIndex + offset + gallery.length) % gallery.length
        onSelectPhoto(gallery[nextIndex])
    }

    return (
        <section aria-labelledby={titleId} className="mb-8 font-poppins">
            <button
                type="button"
                onClick={onBack}
                className="mb-3 inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 text-sm font-semibold text-slate-800 shadow-sm transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-[#0058c9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc]"
            >
                <ArrowLeft aria-hidden="true" className="size-4" />
                Back to rooms
            </button>
            <div className="grid overflow-hidden rounded-xl border border-slate-100 bg-white shadow-[0_4px_18px_rgba(15,23,42,0.12)] md:grid-cols-[minmax(0,1.6fr)_minmax(220px,1fr)] lg:grid-cols-[minmax(0,1.6fr)_minmax(260px,1fr)]">
                <div
                    role="group"
                    aria-label={`${stay.title} photo carousel`}
                    aria-roledescription="carousel"
                    className="relative aspect-[16/10] w-full self-start overflow-hidden bg-slate-100"
                >
                    {activePhoto ? (
                        <img
                            src={activePhoto}
                            alt={`${stay.title} photo ${activePhotoIndex + 1} of ${gallery.length}`}
                            className="absolute inset-0 size-full object-cover"
                        />
                    ) : (
                        <div className="absolute inset-0 grid place-items-center text-sm text-slate-500">
                            Photo unavailable
                        </div>
                    )}
                    {gallery.length > 1 && (
                        <>
                            <button
                                type="button"
                                aria-label={`Previous ${stay.title} photo`}
                                onClick={() => selectAdjacentPhoto(-1)}
                                className="absolute left-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/95 text-slate-800 shadow-md transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc]"
                            >
                                <ChevronLeft aria-hidden="true" className="size-5" />
                            </button>
                            <button
                                type="button"
                                aria-label={`Next ${stay.title} photo`}
                                onClick={() => selectAdjacentPhoto(1)}
                                className="absolute right-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/95 text-slate-800 shadow-md transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc]"
                            >
                                <ChevronRight aria-hidden="true" className="size-5" />
                            </button>
                            <span
                                aria-hidden="true"
                                className="absolute bottom-3 right-3 rounded-full bg-slate-950/75 px-3 py-1 font-jakarta text-xs font-semibold tabular-nums text-white"
                            >
                                {activePhotoIndex + 1} / {gallery.length}
                            </span>
                        </>
                    )}
                </div>
                <div className="flex min-w-0 flex-col p-4 sm:p-5 md:p-3.5">
                    <div>
                        <h2
                            id={titleId}
                            className="font-jakarta text-xl font-bold leading-tight text-[#006dfc] sm:text-2xl md:text-xl lg:text-3xl"
                        >
                            {stay.title}
                        </h2>
                        <p className="mt-1 text-xs text-slate-600 sm:text-sm md:text-xs lg:text-base">
                            {stay.capacity}
                        </p>
                        {stay.pax != null &&
                            (stay.additionalHeadWeekdayPrice ?? 0) > 0 &&
                            (stay.additionalHeadWeekendPrice ?? 0) > 0 && (
                                <p className="mt-1 text-[13px] leading-relaxed text-slate-500 sm:text-sm md:text-xs lg:text-base">
                                    Additional guest:{' '}
                                    {money(
                                        stay.additionalHeadWeekdayPrice ?? 0,
                                    )}{' '}
                                    weekday /{' '}
                                    {money(
                                        stay.additionalHeadWeekendPrice ?? 0,
                                    )}{' '}
                                    weekend per night
                                </p>
                            )}
                    </div>

                    {hasAmenities && (
                        <div className="mt-4">
                            <h3 className="font-jakarta text-sm font-semibold text-slate-700 sm:text-base md:text-sm lg:text-lg">
                                Room Features
                            </h3>
                            <div className="mt-2 flex flex-wrap gap-2">
                                {amenityItems.map((amenity) => (
                                    <AmenityTag key={`catalog-${amenity.id}`}>
                                        {amenity.name}
                                    </AmenityTag>
                                ))}
                                {legacyAmenities.map((amenity, index) => (
                                    <AmenityTag
                                        key={`legacy-${amenity}-${index}`}
                                    >
                                        {amenity}
                                    </AmenityTag>
                                ))}
                            </div>
                        </div>
                    )}

                    <p className="mt-6 text-[13px] leading-relaxed text-slate-600 sm:text-sm md:text-xs lg:text-base">
                        {stay.description}
                    </p>

                    <button
                        type="button"
                        onClick={onToggleReservation}
                        disabled={
                            !isReservationSelected &&
                            (!datesValid || reservationBlocked)
                        }
                        title={
                            !isReservationSelected
                                ? !datesValid
                                    ? 'Choose valid dates before selecting a room.'
                                    : reservationBlocked
                                      ? stayCategoryConflictMessage(stay)
                                      : undefined
                                : undefined
                        }
                        className={`mt-5 min-h-11 rounded-lg px-4 text-[13px] font-semibold text-white transition focus-visible:outline-2 focus-visible:outline-offset-2 sm:text-sm md:text-xs lg:text-base ${
                            isReservationSelected
                                ? 'bg-emerald-600 hover:bg-emerald-700 focus-visible:outline-emerald-700'
                                : `bg-[#006dfc] hover:bg-blue-700 focus-visible:outline-[#006dfc] ${
                                      !datesValid || reservationBlocked
                                          ? 'disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500'
                                          : ''
                                  }`
                        }`}
                    >
                        {isReservationSelected
                            ? 'Remove from booking'
                            : !datesValid
                              ? 'Choose dates first'
                              : reservationBlocked
                                ? 'Blocked'
                                : 'Add to booking'}
                    </button>

                    {gallery.length > 1 && (
                        <div
                            role="group"
                            aria-label={`${stay.title} photo selector`}
                            className="mt-auto flex gap-2 overflow-x-auto pt-5 pb-1"
                        >
                            {gallery.map((image, index) => (
                                <button
                                    key={image}
                                    type="button"
                                    onClick={() => onSelectPhoto(image)}
                                    aria-label={`Show ${stay.title} photo ${index + 1}`}
                                    aria-pressed={activePhoto === image}
                                    className={`w-20 shrink-0 overflow-hidden rounded-md ring-2 transition sm:w-24 ${
                                        activePhoto === image
                                            ? 'ring-[#006dfc]'
                                            : 'ring-transparent hover:ring-slate-200'
                                    }`}
                                >
                                    <img
                                        src={image}
                                        alt=""
                                        className="aspect-[1.15] w-full object-cover"
                                    />
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </section>
    )
}
