import { fireEvent, render } from '@testing-library/react'
import ScrollStrip from '../assets/components/ui/InteractiveComponents/ScrollStrip'

const setViewportMetrics = (
    viewport: HTMLDivElement,
    scrollLeft: number,
    scrollWidth = 600,
    clientWidth = 200,
) => {
    Object.defineProperty(viewport, 'scrollLeft', {
        configurable: true,
        writable: true,
        value: scrollLeft,
    })
    Object.defineProperty(viewport, 'scrollWidth', {
        configurable: true,
        value: scrollWidth,
    })
    Object.defineProperty(viewport, 'clientWidth', {
        configurable: true,
        value: clientWidth,
    })
    fireEvent.scroll(viewport)
}

test('shows the right edge cue when more content is available', () => {
    const { container } = render(
        <ScrollStrip>
            <button type="button">Item</button>
        </ScrollStrip>,
    )
    const viewport = container.querySelector(
        '.scroll-strip__viewport',
    ) as HTMLDivElement

    setViewportMetrics(viewport, 0)

    expect(
        container.querySelector('.scroll-strip__edge--right')?.className,
    ).toContain('opacity-100')
    expect(
        container.querySelector('.scroll-strip__edge--left')?.className,
    ).toContain('opacity-0')
})

test('shows the left edge cue after scrolling right', () => {
    const { container } = render(
        <ScrollStrip>
            <button type="button">Item</button>
        </ScrollStrip>,
    )
    const viewport = container.querySelector(
        '.scroll-strip__viewport',
    ) as HTMLDivElement

    setViewportMetrics(viewport, 150)

    expect(
        container.querySelector('.scroll-strip__edge--left')?.className,
    ).toContain('opacity-100')
})

test('notifies when the scroll container is ready', () => {
    const onViewportReady = vi.fn()
    const { container } = render(
        <ScrollStrip onViewportReady={onViewportReady}>
            <button type="button">Item</button>
        </ScrollStrip>,
    )

    expect(onViewportReady).toHaveBeenCalledWith(
        container.querySelector('.scroll-strip__viewport'),
    )
})
