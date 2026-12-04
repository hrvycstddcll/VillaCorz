import { Search, X } from 'lucide-react'
import { focusRing } from './AdminStatStrip'

type AdminSearchInputProps = {
    id: string
    label: string
    value: string
    onChange: (value: string) => void
    placeholder: string
    className?: string
}

const AdminSearchInput = ({
    id,
    label,
    value,
    onChange,
    placeholder,
    className = '',
}: AdminSearchInputProps) => (
    <label htmlFor={id} className={`block min-w-0 ${className}`}>
        <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
            {label}
        </span>
        <span className="relative block">
            <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
            />
            <input
                id={id}
                type="search"
                value={value}
                onChange={(event) => onChange(event.target.value)}
                placeholder={placeholder}
                className={`admin-search-input min-h-11 w-full rounded-xl border border-[rgba(0,0,0,0.1)] bg-white pl-10 pr-11 text-base text-slate-800 outline-none transition hover:border-slate-300 focus:border-[#006dfc] focus:bg-[var(--vc-surface-inset)] focus:ring-2 focus:ring-[#006dfc]/20 placeholder:text-slate-400 lg:text-sm ${focusRing}`}
            />
            {value.length > 0 && (
                <button
                    type="button"
                    aria-label={`Clear ${label}`}
                    onClick={() => onChange('')}
                    className={`absolute inset-y-0 right-1.5 my-auto inline-grid size-9 place-items-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 ${focusRing}`}
                >
                    <X aria-hidden="true" className="size-4" />
                </button>
            )}
        </span>
    </label>
)

export default AdminSearchInput
