import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import DashboardLineChart, {
    type DashboardChartSeries,
} from '../assets/components/admin/DashboardLineChart'

const points = [
    { label: '11-16', values: { revenue: 5000 } },
    { label: '11-17', values: { revenue: 7500 } },
    { label: '11-18', values: { revenue: 4000 } },
]
const series: DashboardChartSeries[] = [
    { key: 'revenue', label: 'Revenue', color: '#006dfc' },
]
const chartProps = {
    points,
    series,
    ariaLabel: 'Daily revenue',
}

describe('DashboardLineChart solid line', () => {
    it('draws a solid straight line with no gradient, filled area, or columns', () => {
        const { container } = render(<DashboardLineChart {...chartProps} />)

        expect(container.querySelector('linearGradient')).toBeNull()
        expect(container.querySelectorAll('svg path')).toHaveLength(1)
        expect(container.querySelector('svg path')).toHaveAttribute('fill', 'none')
        expect(container.querySelector('svg path')?.getAttribute('d')).toContain(
            ' L',
        )
        expect(
            container.querySelector('svg rect[fill="#006dfc"]'),
        ).toBeNull()
    })

        it('renders larger axis labels and the configured chart size and stroke', () => {
            const { container } = render(
                <DashboardLineChart
                    {...chartProps}
                    axisLabel="Paid stay-days"
                    height={320}
                    strokeWidth={2.5}
                />,
            )
            const chart = container.querySelector('svg')

            expect(chart).toHaveAttribute('height', '320')
            expect(container.querySelector('svg path')).toHaveAttribute(
                'stroke-width',
                '2.5',
            )
            expect(
                container.querySelector('svg text.font-jakarta-serif'),
            ).toHaveClass('text-[11px]')
            expect(container.querySelector('svg text.font-mono')).toHaveClass(
                'text-[11px]',
            )
        })

    it('does not select a point on focus; selection stays explicit', () => {
        const onSelectPoint = vi.fn()

        render(
            <DashboardLineChart
                {...chartProps}
                onSelectPoint={onSelectPoint}
            />,
        )

        const firstPoint = screen.getByRole('button', {
            name: /11-16, Revenue:/,
        })

        fireEvent.focus(firstPoint)
        expect(onSelectPoint).not.toHaveBeenCalled()

        fireEvent.click(firstPoint)
        expect(onSelectPoint).toHaveBeenLastCalledWith(0)
    })

    it('keeps the tooltip pinned to the selected point while another point is hovered', () => {
        render(
            <DashboardLineChart
                {...chartProps}
                selectedIndex={0}
                onSelectPoint={vi.fn()}
            />,
        )

        fireEvent.mouseEnter(
            screen.getByRole('button', { name: /11-17, Revenue:/ }),
        )

        expect(screen.getByRole('tooltip')).toHaveTextContent('11-16')
    })
})
