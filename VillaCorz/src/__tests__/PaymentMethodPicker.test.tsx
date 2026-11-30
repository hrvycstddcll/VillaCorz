import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import PaymentMethodPicker from '../assets/components/services/PaymentMethodPicker'

describe('PaymentMethodPicker', () => {
    it('offers only GCash and Maya', () => {
        render(
            <PaymentMethodPicker
                value="GCash"
                onChange={vi.fn()}
                paymentDetail="0919 *** 127"
            />,
        )

        expect(screen.getAllByRole('radio')).toHaveLength(2)
        expect(screen.getByRole('radio', { name: 'GCash' })).toBeChecked()
        expect(screen.getByRole('radio', { name: 'Maya' })).toBeInTheDocument()
        expect(screen.queryByRole('radio', { name: 'PayPal' })).toBeNull()
        expect(screen.queryByRole('radio', { name: 'BDO' })).toBeNull()
        expect(screen.queryByRole('radio', { name: 'BPI' })).toBeNull()
        expect(
            screen.queryByRole('radio', { name: 'Unionbank Internet Banking' }),
        ).toBeNull()
    })
})
