import { describe, expect, it } from 'vitest'
import { allocateBookingGuests } from '../assets/components/services/shared'

describe('allocateBookingGuests', () => {
    it('applies booking-wide guests to combined capacity and prices overflow at the highest room rate', () => {
        const allocation = allocateBookingGuests(
            [
                { stayId: 'room-1', adults: 1, kids: 0 },
                { stayId: 'room-2', adults: 1, kids: 0 },
            ],
            { adults: 6, kids: 4 },
            [
                {
                    id: 'room-1',
                    pax: 4,
                    price: 5000,
                    additionalHeadWeekdayPrice: 300,
                    additionalHeadWeekendPrice: 400,
                },
                {
                    id: 'room-2',
                    pax: 4,
                    price: 5000,
                    additionalHeadWeekdayPrice: 100,
                    additionalHeadWeekendPrice: 150,
                },
            ],
            '2027-01-11T14:00:00+08:00',
            1,
        )

        expect(allocation.map(({ adults, kids }) => [adults, kids])).toEqual([
            [4, 2],
            [2, 2],
        ])
        expect(
            allocation.reduce(
                (total, room) => total + room.adults + room.kids,
                0,
            ),
        ).toBe(10)
    })

    it('requires at least one adult for every selected room', () => {
        expect(() =>
            allocateBookingGuests(
                [
                    { stayId: 'room-1', adults: 1, kids: 0 },
                    { stayId: 'room-2', adults: 1, kids: 0 },
                ],
                { adults: 1, kids: 0 },
                [],
                '',
                1,
            ),
        ).toThrow('Each selected room requires at least one adult.')
    })
})
