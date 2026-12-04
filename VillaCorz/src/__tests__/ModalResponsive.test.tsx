import { render, screen } from '@testing-library/react'
import ConfirmDialog from '../assets/components/offers/ConfirmDialog'
import { ActivityModal } from '../assets/components/pages/ManageActivities'

it('keeps the activity dialog responsive', () => {
    render(
        <ActivityModal
            activity={null}
            onClose={vi.fn()}
            onSaved={vi.fn()}
        />,
    )

    const dialog = screen.getByRole('dialog', { name: /add activity/i })
    expect(dialog).toHaveClass(
        'max-h-[min(92dvh,48rem)]',
        'min-w-0',
        'flex-col',
        'overflow-hidden',
    )
    expect(dialog.querySelector('.overflow-y-auto.overscroll-contain')).not.toBeNull()
    expect(screen.getByLabelText(/^name/i)).toHaveClass('text-base', 'lg:text-sm')
    expect(screen.getByRole('button', { name: /close activity form/i })).toHaveClass(
        'size-11',
    )
    expect(screen.getByRole('button', { name: /add activity/i })).toHaveClass(
        'min-h-11',
        'text-sm',
    )
})

it('keeps the confirm dialog responsive', () => {
    render(
        <ConfirmDialog
            title="Delete offer"
            description="This cannot be undone."
            confirmLabel="Delete"
            onCancel={vi.fn()}
            onConfirm={vi.fn()}
        />,
    )

    const dialog = screen.getByRole('dialog', { name: /delete offer/i })
    expect(dialog).toHaveClass(
        'max-h-[min(90dvh,40rem)]',
        'min-w-0',
        'overflow-y-auto',
        'overscroll-contain',
    )
    expect(screen.getByRole('button', { name: /close dialog/i })).toHaveClass(
        'size-11',
    )
    expect(screen.getByRole('button', { name: /^delete$/i })).toHaveClass(
        'min-h-11',
    )
})
