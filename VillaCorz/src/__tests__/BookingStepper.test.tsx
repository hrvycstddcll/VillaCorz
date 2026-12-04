import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import BookingStepper from '../assets/components/services/BookingStepper'

describe('BookingStepper', () => {
    it('marks completed steps and keeps locked steps disabled', () => {
        const { rerender } = render(
            <BookingStepper
                currentStep={1}
                furthestAccessibleStep={1}
                completedSteps={[]}
                onSelect={vi.fn()}
            />,
        )

        const firstStep = () =>
            screen.getByRole('button', {
                name: /Step 1 Dates & Rooms, current/,
            })
        expect(firstStep().querySelector('.lucide-check')).toBeNull()
        expect(
            screen.getByRole('button', { name: /Step 2 Add-ons & Activities, locked/ }),
        ).toBeDisabled()

        rerender(
            <BookingStepper
                currentStep={2}
                furthestAccessibleStep={2}
                completedSteps={[1]}
                onSelect={vi.fn()}
            />,
        )

        expect(
            screen.getByRole('button', {
                name: /Step 1 Dates & Rooms, complete/,
            }).querySelector('.lucide-check'),
        ).not.toBeNull()
    })
})
