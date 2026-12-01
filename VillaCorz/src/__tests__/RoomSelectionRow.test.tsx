import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import RoomSelectionRow from '../assets/components/services/RoomSelectionRow'
import type { Stay } from '../assets/components/services/shared'

const stay: Stay = {
    id: '1',
    title: 'Ocean Room',
    category: 'public',
    image: '/images/ocean-room-1.jpg',
    gallery: ['/images/ocean-room-1.jpg', '/images/ocean-room-2.jpg'],
    price: 5000,
    pax: null,
    description: 'A comfortable room for a relaxed beach-house stay.',
    amenities: ['Airconditioned', 'Private CR'],
    capacity: 'Good for 2-4 pax',
    discountLabel: '20% off',
}

const ratedStay: Stay = {
    ...stay,
    rating: '5.0',
    ratingAverage: 5,
}

const baseProps = {
    stay,
    guests: 2,
    checkIn: '',
    paidDays: 1,
    selected: false,
    datesValid: false,
    unavailable: false,
    reservationBlocked: false,
    onSelectStay: vi.fn(),
    onToggleReservation: vi.fn(),
}

describe('RoomSelectionRow', () => {
    it('shows the offer banner, centered pax, unrated stars, and best-value badge', () => {
        const { container } = render(
            <RoomSelectionRow {...baseProps} roomNumber={undefined} />,
        )

        expect(screen.getByText('20% off')).toBeInTheDocument()
        expect(screen.getByText('Best Value')).toBeInTheDocument()
        expect(screen.getAllByText('Airconditioned')).toHaveLength(1)
        expect(
            screen.getByRole('button', { name: 'More Info' }),
        ).toBeInTheDocument()

        const pax = screen.getByLabelText('2-4 pax capacity, 2 guests selected')
        expect(pax.textContent).toContain('2-4')
        expect(pax).toHaveTextContent('2-4 pax')

        const rating = screen.getByLabelText('No ratings yet')
        expect(pax.nextElementSibling).toBe(rating)
        expect(rating.textContent).not.toContain('0.0')
        expect(
            container.querySelectorAll('.fill-none.text-slate-300').length,
        ).toBe(5)
        expect(
            container.querySelectorAll('.fill-amber-400.text-amber-400').length,
        ).toBe(0)
        expect(rating.nextElementSibling?.textContent).toContain('5,000')
        expect(screen.queryByText('Room', { exact: true })).toBeNull()
        expect(screen.queryByText('▸')).toBeNull()
    })

    it('shows filled stars and the score for a rated room', () => {
        const { container } = render(
            <RoomSelectionRow {...baseProps} stay={ratedStay} />,
        )

        expect(
            screen.getByLabelText('Rated 5.0 out of 5').textContent,
        ).toContain('5.0')
        expect(screen.getByText('5.0')).toBeInTheDocument()
        expect(screen.queryByText('5.0 rating')).toBeNull()
        expect(
            container.querySelectorAll('.fill-amber-400.text-amber-400').length,
        ).toBe(5)
    })

    it('adds an unselected room with Book', () => {
        const onToggleReservation = vi.fn()

        render(
            <RoomSelectionRow
                {...baseProps}
                datesValid
                onToggleReservation={onToggleReservation}
            />,
        )

        fireEvent.click(screen.getByRole('button', { name: 'Book Ocean Room' }))
        expect(onToggleReservation).toHaveBeenCalledWith(stay)
    })

    it('requires valid dates before booking an unselected room', () => {
        render(<RoomSelectionRow {...baseProps} />)

        expect(
            screen.getByRole('button', {
                name: 'Choose dates to book Ocean Room',
            }),
        ).toBeDisabled()
        expect(screen.getByText('Choose dates')).toBeInTheDocument()
    })

    it('keeps the selected room number and removes it when Booked is clicked', () => {
        const onToggleReservation = vi.fn()

        render(
            <RoomSelectionRow
                {...baseProps}
                selected
                roomNumber={2}
                onToggleReservation={onToggleReservation}
            />,
        )

        expect(screen.getByText('Room 2')).toBeInTheDocument()
        const bookedButton = screen.getByRole('button', {
            name: 'Remove Ocean Room from your booking',
        })
        expect(bookedButton).toHaveClass('bg-emerald-600')
        fireEvent.click(bookedButton)
        expect(onToggleReservation).toHaveBeenCalledWith(stay)
    })
})
