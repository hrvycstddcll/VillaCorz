import {
    useCallback,
    useLayoutEffect,
    useRef,
    useState,
    type AriaRole,
    type ReactNode,
} from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

type ScrollStripProps = {
    children: ReactNode
    ariaLabel?: string
    className?: string
    viewportClassName?: string
    surfaceClassName?: string
    role?: AriaRole
    onViewportReady?: (node: HTMLDivElement | null) => void
}

const ScrollStrip = ({
    children,
    ariaLabel,
    className = '',
    viewportClassName = '',
    surfaceClassName = 'from-white',
    role,
    onViewportReady,
}: ScrollStripProps) => {
    const localViewportRef = useRef<HTMLDivElement | null>(null)
    const [overflow, setOverflow] = useState({ left: false, right: false })

    const syncOverflow = useCallback(() => {
        const viewport = localViewportRef.current
        if (!viewport) return

        const maxScrollLeft = Math.max(
            0,
            viewport.scrollWidth - viewport.clientWidth,
        )
        const left = viewport.scrollLeft > 1
        const right = viewport.scrollLeft < maxScrollLeft - 1

        setOverflow((current) =>
            current.left === left && current.right === right
                ? current
                : { left, right },
        )
    }, [])

    const assignViewport = useCallback(
        (node: HTMLDivElement | null) => {
            localViewportRef.current = node
            onViewportReady?.(node)
            syncOverflow()
        },
        [onViewportReady, syncOverflow],
    )

    useLayoutEffect(() => {
        const viewport = localViewportRef.current
        if (!viewport) return

        syncOverflow()
        let cancelled = false

        document.fonts?.ready.then(() => {
            if (!cancelled) syncOverflow()
        })

        if (typeof ResizeObserver === 'undefined') {
            return () => {
                cancelled = true
            }
        }

        const observer = new ResizeObserver(syncOverflow)
        observer.observe(viewport)
        Array.from(viewport.children).forEach((child) => observer.observe(child))

        return () => {
            cancelled = true
            observer.disconnect()
        }
    }, [children, syncOverflow])

    const edgeClassName =
        'absolute inset-y-0 z-10 flex w-8 items-center transition-opacity duration-150 motion-reduce:transition-none'

    return (
        <div className={`scroll-strip ${className}`}>
            <div
                ref={assignViewport}
                role={role}
                aria-label={ariaLabel}
                className={`scroll-strip__viewport ${viewportClassName}`}
                onScroll={syncOverflow}
            >
                {children}
            </div>
            <span
                aria-hidden="true"
                className={`scroll-strip__edge scroll-strip__edge--left ${edgeClassName} left-0 justify-start bg-gradient-to-r ${surfaceClassName} to-transparent pl-1 ${
                    overflow.left ? 'opacity-100' : 'opacity-0'
                }`}
            >
                <ChevronLeft className="size-3.5 text-slate-500/80" strokeWidth={2.25} />
            </span>
            <span
                aria-hidden="true"
                className={`scroll-strip__edge scroll-strip__edge--right ${edgeClassName} right-0 justify-end bg-gradient-to-l ${surfaceClassName} to-transparent pr-1 ${
                    overflow.right ? 'opacity-100' : 'opacity-0'
                }`}
            >
                <ChevronRight className="size-3.5 text-slate-500/80" strokeWidth={2.25} />
            </span>
        </div>
    )
}

export default ScrollStrip
