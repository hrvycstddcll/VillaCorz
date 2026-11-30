import { describe, expect, it } from 'vitest'
import { firstBlockingInterval, intervalBlocksStay } from '../services/availabilityService'

const interval = {
    service_id: 1,
    check_in: '2027-01-10T02:00:00.000Z',
    check_out: '2027-01-11T00:00:00.000Z',
    blocking_end: '2027-01-11T02:00:00.000Z',
}

describe('intervalBlocksStay', () => {
    it('blocks an identical check-in', () => {
        expect(intervalBlocksStay('2027-01-10T02:00:00.000Z', 1, interval)).toBe(true)
    })

    it('blocks an overlapping check-in', () => {
        expect(intervalBlocksStay('2027-01-10T04:00:00.000Z', 1, interval)).toBe(true)
    })

    it('blocks a check-in that starts before the previous turnover ends', () => {
        expect(intervalBlocksStay('2027-01-11T01:00:00.000Z', 1, interval)).toBe(true)
    })

    it('allows a check-in once turnover has finished', () => {
        expect(intervalBlocksStay('2027-01-11T02:00:00.000Z', 1, interval)).toBe(false)
    })

    it('falls back to checkout when blocking_end is missing', () => {
        expect(
            intervalBlocksStay('2027-01-11T00:30:00.000Z', 1, {
                service_id: 1,
                check_in: interval.check_in,
                check_out: interval.check_out,
            }),
        ).toBe(true)
    })

    it('returns the first matching blocking interval', () => {
        const match = firstBlockingInterval(
            [
                {
                    ...interval,
                    check_in: '2027-01-01T02:00:00.000Z',
                    check_out: '2027-01-02T00:00:00.000Z',
                    blocking_end: '2027-01-02T02:00:00.000Z',
                },
                interval,
            ],
            '2027-01-10T02:00:00.000Z',
            1,
        )

        expect(match).toBe(interval)
    })
})
