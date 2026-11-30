import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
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
})
