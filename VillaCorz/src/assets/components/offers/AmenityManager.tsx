import { useEffect, useState, type FormEvent } from 'react'
import axios from 'axios'
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react'
import {
    createAmenity,
    deleteAmenity,
    updateAmenity,
} from '../../../services/amenityService'
import type { Amenity, AmenityPayload } from '../../../services/types'
import {
    adminModalBodyClassName,
    adminModalHeaderClassName,
    adminModalOverlayClassName,
    adminModalPanelClassName,
} from '../ui/ModalComponents/adminModalStyles'
import { AmenityTag } from '../ui/AmenityTag'
import ConfirmDialog from './ConfirmDialog'

type AmenityManagerProps = {
    amenities: Amenity[]
    loading?: boolean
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
    loading = false,
    onClose,
    onUpdated,
}: AmenityManagerProps) => {
    const [name, setName] = useState('')
    const [editing, setEditing] = useState<Amenity | null>(null)
    const [error, setError] = useState('')
    const [saving, setSaving] = useState(false)
    const [busyId, setBusyId] = useState<number | null>(null)
    const [deletingAmenity, setDeletingAmenity] = useState<Amenity | null>(null)
    const [deleteError, setDeleteError] = useState('')
    const [deleting, setDeleting] = useState(false)

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && !saving && !deletingAmenity) onClose()
        }
        const previousOverflow = document.body.style.overflow
        document.body.style.overflow = 'hidden'
        window.addEventListener('keydown', onKeyDown)

        return () => {
            document.body.style.overflow = previousOverflow
            window.removeEventListener('keydown', onKeyDown)
        }
    }, [deletingAmenity, onClose, saving])

    const resetForm = () => {
        setName('')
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

        const payload: AmenityPayload = { name: trimmedName }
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

    const handleDelete = async (amenity: Amenity): Promise<boolean> => {
        setDeleteError('')
        setBusyId(amenity.id)
        setDeleting(true)

        try {
            await deleteAmenity(amenity.id)
            onUpdated(amenities.filter((item) => item.id !== amenity.id))

            if (editing?.id === amenity.id) resetForm()
            return true
        } catch (failure) {
            setDeleteError(
                getErrorMessage(
                    failure,
                    'Unable to delete the amenity. Please try again.',
                ),
            )
            return false
        } finally {
            setBusyId(null)
            setDeleting(false)
        }
    }

    const startEditing = (amenity: Amenity) => {
        setError('')
        setEditing(amenity)
        setName(amenity.name)
    }

    return (
        <>
            <div
                className={`${adminModalOverlayClassName} z-[120]`}
            onMouseDown={(event) => {
                if (event.target === event.currentTarget && !saving) onClose()
            }}
        >
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="amenity-manager-title"
                className={`${adminModalPanelClassName} max-w-3xl`}
            >
                <header className={adminModalHeaderClassName}>
                    <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0066FF]">
                            Catalogue / Features
                        </p>
                        <h2
                            id="amenity-manager-title"
                            className="mt-1 font-jakarta text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl"
                        >
                            Amenity catalog
                        </h2>
                        <p className="mt-1 text-sm text-slate-500">
                            Add and manage the amenities you offer.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={saving}
                        aria-label="Close amenity catalog"
                        className={`inline-grid size-11 shrink-0 place-items-center rounded-xl border border-[rgba(0,0,0,0.08)] bg-white text-slate-500 transition hover:border-[#0066FF]/25 hover:bg-[#0066FF]/5 hover:text-[#0066FF] disabled:opacity-40 ${focusRing}`}
                    >
                        <X className="size-5" aria-hidden="true" />
                    </button>
                </header>

                <div className={`${adminModalBodyClassName} space-y-5`}>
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
                            className="mt-1.5 w-full rounded-xl border border-[rgba(0,0,0,0.1)] bg-white px-3.5 py-2.5 text-base text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-[#0066FF] focus:ring-4 focus:ring-[#0066FF]/15 disabled:opacity-60 lg:text-sm"
                        />

                        <div className="mt-5 flex flex-wrap gap-2">
                            <button
                                type="submit"
                                disabled={saving}
                                className={`inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#0066FF] px-4 text-sm font-semibold text-white transition hover:bg-[#0059df] disabled:opacity-60 ${focusRing}`}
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
                                    className={`inline-flex min-h-11 items-center rounded-xl border border-[rgba(0,0,0,0.08)] px-4 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-60 ${focusRing}`}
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
                        {loading && amenities.length === 0 ? (
                            <div className="mt-2 overflow-hidden rounded-xl border border-[rgba(0,0,0,0.08)] bg-white">
                                <p role="status" className="sr-only">
                                    Loading amenities…
                                </p>
                                <div
                                    aria-hidden="true"
                                    className="divide-y divide-[rgba(0,0,0,0.06)]"
                                >
                                    {[1, 2, 3].map((item) => (
                                        <div
                                            key={item}
                                            className="flex items-center gap-3 px-3.5 py-3"
                                        >
                                            <div className="h-7 w-24 animate-pulse rounded-full bg-slate-200 motion-reduce:animate-none" />
                                            <div className="ml-auto size-11 animate-pulse rounded-lg bg-slate-100 motion-reduce:animate-none" />
                                            <div className="size-11 animate-pulse rounded-lg bg-slate-100 motion-reduce:animate-none" />
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ) : amenities.length === 0 ? (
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
                                        <div className="min-w-0 flex-1">
                                            <AmenityTag>{amenity.name}</AmenityTag>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => startEditing(amenity)}
                                            disabled={saving || busyId !== null}
                                            aria-label={`Edit ${amenity.name}`}
                                            className={`inline-grid size-11 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-[#0066FF] disabled:opacity-40 ${focusRing}`}
                                        >
                                            <Pencil className="size-4" aria-hidden="true" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setDeleteError('')
                                                setDeletingAmenity(amenity)
                                            }}
                                            disabled={saving || busyId === amenity.id}
                                            aria-label={`Delete ${amenity.name}`}
                                            className={`inline-grid size-11 place-items-center rounded-lg text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 ${focusRing}`}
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

            {deletingAmenity && (
                <ConfirmDialog
                    title={`Delete “${deletingAmenity.name}”?`}
                    description="This removes the amenity from the catalog and from every offer that uses it. This action cannot be undone."
                    confirmLabel="Delete amenity"
                    loadingLabel="Deleting…"
                    loading={deleting}
                    error={deleteError}
                    summary={[
                        {
                            label: 'Amenity',
                            value: deletingAmenity.name,
                        },
                    ]}
                    onCancel={() => {
                        if (!deleting) {
                            setDeletingAmenity(null)
                            setDeleteError('')
                        }
                    }}
                    onConfirm={() => {
                        void handleDelete(deletingAmenity).then((ok) => {
                            if (ok) setDeletingAmenity(null)
                        })
                    }}
                />
            )}
        </>
    )
}

export default AmenityManager
