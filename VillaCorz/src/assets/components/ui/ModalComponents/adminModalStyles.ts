export const adminModalOverlayClassName =
    'fixed inset-0 flex items-start justify-center overflow-y-auto overscroll-contain bg-slate-950/50 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-[calc(var(--navbar-height,4rem)+0.75rem)] backdrop-blur-[4px] sm:items-center sm:p-4 sm:pt-[calc(var(--navbar-height,4rem)+1rem)] dark:bg-black/60'

export const adminModalPanelClassName =
    'flex max-h-[min(92dvh,48rem)] w-full min-w-0 flex-col overflow-hidden rounded-2xl border border-[rgba(0,0,0,0.08)] bg-white font-jakarta shadow-[0_24px_60px_rgba(15,23,42,0.16)] dark:border-[var(--vc-border)] dark:bg-[var(--vc-surface)] dark:shadow-[0_24px_60px_rgba(0,0,0,0.45)]'

export const adminModalHeaderClassName =
    'flex shrink-0 items-start justify-between gap-4 border-b border-[rgba(0,0,0,0.06)] bg-white px-5 py-4 sm:px-6 sm:py-5 dark:border-[var(--vc-border)] dark:bg-[var(--vc-surface)]'

export const adminModalBodyClassName =
    'min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5 dark:bg-[var(--vc-surface)]'
