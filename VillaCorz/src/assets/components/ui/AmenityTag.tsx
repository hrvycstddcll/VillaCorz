import type { ReactNode } from 'react'

export function AmenityTag({ children }: { children: ReactNode }) {
    return (
        <span className="inline-flex items-center rounded-lg border border-[rgba(0,0,0,0.06)] bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700">
            {children}
        </span>
    )
}
