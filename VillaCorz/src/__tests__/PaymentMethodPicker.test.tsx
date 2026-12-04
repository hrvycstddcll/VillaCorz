import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import PaymentMethodPicker from '../assets/components/services/PaymentMethodPicker'

describe('PaymentMethodPicker', () => {
    it('offers the supported GCash, Maya, and PayPal methods', () => {
        render(
            <PaymentMethodPicker
                value="GCash"
                onChange={vi.fn()}
                paymentDetail="0919 *** 127"
            />,
        )

        expect(screen.getAllByRole('radio')).toHaveLength(3)
        expect(screen.getByRole('radio', { name: 'GCash' })).toBeChecked()
        expect(screen.getByRole('radio', { name: 'Maya' })).toBeInTheDocument()
        expect(screen.getByRole('radio', { name: 'PayPal' })).toBeInTheDocument()
        expect(screen.queryByRole('radio', { name: 'BDO' })).toBeNull()
        expect(screen.queryByRole('radio', { name: 'BPI' })).toBeNull()
        expect(
            screen.queryByRole('radio', { name: 'Unionbank Internet Banking' }),
        ).toBeNull()
    })
})
