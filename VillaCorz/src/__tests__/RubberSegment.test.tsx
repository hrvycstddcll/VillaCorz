import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import RubberSegment from '../assets/components/ui/ReactBits/RubberSegment'

const items = [
    { value: 'week', label: 'This week' },
    { value: 'month', label: 'This month' },
    { value: 'year', label: 'This year' },
]

const press = (element: HTMLElement) => {
    fireEvent.pointerDown(element, {
        button: 0,
        pointerId: 1,
        clientX: 10,
        timeStamp: 10,
    })
    fireEvent.pointerUp(element, {
        button: 0,
        pointerId: 1,
        clientX: 10,
        timeStamp: 20,
    })
}

test('reports the selected segment after a pointer press', () => {
    const onChange = vi.fn()
    render(
        <RubberSegment
            aria-label="Dashboard date range"
            items={items}
            value="month"
            onChange={onChange}
        />,
    )

    press(screen.getByRole('radio', { name: 'This week' }))

    expect(onChange).toHaveBeenCalledWith('week', 0)
})

test('moves the selection with arrow keys', () => {
    const onChange = vi.fn()
    render(
        <RubberSegment
            aria-label="Dashboard date range"
            items={items}
            value="month"
            onChange={onChange}
        />,
    )

    fireEvent.keyDown(screen.getByRole('radio', { name: 'This month' }), {
        key: 'ArrowRight',
    })

    expect(onChange).toHaveBeenCalledWith('year', 2)
})

test('reflects a controlled value change', () => {
    const Controlled = () => {
        const [value, setValue] = useState('month')
        return (
            <RubberSegment
                aria-label="Dashboard date range"
                items={items}
                value={value}
                onChange={(next) => setValue(next)}
            />
        )
    }

    render(<Controlled />)
    press(screen.getByRole('radio', { name: 'This year' }))

    expect(screen.getByRole('radio', { name: 'This year' })).toHaveAttribute(
        'aria-checked',
        'true',
    )
})

test('uses a truncatable label so long segments do not force overflow', () => {
    render(
        <RubberSegment
            aria-label="Report type"
            items={[{ value: 'bookings', label: 'Booking and cancellation history' }]}
        />,
    )

    const label = screen
        .getByRole('radio', { name: 'Booking and cancellation history' })
        .querySelector('.rubber-segment__label')

    expect(label).not.toBeNull()
    expect(label).toHaveAttribute('title', 'Booking and cancellation history')
})

test('renders count badges in both the button and thumb copy', () => {
    render(
        <RubberSegment
            aria-label="Offer status"
            items={[{ value: 'all', label: 'All offers', count: 12 }]}
        />,
    )

    const radio = screen.getByRole('radio', { name: 'All offers 12' })
    expect(radio.querySelector('.rubber-segment__count')).toHaveTextContent('12')
    expect(radio.querySelector('.rubber-segment__label')).toHaveAttribute(
        'title',
        'All offers (12)',
    )
    expect(document.querySelector('.rubber-segment__copy .rubber-segment__count')).toHaveTextContent(
        '12',
    )
})

test('scrolls the selected segment into view when selection changes', () => {
    render(<RubberSegment aria-label="Report type" items={items} value="week" />)

    const group = screen.getByRole('radiogroup') as HTMLElement
    Object.defineProperty(group, 'clientWidth', { value: 200, configurable: true })
    Object.defineProperty(group, 'scrollWidth', { value: 500, configurable: true })

    const radios = screen.getAllByRole('radio')
    Object.defineProperty(radios[2], 'offsetLeft', { value: 400, configurable: true })
    Object.defineProperty(radios[2], 'offsetWidth', { value: 80, configurable: true })

    fireEvent.keyDown(radios[0], { key: 'End' })

    expect(group.scrollLeft).toBe(280)
})

const setScrollMetrics = (
    track: HTMLElement,
    clientWidth: number,
    scrollWidth: number,
    scrollLeft: number,
) => {
    Object.defineProperty(track, 'clientWidth', { value: clientWidth, configurable: true });
    Object.defineProperty(track, 'scrollWidth', { value: scrollWidth, configurable: true });
    Object.defineProperty(track, 'scrollLeft', { value: scrollLeft, writable: true, configurable: true });
    fireEvent.scroll(track);
}

const getShell = (track: HTMLElement) => track.parentElement as HTMLElement

test('shows no scroll cue when the segment fits', () => {
    render(<RubberSegment aria-label="Report type" items={items} />)

    const track = screen.getByRole('radiogroup') as HTMLElement
    setScrollMetrics(track, 300, 300, 0)
    const shell = getShell(track)

    expect(shell).not.toHaveAttribute('data-overflow-left')
    expect(shell).not.toHaveAttribute('data-overflow-right')
})

test('shows the right cue when more segments are off-screen', () => {
    render(<RubberSegment aria-label="Report type" items={items} />)

    const track = screen.getByRole('radiogroup') as HTMLElement
    setScrollMetrics(track, 120, 300, 0)
    const shell = getShell(track)

    expect(shell).not.toHaveAttribute('data-overflow-left')
    expect(shell).toHaveAttribute('data-overflow-right')
})

test('shows both cues when scrolled between overflowing segments', () => {
    render(<RubberSegment aria-label="Report type" items={items} />)

    const track = screen.getByRole('radiogroup') as HTMLElement
    setScrollMetrics(track, 120, 300, 90)
    const shell = getShell(track)

    expect(shell).toHaveAttribute('data-overflow-left')
    expect(shell).toHaveAttribute('data-overflow-right')
})

test('hides the right cue at the end of the scrollable track', () => {
    render(<RubberSegment aria-label="Report type" items={items} />)

    const track = screen.getByRole('radiogroup') as HTMLElement
    setScrollMetrics(track, 120, 300, 180)
    const shell = getShell(track)

    expect(shell).toHaveAttribute('data-overflow-left')
    expect(shell).not.toHaveAttribute('data-overflow-right')
})

test('ignores pointer presses while disabled', () => {
    const onChange = vi.fn()
    render(
        <RubberSegment
            aria-label="Dashboard date range"
            items={items}
            value="month"
            onChange={onChange}
            disabled
        />,
    )

    press(screen.getByRole('radio', { name: 'This week' }))

    expect(onChange).not.toHaveBeenCalled()
})
