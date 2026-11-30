import { fireEvent, render, screen } from '@testing-library/react'
import AdminSearchInput from '../assets/components/admin/AdminSearchInput'

const renderSearch = (value: string, onChange = vi.fn()) => {
    const view = render(
        <AdminSearchInput
            id="offer-search"
            className="min-w-52"
            label="Search offers"
            placeholder="Name or type"
            value={value}
            onChange={onChange}
        />,
    )

    return { onChange, ...view }
}

it('renders an accessible responsive search field', () => {
    const { onChange, container } = renderSearch('')

    const input = screen.getByRole('searchbox', { name: /search offers/i })
    expect(screen.getByLabelText(/search offers/i)).toBe(input)
    expect(input).toHaveAttribute('placeholder', 'Name or type')
    expect(input).toHaveClass(
        'admin-search-input',
        'min-h-11',
        'text-base',
        'lg:text-sm',
    )
    expect(container.querySelector('svg[aria-hidden="true"]')).toBeInTheDocument()
    expect(
        screen.queryByRole('button', { name: /clear search offers/i }),
    ).not.toBeInTheDocument()

    fireEvent.change(input, { target: { value: 'karaoke' } })
    expect(onChange).toHaveBeenCalledWith('karaoke')
})

it('clears the search value through the visible clear action', () => {
    const { onChange } = renderSearch('karaoke')

    fireEvent.click(screen.getByRole('button', { name: /clear search offers/i }))
    expect(onChange).toHaveBeenCalledWith('')
})
