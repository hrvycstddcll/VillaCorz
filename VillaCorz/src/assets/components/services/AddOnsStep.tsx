import { Minus, Plus, Sparkles } from 'lucide-react'
import { money } from '../../../lib/format'
import type { Activity, SelectedAddOn } from '../../../services/types'

const fallbackImage =
    'https://res.cloudinary.com/ql4hruc3/image/upload/v1795364279/villacorz/ui/src/assets/images/wholevilla.png'

type AddOnsStepProps = {
    activities: Activity[]
    loading: boolean
    error: string
    selected: SelectedAddOn[]
    onChange: (next: SelectedAddOn[]) => void
    onSkip: () => void
}

const AddOnsStep = ({
    activities,
    loading,
    error,
    selected,
    onChange,
    onSkip,
}: AddOnsStepProps) => {
    const toggle = (activity: Activity) => {
        const exists = selected.some((item) => item.activity_id === activity.id)
        if (exists) {
            onChange(selected.filter((item) => item.activity_id !== activity.id))
            return
        }

        onChange([
            ...selected,
            {
                activity_id: activity.id,
                name: activity.name,
                price: Number(activity.price),
                image_url: activity.image_url,
                quantity: 1,
            },
        ])
    }

    const setQuantity = (activityId: number, quantity: number) => {
        onChange(
            selected.map((item) =>
                item.activity_id === activityId
                    ? { ...item, quantity: Math.max(1, Math.min(50, quantity)) }
                    : item,
            ),
        )
    }

    const addOnTotal = selected.reduce(
        (total, item) => total + item.price * item.quantity,
        0,
    )

    return (
        <section aria-labelledby="addons-heading" className="min-w-0">
            <header className="mb-5">
                <div className="flex items-center gap-2">
                    <Sparkles className="size-5 text-[#006dfc]" aria-hidden="true" />
                    <h2
                        id="addons-heading"
                        className="font-jakarta text-lg font-bold tracking-[-0.02em] text-[#171717] sm:text-xl lg:text-2xl"
                    >
                        Make your stay yours
                    </h2>
                </div>
                <p className="mt-1.5 max-w-2xl font-poppins text-[13px] leading-relaxed text-slate-500 sm:text-sm lg:text-base">
                    Add activities to your booking or skip this step — you can still
                    continue with just your rooms.
                </p>
            </header>

            {error && (
                <p
                    role="alert"
                    className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 font-poppins text-[13px] text-rose-800 sm:text-sm"
                >
                    {error}
                </p>
            )}

            {loading ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {[1, 2, 3].map((item) => (
                        <div
                            key={item}
                            className="h-72 animate-pulse rounded-2xl border border-slate-100 bg-slate-100/70"
                        />
                    ))}
                </div>
            ) : activities.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center">
                    <p className="font-jakarta text-sm font-semibold text-slate-800">
                        No activities available right now
                    </p>
                    <p className="mt-1 font-poppins text-[13px] text-slate-500">
                        You can skip this step and continue with your stay.
                    </p>
                </div>
            ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {activities.map((activity) => {
                        const chosen = selected.find(
                            (item) => item.activity_id === activity.id,
                        )
                        const price = Number(activity.price)

                        return (
                            <article
                                key={activity.id}
                                className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-white transition ${
                                    chosen
                                        ? 'border-[#006dfc] shadow-[0_10px_30px_rgba(0,109,252,0.12)]'
                                        : 'border-slate-200 hover:border-[#006dfc]/40'
                                }`}
                            >
                                <div className="relative h-36 w-full overflow-hidden bg-slate-100">
                                    <img
                                        src={activity.image_url || fallbackImage}
                                        alt={activity.name}
                                        loading="lazy"
                                        className="size-full object-cover"
                                    />
                                    {chosen && (
                                        <span className="absolute right-2 top-2 rounded-full bg-[#006dfc] px-2.5 py-1 font-poppins text-[10px] font-semibold uppercase tracking-wide text-white">
                                            Added
                                        </span>
                                    )}
                                </div>
                                <div className="flex flex-1 flex-col p-4">
                                    <h3 className="font-jakarta text-sm font-semibold text-slate-950 sm:text-base">
                                        {activity.name}
                                    </h3>
                                    <p className="mt-1.5 flex-1 font-poppins text-[13px] leading-relaxed text-slate-500 sm:text-sm">
                                        {activity.description || 'Ask our team for details about this activity.'}
                                    </p>
                                    <p className="mt-3 font-jakarta text-lg font-semibold tabular-nums text-[#006dfc]">
                                        {money(price)}
                                        <span className="ml-1 font-poppins text-[11px] font-normal text-slate-400">
                                            / participant
                                        </span>
                                    </p>

                                    {chosen && (
                                        <div className="mt-3 flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2">
                                            <span className="font-poppins text-xs text-slate-600 sm:text-sm">
                                                Participants
                                            </span>
                                            <div className="flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setQuantity(activity.id, chosen.quantity - 1)
                                                    }
                                                    disabled={chosen.quantity <= 1}
                                                    aria-label={`Remove one participant from ${activity.name}`}
                                                    className="grid size-8 place-items-center rounded-full border border-[#006dfc] text-[#006dfc] disabled:cursor-not-allowed disabled:opacity-40"
                                                >
                                                    <Minus className="size-3" aria-hidden="true" />
                                                </button>
                                                <span className="w-5 text-center font-jakarta text-sm font-semibold tabular-nums text-slate-900">
                                                    {chosen.quantity}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setQuantity(activity.id, chosen.quantity + 1)
                                                    }
                                                    aria-label={`Add one participant to ${activity.name}`}
                                                    className="grid size-8 place-items-center rounded-full border border-[#006dfc] text-[#006dfc]"
                                                >
                                                    <Plus className="size-3" aria-hidden="true" />
                                                </button>
                                            </div>
                                        </div>
                                    )}

                                    <button
                                        type="button"
                                        onClick={() => toggle(activity)}
                                        className={`mt-3 min-h-11 w-full rounded-lg px-3 text-[13px] font-semibold transition sm:text-sm ${
                                            chosen
                                                ? 'border border-slate-200 bg-white text-slate-600 hover:border-rose-200 hover:text-rose-600'
                                                : 'bg-[#006dfc] text-white hover:bg-[#005bd4]'
                                        }`}
                                    >
                                        {chosen ? 'Remove' : 'Add activity'}
                                    </button>
                                </div>
                            </article>
                        )
                    })}
                </div>
            )}

            <div className="mt-5 flex flex-col gap-3 rounded-xl border border-slate-100 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <p className="font-poppins text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                        Activities total
                    </p>
                    <p className="mt-1 font-jakarta text-xl font-semibold tabular-nums text-[#006dfc]">
                        {money(addOnTotal)}
                    </p>
                </div>
                <button
                    type="button"
                    onClick={onSkip}
                    className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-200 bg-white px-5 font-poppins text-[13px] font-semibold text-slate-600 transition hover:border-[#006dfc]/40 hover:text-[#006dfc] sm:text-sm"
                >
                    Skip and continue
                </button>
            </div>
        </section>
    )
}

export default AddOnsStep
