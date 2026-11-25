import ServiceTile from '../ui/InteractiveComponents/ServiceTile'
import { stayCategoryConflictMessage, type Stay } from './shared'

export function ExclusiveAccommodationSection({
    stay,
    loading = false,
    selectedStay,
    selectedRoomIds,
    unavailable = false,
    reservationBlocked = false,
    activePhoto,
    onSelectStay,
    onToggleReservation,
    onSelectPhoto,
}: {
    stay: Stay | null
    loading?: boolean
    selectedStay: Stay | null
    selectedRoomIds: string[]
    unavailable?: boolean
    reservationBlocked?: boolean
    activePhoto: string
    onSelectStay: (stay: Stay) => void
    onToggleReservation: (stay: Stay) => void
    onSelectPhoto: (image: string) => void
}) {
    const showSkeleton = loading && !stay
    const isReservationSelected = Boolean(stay && selectedRoomIds.includes(stay.id))
    const selectedRoomNumber = stay
        ? selectedRoomIds.indexOf(stay.id) + 1 || undefined
        : undefined

    if (showSkeleton) {
        return (
            <section
                aria-labelledby="exclusive-title"
                className="mb-8 sm:mb-11 md:mb-7"
                aria-busy="true"
            >
                <div className="mb-3">
                    <h2
                        id="exclusive-title"
                        className="text-base font-bold text-[#171717] sm:text-lg md:text-base"
                    >
                        Whole villa
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500 sm:text-sm md:text-xs">
                        Choose the whole villa in the booking panel to reserve it for your group.
                    </p>
                </div>
                <div role="status" aria-label="Loading whole villa">
                    <span className="sr-only">Loading whole villa.</span>
                    <div aria-hidden="true">
                        <div className="relative overflow-hidden rounded-xl shadow-md border border-slate-200">
                            <div className="relative h-44 w-full overflow-hidden bg-slate-100 sm:h-56 md:h-52 lg:h-60">
                                <div className="absolute inset-0 animate-pulse bg-slate-200/70 motion-reduce:animate-none" />
                                <div className="absolute inset-x-0 bottom-0 p-3 sm:p-4">
                                    <div className="h-16 w-full max-w-[360px] animate-pulse bg-white/80 motion-reduce:animate-none sm:max-w-[420px]" />
                                    <div className="mt-2 flex w-full max-w-[360px] gap-2 sm:max-w-[420px]">
                                        <div className="h-11 flex-1 animate-pulse rounded-md bg-white/80 motion-reduce:animate-none" />
                                        <div className="h-11 flex-1 animate-pulse rounded-md bg-white/70 motion-reduce:animate-none" />
                                    </div>
                                    <div className="mt-3 flex items-end justify-between gap-3">
                                        <div className="space-y-1.5">
                                            <div className="h-5 w-28 animate-pulse rounded bg-white/70 motion-reduce:animate-none" />
                                            <div className="h-3 w-36 animate-pulse rounded bg-white/60 motion-reduce:animate-none" />
                                        </div>
                                        <div className="h-14 w-20 animate-pulse rounded-md bg-white/45 motion-reduce:animate-none" />
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-2 pb-2">
                            {Array.from({ length: 3 }).map((_, index) => (
                                <div
                                    key={index}
                                    className="h-14 w-20 animate-pulse rounded-lg bg-slate-200 motion-reduce:animate-none sm:h-16 sm:w-24 md:h-14 md:w-20"
                                />
                            ))}
                        </div>
                    </div>
                </div>
            </section>
        )
    }

    if (!stay) return null

    return (
        <section aria-labelledby="exclusive-title" className="mb-8 sm:mb-11 md:mb-7">
            <div className="mb-3">
                <h2 id="exclusive-title" className="text-base font-bold text-[#171717] sm:text-lg md:text-base">
                    Whole villa
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 sm:text-sm md:text-xs">
                    Choose the whole villa in the booking panel to reserve it for your group.
                </p>
            </div>
            <ServiceTile
                variant="exclusive"
                stay={stay}
                isSelected={selectedStay?.id === stay.id}
                activePhoto={activePhoto}
                gallery={stay.gallery}
                unavailable={unavailable}
                isReservationSelected={isReservationSelected}
                selectedRoomNumber={selectedRoomNumber}
                reservationBlocked={reservationBlocked}
                reservationBlockedMessage={reservationBlocked ? stayCategoryConflictMessage(stay) : ''}
                onSelect={() => onSelectStay(stay)}
                onSelectPhoto={onSelectPhoto}
                onToggleReservation={() => onToggleReservation(stay)}
            />
        </section>
    )
}
