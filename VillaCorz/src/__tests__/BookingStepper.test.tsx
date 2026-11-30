import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import BookingStepper from '../assets/components/services/BookingStepper'

describe('BookingStepper', () => {
    it('checks Choose Rooms only after the rooms are confirmed', () => {
        const { rerender } = render(
            <BookingStepper
                currentStep={1}
                maxReachedStep={1}
                roomsConfirmed={false}
                onSelect={vi.fn()}
            />,
        )

        const roomsStep = () =>
            screen.getByRole('button', { name: /Choose Rooms/ })
        expect(roomsStep().querySelector('.lucide-check')).toBeNull()

        rerender(
            <BookingStepper
                currentStep={1}
                maxReachedStep={1}
                roomsConfirmed
                onSelect={vi.fn()}
            />,
        )

        expect(roomsStep().querySelector('.lucide-check')).not.toBeNull()
    })
})
