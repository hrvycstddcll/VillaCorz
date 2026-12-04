import { money } from '../../../../lib/format'
import { Check, ImageOff, X } from 'lucide-react'
const star = 'https://res.cloudinary.com/ql4hruc3/image/upload/v1795364253/villacorz/ui/src/assets/images/star.png'

export type ServiceTileStay = {
    id: string
    title: string
    image: string
    price: number
    weekendPrice?: number
    originalPrice?: number
    weekendOriginalPrice?: number
    discountLabel?: string
    capacity: string
    rating?: string
    ratingAverage?: number | null
    reviewsCount?: number
    badge?: string
}

type RoomTileProps = {
    variant: 'room'
    stay: ServiceTileStay
    isSelected: boolean
    isReservationSelected: boolean
    selectedRoomNumber?: number
    unavailable?: boolean
    reservationBlocked?: boolean
    reservationBlockedMessage?: string
    onSelect: () => void
    onToggleReservation: () => void
}

type ExclusiveTileProps = {
    variant: 'exclusive'
    stay: ServiceTileStay
    isSelected: boolean
    activePhoto: string
    gallery: string[]
    unavailable?: boolean
    isReservationSelected?: boolean
    selectedRoomNumber?: number
    reservationBlocked?: boolean
    reservationBlockedMessage?: string
    onSelect: () => void
    onSelectPhoto: (image: string) => void
    onToggleReservation?: () => void
}

type ServiceTileProps = RoomTileProps | ExclusiveTileProps

const DiscountBadge = ({ label }: { label: string }) => {
    const percent = label.match(/(\d+(?:\.\d+)?)\s*%/)?.[1]
    const isUpTo = label.toLowerCase().startsWith('up to')
    const text = percent ? `${isUpTo ? 'Up to ' : ''}${percent}% OFF` : label

    return (
        <span className="pointer-events-none absolute top-3 left-3 z-10 rounded-xl bg-[#0057FF] px-3 py-1 text-xs font-extrabold tracking-wide text-white uppercase shadow-md">
            {text}
        </span>
    )
}

const RatingBadge = ({ rating }: { rating: string }) => (
    <span
        role="img"
        aria-label={`Rated ${rating} out of 5`}
        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-black/45 px-1.5 py-0.5 font-semibold leading-none text-white backdrop-blur-sm"
    >
        <img
            src={star}
            alt=""
            aria-hidden="true"
            className="size-3 shrink-0 object-contain"
        />
        <span aria-hidden="true" className="text-[11px] leading-tight">
            {rating}
        </span>
    </span>
)

const ServiceTile = (props: ServiceTileProps) => {
    if (props.variant === 'exclusive') {
        const {
            stay,
            isSelected,
            activePhoto,
            gallery,
            unavailable = false,
            isReservationSelected = false,
            selectedRoomNumber,
            reservationBlocked = false,
            reservationBlockedMessage = '',
            onSelect,
            onSelectPhoto,
            onToggleReservation,
        } = props
        const hasWeekdayOriginal =
            stay.originalPrice != null && stay.originalPrice > stay.price
        const weekendPrice = stay.weekendPrice ?? stay.price
        const hasWeekendOriginal =
            stay.weekendOriginalPrice != null &&
            stay.weekendOriginalPrice > weekendPrice

        return (
            <>
                <div className={`group relative overflow-hidden rounded-xl shadow-md border ${
                    isSelected || isReservationSelected
                        ? 'border-[#006dfc]'
                        : 'border-slate-200 hover:border-[#006dfc]'
                } ${unavailable ? 'opacity-60 saturate-50' : ''}`}>
                    <button
                        type="button"
                        onClick={onSelect}
                        aria-pressed={isSelected}
                        aria-label="View whole villa photos and details"
                        className="block w-full text-left"
                    >
                        {stay.image ? (
                            <img
                                src={isSelected ? activePhoto : stay.image}
                                alt="Blue-roofed Villa Corz beach house"
                                loading="lazy"
                                decoding="async"
                                className="h-44 w-full object-cover transition duration-500 group-hover:scale-[1.01] sm:h-56 md:h-52 lg:h-60"
                            />
                        ) : (
                            <div className="flex h-44 w-full items-center justify-center bg-slate-100 text-slate-400 sm:h-56 md:h-52 lg:h-60">
                                <div className="flex flex-col items-center gap-2">
                                    <ImageOff className="size-8" aria-hidden="true" />
                                    <span className="text-xs font-medium">
                                        No image
                                    </span>
                                </div>
                            </div>
                        )}
                        <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 bottom-0 top-[50%] bg-gradient-to-t from-slate-950/90 via-slate-950/55 to-transparent shadow-[0_-8px_20px_rgba(0,0,0,0.2)] backdrop-blur-[1px]"
                        />
                    </button>

                    {stay.discountLabel ? <DiscountBadge label={stay.discountLabel} /> : null}
                    {isReservationSelected ? (
                        <span className={`pointer-events-none absolute left-3 z-20 inline-flex items-center gap-1 rounded-full bg-[#006dfc] px-2 py-1 text-[10px] font-semibold text-white shadow-sm sm:text-[11px] ${stay.discountLabel ? 'top-12' : 'top-3'}`}>
                            <Check className="size-3 shrink-0" aria-hidden="true" />
                            Added{selectedRoomNumber ? ` · Room ${selectedRoomNumber}` : ''}
                        </span>
                    ) : null}
                    {unavailable ? (
                        <span className={`pointer-events-none absolute left-3 z-20 rounded-full bg-slate-900/80 px-2.5 py-1 text-[10px] font-semibold text-white shadow-sm sm:text-[11px] ${
                            stay.discountLabel && isReservationSelected
                                ? 'top-[4.75rem]'
                                : stay.discountLabel
                                  ? 'top-12'
                                  : isReservationSelected
                                    ? 'top-10'
                                    : 'top-3'
                        }`}>
                            Unavailable
                        </span>
                    ) : null}

                    <div className="pointer-events-none absolute inset-x-0 bottom-0 p-3 text-white sm:p-4">
                        <div className="flex items-end justify-between gap-3">
                            <div className="min-w-0">
                                <div className="inline-flex w-full max-w-[460px] min-w-0 items-center justify-between gap-3 bg-white px-3 py-2 text-[#006dfc] shadow-sm sm:max-w-[540px] sm:px-3.5">
                                    <span className="shrink-0 text-left text-xs font-semibold italic leading-tight sm:text-sm">
                                        Weekdays
                                        <span className="block text-[10px] font-medium sm:text-[11px]">Mon - Thu</span>
                                    </span>
                                    <span className="min-w-0 text-right tabular-nums">
                                        <span className="block whitespace-nowrap text-xl font-bold leading-none sm:text-2xl">
                                            {money(stay.price)}
                                        </span>
                                        {hasWeekdayOriginal && (
                                            <span className="block whitespace-nowrap text-[10px] font-medium leading-none text-slate-500 line-through sm:text-[11px]">
                                                {money(stay.originalPrice!)}
                                            </span>
                                        )}
                                    </span>
                                </div>

                                <div className="mt-2 min-w-0">
                                    <p className="text-base font-bold leading-tight sm:text-lg">Whole Villa</p>
                                    <div className="mt-1 flex min-w-0 items-center gap-1.5 text-[11px] leading-tight text-white/90 sm:text-xs">
                                        <span className="truncate">{stay.capacity}</span>
                                        {stay.rating && <RatingBadge rating={stay.rating} />}
                                    </div>
                                </div>
                            </div>

                            <div className="pointer-events-auto flex shrink-0 flex-col items-end gap-2">
                                <span className="inline-flex shrink-0 flex-col items-center justify-center rounded-md bg-white/20 px-2.5 py-1.5 text-center shadow-sm ring-1 ring-white/25 backdrop-blur-sm">
                                    <span className="block text-[10px] font-medium leading-tight sm:text-[11px]">Weekends</span>
                                    <span className="block whitespace-nowrap text-base font-bold leading-tight tabular-nums sm:text-lg">
                                        {money(weekendPrice)}
                                    </span>
                                    {hasWeekendOriginal && (
                                        <span className="block whitespace-nowrap text-[10px] font-medium leading-tight text-white/80 line-through sm:text-[11px]">
                                            {money(stay.weekendOriginalPrice!)}
                                        </span>
                                    )}
                                </span>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={onSelect}
                                        className="inline-flex min-h-11 items-center justify-center rounded-md bg-white px-3 py-2 text-xs font-semibold text-[#006dfc] shadow-sm transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:text-sm"
                                    >
                                        View details
                                    </button>
                                    <button
                                        type="button"
                                        onClick={onToggleReservation}
                                        disabled={
                                            !onToggleReservation ||
                                            ((unavailable || reservationBlocked) && !isReservationSelected)
                                        }
                                        title={
                                            reservationBlocked && !isReservationSelected
                                                ? reservationBlockedMessage
                                                : undefined
                                        }
                                        aria-label={
                                            isReservationSelected
                                                ? `Remove ${stay.title} from your booking`
                                                : unavailable
                                                  ? `${stay.title} is unavailable for these dates`
                                                  : reservationBlocked
                                                    ? `${stay.title} cannot be added. ${reservationBlockedMessage}`
                                                    : `Add ${stay.title} to your booking`
                                        }
                                        className={`inline-flex min-h-11 items-center justify-center gap-1 rounded-md px-3 py-2 text-xs font-semibold whitespace-nowrap shadow-sm transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm ${
                                            isReservationSelected
                                                ? 'bg-[#006dfc] text-white hover:bg-blue-700'
                                                : 'bg-[#006dfc] text-white hover:bg-blue-700'
                                        }`}
                                    >
                                        {isReservationSelected ? (
                                            <>
                                                <X className="size-4" aria-hidden="true" />
                                                Remove
                                            </>
                                        ) : unavailable ? (
                                            'Unavailable'
                                        ) : reservationBlocked ? (
                                            'Blocked'
                                        ) : (
                                            'Add whole villa'
                                        )}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="mt-2 flex flex-wrap gap-2 pb-2">
                    {gallery.map((image, index) => (
                        <button
                            key={image}
                            type="button"
                            onClick={() => onSelectPhoto(image)}
                            aria-label={`Show whole villa photo ${index + 1}`}
                            aria-pressed={isSelected && activePhoto === image}
                            className={`shrink-0 overflow-hidden rounded-lg ring-2 transition ${
                                isSelected && activePhoto === image
                                    ? 'ring-[#006dfc]'
                                    : 'ring-transparent'
                            }`}
                        >
                            <img src={image} alt="" loading="lazy" decoding="async" className="h-14 w-20 object-cover sm:h-16 sm:w-24" />
                        </button>
                    ))}
                </div>
            </>
        )
    }

    const {
        stay,
        isSelected,
        isReservationSelected,
        selectedRoomNumber,
        unavailable = false,
        reservationBlocked = false,
        reservationBlockedMessage = '',
        onSelect,
        onToggleReservation,
    } = props

    return (
        <article
            className={`group relative min-w-0 overflow-hidden rounded-xl bg-white text-left shadow-md border ${
                isSelected || isReservationSelected
                    ? 'border-[#006dfc]'
                    : 'border-slate-200 hover:border-[#006dfc]'
            } ${unavailable ? 'opacity-60 saturate-50' : ''}`}
        >
            <div className="relative aspect-[5/4] w-full overflow-hidden bg-slate-100">
                <button
                    type="button"
                    onClick={onSelect}
                    aria-label={`View ${stay.title} photo and details`}
                    className="absolute inset-0 block w-full focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#006dfc]"
                >
                    {stay.image ? (
                        <img
                            src={stay.image}
                            alt={`${stay.title} interior`}
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full scale-[1.02] object-cover transition duration-500 group-hover:scale-[1.06] motion-reduce:transition-none"
                        />
                    ) : (
                        <span className="absolute inset-0 flex items-center justify-center text-slate-400">
                            <span className="flex flex-col items-center gap-2">
                                <ImageOff className="size-8" aria-hidden="true" />
                                <span className="text-xs font-medium">
                                    No image
                                </span>
                            </span>
                        </span>
                    )}
                </button>

                <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 top-[35%] bg-gradient-to-t from-slate-950/95 via-slate-950/65 to-transparent shadow-[0_-8px_20px_rgba(0,0,0,0.2)] backdrop-blur-[1px]"
                />

                {stay.discountLabel ? <DiscountBadge label={stay.discountLabel} /> : null}
                {stay.badge ? (
                    <span className="pointer-events-none absolute right-2 top-[5.75rem] z-20 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-semibold leading-tight text-[#006dfc] shadow-sm ring-1 ring-black/5 dark:ring-white/10 sm:right-2.5 sm:top-[6.25rem] sm:text-[11px]">
                        {stay.badge}
                    </span>
                ) : null}
                {isReservationSelected ? (
                    <span className={`pointer-events-none absolute left-3 z-20 inline-flex items-center gap-1 rounded-full bg-[#006dfc] px-2 py-1 text-[10px] font-semibold text-white shadow-sm sm:text-[11px] ${stay.discountLabel ? 'top-12' : 'top-3'}`}>
                        <Check className="size-3 shrink-0" aria-hidden="true" />
                        Added{selectedRoomNumber ? ` · Room ${selectedRoomNumber}` : ''}
                    </span>
                ) : null}
                {unavailable ? (
                    <span className={`pointer-events-none absolute left-3 z-20 rounded-full bg-slate-900/80 px-2 py-1 text-[10px] font-semibold text-white shadow-sm sm:text-[11px] ${
                        stay.discountLabel && isReservationSelected
                            ? 'top-[4.75rem]'
                            : stay.discountLabel
                              ? 'top-12'
                              : isReservationSelected
                                ? 'top-10'
                                : 'top-3'
                    }`}>
                        Unavailable
                    </span>
                ) : null}

                <span className="pointer-events-none absolute inset-x-0 bottom-0 grid gap-1.5 p-3 text-white sm:p-3">
                    <span className="flex min-w-0 items-stretch gap-1.5">
                        <span className="inline-flex min-h-10 min-w-0 flex-1 items-center gap-2 bg-white px-2.5 py-1.5 text-[#006dfc] shadow-sm ring-1 ring-black/5 dark:ring-white/10">
                            <span className="shrink-0 text-left text-[11px] font-semibold italic leading-tight">
                                Weekdays
                                <span className="block text-[10px] font-medium leading-tight">Mon - Thu</span>
                            </span>
                            <span className="min-w-0 flex-1 text-right tabular-nums">
                                <span className="block whitespace-nowrap text-sm font-bold leading-none">
                                    {money(stay.price)}
                                </span>
                                {stay.originalPrice != null &&
                                    stay.originalPrice > stay.price && (
                                        <span className="block whitespace-nowrap text-[10px] font-medium leading-none text-slate-500 line-through">
                                            {money(stay.originalPrice)}
                                        </span>
                                    )}
                            </span>
                        </span>

                        <span className="flex shrink-0 flex-col items-center justify-center rounded-md bg-white/20 px-1.5 py-1 text-center shadow-sm ring-1 ring-white/25 backdrop-blur-sm">
                            <span className="block text-[10px] font-medium leading-tight">
                                Weekends
                            </span>
                            <span className="block whitespace-nowrap text-[11px] font-bold leading-tight tabular-nums">
                                {money(stay.weekendPrice ?? stay.price)}
                            </span>
                            {stay.weekendOriginalPrice != null &&
                                stay.weekendOriginalPrice >
                                    (stay.weekendPrice ?? stay.price) && (
                                    <span className="block whitespace-nowrap text-[9px] font-medium leading-tight text-white/80 line-through">
                                        {money(stay.weekendOriginalPrice)}
                                    </span>
                                )}
                        </span>
                    </span>

                    <span className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
                        <span className="min-w-0">
                            <span className="flex min-w-0 items-center gap-1.5">
                                <span
                                    className="block truncate text-sm font-bold leading-tight"
                                    title={stay.title}
                                >
                                    {stay.title}
                                </span>
                                {stay.rating && (
                                    <RatingBadge rating={stay.rating} />
                                )}
                            </span>
                            <span className="mt-1 flex min-w-0 items-center gap-1.5 text-[11px] leading-tight text-white/90">
                                <span className="whitespace-nowrap">{stay.capacity}</span>
                            </span>
                        </span>

                        <button
                            type="button"
                            onClick={onToggleReservation}
                            disabled={
                                (unavailable || reservationBlocked) &&
                                !isReservationSelected
                            }
                            title={
                                reservationBlocked && !isReservationSelected
                                    ? reservationBlockedMessage
                                    : undefined
                            }
                            aria-label={
                                isReservationSelected
                                    ? `Remove ${stay.title} from your booking`
                                    : unavailable
                                      ? `${stay.title} is unavailable for these dates`
                                      : reservationBlocked
                                        ? `${stay.title} cannot be added. ${reservationBlockedMessage}`
                                        : `Add ${stay.title} to your booking, good for ${stay.capacity}`
                            }
                            aria-pressed={isReservationSelected}
                            className={`pointer-events-auto inline-flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap shadow-sm ring-1 ring-black/5 transition-colors duration-200 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-70 dark:ring-white/10 md:min-h-10 ${
                                isReservationSelected
                                    ? 'bg-[#006dfc] text-white hover:bg-blue-700'
                                    : 'bg-white text-[#006dfc] hover:bg-[#006dfc] hover:text-white'
                            }`}
                        >
                            {isReservationSelected ? (
                                <>
                                    <X className="size-3.5" aria-hidden="true" />
                                    Remove
                                </>
                            ) : unavailable ? (
                                'Unavailable'
                            ) : reservationBlocked ? (
                                'Blocked'
                            ) : (
                                'Add room'
                            )}
                        </button>
                    </span>
                </span>
            </div>
        </article>
    )
}

export default ServiceTile
