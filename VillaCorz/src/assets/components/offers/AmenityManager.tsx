import { useEffect, useState, type FormEvent } from 'react'
import axios from 'axios'
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react'
import {
    createAmenity,
    deleteAmenity,
    updateAmenity,
} from '../../../services/amenityService'
import type { Amenity, AmenityIconKey, AmenityPayload } from '../../../services/types'
import {
    amenityIconLabel,
    amenityIconOptions,
} from './amenityIconOptions'
import { AmenityGlyph } from './amenityIcons'

type AmenityManagerProps = {
    amenities: Amenity[]
    onClose: () => void
    onUpdated: (amenities: Amenity[]) => void
}

const focusRing =
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0066FF]'

const getErrorMessage = (error: unknown, fallback: string) => {
    if (axios.isAxiosError(error)) {
        const data = error.response?.data as
            | { message?: string; errors?: Record<string, string[]> }
            | undefined
        const firstError = Object.values(data?.errors ?? {}).flat()[0]

        return firstError ?? data?.message ?? fallback
    }

    return fallback
}

const AmenityManager = ({
    amenities,
    onClose,
    onUpdated,
}: AmenityManagerProps) => {
    const [name, setName] = useState('')
    const [icon, setIcon] = useState<AmenityIconKey>('sparkles')
    const [editing, setEditing] = useState<Amenity | null>(null)
    const [error, setError] = useState('')
    const [saving, setSaving] = useState(false)
    const [busyId, setBusyId] = useState<number | null>(null)

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && !saving) onClose()
        }
        const previousOverflow = document.body.style.overflow
        document.body.style.overflow = 'hidden'
        window.addEventListener('keydown', onKeyDown)

        return () => {
            document.body.style.overflow = previousOverflow
            window.removeEventListener('keydown', onKeyDown)
        }
    }, [onClose, saving])

    const resetForm = () => {
        setName('')
        setIcon('sparkles')
        setEditing(null)
    }

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        setError('')

        const trimmedName = name.trim()

        if (!trimmedName) {
            setError('Enter an amenity name.')
            return
        }

        const payload: AmenityPayload = { name: trimmedName, icon }
        setSaving(true)

        try {
            const response = editing
                ? await updateAmenity(editing.id, payload)
                : await createAmenity(payload)
            const saved = response.data.data
            const exists = amenities.some((amenity) => amenity.id === saved.id)
            const next = exists
                ? amenities.map((amenity) =>
                      amenity.id === saved.id ? saved : amenity,
                  )
                : [...amenities, saved]

            onUpdated(
                [...next].sort((left, right) =>
                    left.name.localeCompare(right.name),
                ),
            )
            resetForm()
        } catch (submitError) {
            setError(
                getErrorMessage(
                    submitError,
                    'Unable to save the amenity. Please try again.',
                ),
            )
        } finally {
            setSaving(false)
        }
    }

    const handleDelete = async (amenity: Amenity) => {
        setError('')
        setBusyId(amenity.id)

        try {
            await deleteAmenity(amenity.id)
            onUpdated(amenities.filter((item) => item.id !== amenity.id))

            if (editing?.id === amenity.id) resetForm()
        } catch (deleteError) {
            setError(
                getErrorMessage(
                    deleteError,
                    'Unable to delete the amenity. Please try again.',
                ),
            )
        } finally {
            setBusyId(null)
        }
    }

    const startEditing = (amenity: Amenity) => {
        setError('')
        setEditing(amenity)
        setName(amenity.name)
        setIcon(
            amenityIconOptions.some((option) => option.value === amenity.icon)
                ? (amenity.icon as AmenityIconKey)
                : 'sparkles',
        )
    }

    return (
        <div
            className="fixed inset-0 z-[120] flex items-start justify-center overflow-y-auto bg-slate-950/55 p-4 pt-12 pb-4 backdrop-blur-[4px]"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget && !saving) onClose()
            }}
        >
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="amenity-manager-title"
                className="max-h-[calc(100vh-6rem)] w-full max-w-3xl overflow-y-auto rounded-none border border-[#0066FF]/15 bg-white font-jakarta shadow-[0_24px_80px_rgba(0,48,121,0.22)]"
            >
                <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-[rgba(0,0,0,0.06)] bg-white/95 px-5 py-5 backdrop-blur sm:px-6">
                    <div>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#0066FF]">
                            Catalogue / Features
                        </p>
                        <h2
                            id="amenity-manager-title"
                            className="mt-1 font-jakarta text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl"
                        >
                            Amenity catalog
                        </h2>
                        <p className="mt-1 text-sm text-slate-500">
                            Add the amenities you offer and choose an icon for each one.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={saving}
                        aria-label="Close amenity catalog"
                        className={`inline-grid size-10 shrink-0 place-items-center rounded-xl border border-[rgba(0,0,0,0.08)] bg-white text-slate-500 transition hover:border-[#0066FF]/25 hover:bg-[#0066FF]/5 hover:text-[#0066FF] disabled:opacity-40 ${focusRing}`}
                    >
                        <X className="size-5" aria-hidden="true" />
                    </button>
                </header>

                <div className="space-y-6 px-5 py-5 sm:px-6 sm:py-6">
                    {error && (
                        <p
                            role="alert"
                            className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
                        >
                            {error}
                        </p>
                    )}

                    <form
                        onSubmit={(event) => void handleSubmit(event)}
                        className="rounded-xl border border-[rgba(0,0,0,0.08)] bg-white p-4 sm:p-5"
                    >
                        <h3 className="font-jakarta text-sm font-semibold text-slate-900">
                            {editing ? `Edit “${editing.name}”` : 'Add a new amenity'}
                        </h3>

                        <label
                            htmlFor="amenity-name"
                            className="mt-4 block text-xs font-semibold text-slate-600"
                        >
                            Amenity name
                        </label>
                        <input
                            id="amenity-name"
                            value={name}
                            maxLength={80}
                            onChange={(event) => {
                                setName(event.target.value)
                                setError('')
                            }}
                            placeholder="e.g. Karaoke"
                            disabled={saving}
                            className="mt-1.5 w-full rounded-xl border border-[rgba(0,0,0,0.1)] bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-[#0066FF] focus:ring-4 focus:ring-[#0066FF]/15 disabled:opacity-60"
                        />

                        <fieldset className="mt-4">
                            <legend className="text-xs font-semibold text-slate-600">
                                Icon
                            </legend>
                            <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
                                {amenityIconOptions.map((option) => {
                                    const selected = icon === option.value

                                    return (
                                        <button
                                            key={option.value}
                                            type="button"
                                            aria-pressed={selected}
                                            title={option.label}
                                            disabled={saving}
                                            onClick={() => setIcon(option.value)}
                                            className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-medium transition disabled:opacity-50 ${focusRing} ${
                                                selected
                                                    ? 'border-[#0066FF]/40 bg-[#0066FF]/10 text-[#0066FF]'
                                                    : 'border-[rgba(0,0,0,0.08)] bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                                            }`}
                                        >
                                            <option.Icon
                                                aria-hidden="true"
                                                className="size-4 shrink-0"
                                            />
                                            <span className="truncate">
                                                {option.label}
                                            </span>
                                        </button>
                                    )
                                })}
                            </div>
                        </fieldset>

                        <div className="mt-5 flex flex-wrap gap-2">
                            <button
                                type="submit"
                                disabled={saving}
                                className={`inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#0066FF] px-4 text-xs font-semibold text-white transition hover:bg-[#0059df] disabled:opacity-60 ${focusRing}`}
                            >
                                {saving ? (
                                    <Check className="size-4 animate-pulse" aria-hidden="true" />
                                ) : editing ? (
                                    <Pencil className="size-4" aria-hidden="true" />
                                ) : (
                                    <Plus className="size-4" aria-hidden="true" />
                                )}
                                {editing ? 'Save changes' : 'Add amenity'}
                            </button>
                            {editing && (
                                <button
                                    type="button"
                                    onClick={resetForm}
                                    disabled={saving}
                                    className={`inline-flex min-h-11 items-center rounded-xl border border-[rgba(0,0,0,0.08)] px-4 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-60 ${focusRing}`}
                                >
                                    Cancel
                                </button>
                            )}
                        </div>
                    </form>

                    <div>
                        <h3 className="font-jakarta text-sm font-semibold text-slate-900">
                            Existing amenities
                        </h3>
                        {amenities.length === 0 ? (
                            <p className="mt-2 text-sm text-slate-500">
                                No amenities yet. Add one above.
                            </p>
                        ) : (
                            <ul className="mt-2 divide-y divide-[rgba(0,0,0,0.06)] overflow-hidden rounded-xl border border-[rgba(0,0,0,0.08)] bg-white">
                                {amenities.map((amenity) => (
                                    <li
                                        key={amenity.id}
                                        className="flex items-center gap-3 px-3.5 py-3"
                                    >
                                        <span className="inline-grid size-8 shrink-0 place-items-center rounded-lg bg-[#0066FF]/10 text-[#0066FF]">
                                            <AmenityGlyph icon={amenity.icon} className="size-4" />
                                        </span>
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-sm font-medium text-slate-900">
                                                {amenity.name}
                                            </p>
                                            <p className="text-xs text-slate-500">
                                                {amenityIconLabel(amenity.icon)}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => startEditing(amenity)}
                                            disabled={saving || busyId !== null}
                                            aria-label={`Edit ${amenity.name}`}
                                            className={`inline-grid size-9 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-[#0066FF] disabled:opacity-40 ${focusRing}`}
                                        >
                                            <Pencil className="size-4" aria-hidden="true" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => void handleDelete(amenity)}
                                            disabled={saving || busyId === amenity.id}
                                            aria-label={`Delete ${amenity.name}`}
                                            className={`inline-grid size-9 place-items-center rounded-lg text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 ${focusRing}`}
                                        >
                                            <Trash2 className="size-4" aria-hidden="true" />
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>
            </section>
        </div>
    )
}

export default AmenityManager
