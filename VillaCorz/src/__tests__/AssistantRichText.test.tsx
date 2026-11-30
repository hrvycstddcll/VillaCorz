import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import AssistantRichText from '../assets/components/ui/AssistantRichText'

const renderText = (
    content: string,
    linkSet: 'admin' | 'customer' = 'customer',
    role: 'user' | 'assistant' = 'assistant',
) =>
    render(
        <MemoryRouter>
            <AssistantRichText
                content={content}
                role={role}
                linkSet={linkSet}
            />
        </MemoryRouter>,
    )

describe('AssistantRichText', () => {
    it('renders bold, italics, and styled lists', () => {
        renderText(
            '**Revenue rose** in the *selected* window.\n\n- Check Reports\n- Review payments',
            'admin',
        )

        expect(screen.getByText('Revenue rose').tagName).toBe('STRONG')
        expect(screen.getByText('selected').tagName).toBe('EM')
        expect(screen.getByRole('list')).toHaveClass('list-disc')
        expect(screen.getAllByRole('listitem')).toHaveLength(2)
    })

    it('links known VillaCorz pages in the same tab', () => {
        renderText('Open My bookings, then visit Services.')

        const bookings = screen.getByRole('link', { name: 'My bookings' })
        const services = screen.getByRole('link', { name: 'Services' })

        expect(bookings).toHaveAttribute('href', '/bookings')
        expect(bookings).not.toHaveAttribute('target')
        expect(services).toHaveAttribute('href', '/services')
        expect(services).not.toHaveAttribute('target')
    })

    it('keeps explicit Markdown links internal when they point to the app', () => {
        renderText('See [the dashboard](/dashboard?range=month).')

        expect(screen.getByRole('link', { name: 'the dashboard' })).toHaveAttribute(
            'href',
            '/dashboard?range=month',
        )
    })

    it('opens external links in the same tab and drops unsafe protocols', () => {
        renderText(
            '[Example](https://example.com) [Unsafe](javascript:alert(1))',
        )

        const external = screen.getByRole('link', { name: 'Example' })
        expect(external).toHaveAttribute('href', 'https://example.com/')
        expect(external).not.toHaveAttribute('target')
        expect(screen.queryByRole('link', { name: 'Unsafe' })).toBeNull()
    })

    it('does not render raw HTML or parse user messages', () => {
        const { container, rerender } = renderText('<script>alert(1)</script>')
        expect(container.querySelector('script')).toBeNull()

        rerender(
            <MemoryRouter>
                <AssistantRichText
                    content="**not bold**"
                    role="user"
                    linkSet="customer"
                />
            </MemoryRouter>,
        )

        expect(screen.getByText('**not bold**')).toBeInTheDocument()
        expect(screen.queryByText('not bold')).toBeNull()
    })

    it('bolds canonical room names', () => {
        renderText('Room 1 and The Whole Villa are available.')

        expect(screen.getByText('Room 1').tagName).toBe('STRONG')
        expect(screen.getByText('The Whole Villa').tagName).toBe('STRONG')
    })

    it('bolds currency-marked and bare money amounts', () => {
        renderText('Rates are ₱3,000, PHP 3,000.00, and 2500.')

        expect(screen.getByText('₱3,000').tagName).toBe('STRONG')
        expect(screen.getByText('PHP 3,000.00').tagName).toBe('STRONG')
        expect(screen.getByText('2500').tagName).toBe('STRONG')
    })

    it('does not bold dates, times, counts, or list markers', () => {
        const { container } = renderText(
            'On 2026-11-18 at 10:00, 2 guests booked Room 1 for 3 nights.\n\n1. First item costs ₱500.',
        )

        expect(container.textContent).toContain('2026-11-18')
        expect(container.textContent).toContain('10:00')
        expect(
            Array.from(container.querySelectorAll('strong')).map(
                (node) => node.textContent,
            ),
        ).toEqual(['Room 1', '₱500'])
    })

    it('does not double-wrap code, links, or existing bold text', () => {
        const { container } = renderText(
            '`Room 1` [Room 1](/services) **Room 1**',
        )

        expect(container.querySelector('code')).toHaveTextContent('Room 1')
        expect(screen.getByRole('link', { name: 'Room 1' })).toBeInTheDocument()
        expect(container.querySelectorAll('strong')).toHaveLength(1)
    })
})
