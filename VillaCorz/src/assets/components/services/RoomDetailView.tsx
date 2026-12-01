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
    const gallery = stay.gallery.slice(0, 3)
    const amenityItems = stay.amenityItems ?? []
    const catalogNames = new Set(
        amenityItems.map((amenity) => amenity.name.toLocaleLowerCase()),
    )
    const legacyAmenities = stay.amenities.filter(
        (amenity) => !catalogNames.has(amenity.toLocaleLowerCase()),
    )
    const hasAmenities = amenityItems.length > 0 || legacyAmenities.length > 0

    return (
        <section aria-labelledby={titleId} className="mb-8 font-poppins">
            <button
                type="button"
                onClick={onBack}
                className="mb-3 inline-flex min-h-11 items-center rounded-lg px-3 text-xs font-medium text-slate-600 transition-colors sm:text-sm md:text-xs lg:text-base hover:bg-white hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc]"
            >
                Back to rooms
            </button>
            <div className="grid overflow-hidden rounded-xl border border-slate-100 bg-white shadow-[0_4px_18px_rgba(15,23,42,0.12)] md:grid-cols-[minmax(0,1.6fr)_minmax(220px,1fr)] lg:grid-cols-[minmax(0,1.6fr)_minmax(260px,1fr)]">
                {selectedPhoto ? (
                    <img
                        src={selectedPhoto}
                        alt={`${stay.title} interior`}
                        className="aspect-[1.65] h-full w-full object-cover md:aspect-auto md:min-h-[240px] lg:min-h-[300px]"
                    />
                ) : (
                    <div className="grid min-h-56 place-items-center bg-slate-100 text-xs text-slate-500 sm:text-sm md:min-h-[240px] md:text-xs lg:min-h-[300px] lg:text-base">
                        Photo unavailable
                    </div>
                )}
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
                        <div className="mt-auto grid grid-cols-3 gap-2 pt-5">
                            {gallery.map((image, index) => (
                                <button
                                    key={image}
                                    type="button"
                                    onClick={() => onSelectPhoto(image)}
                                    aria-label={`Show ${stay.title} photo ${index + 1}`}
                                    aria-pressed={selectedPhoto === image}
                                    className={`overflow-hidden rounded-md ring-2 transition ${
                                        selectedPhoto === image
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
