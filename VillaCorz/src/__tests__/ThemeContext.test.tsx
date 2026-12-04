import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach } from 'vitest'
import ThemeToggle from '../assets/components/ui/ThemeToggle'
import { ThemeProvider } from '../services/ThemeProvider'

describe('theme preference', () => {
    beforeEach(() => {
        window.localStorage.clear()
        document.documentElement.classList.remove('dark')
        document.documentElement.style.colorScheme = ''
    })

    afterEach(() => {
        vi.restoreAllMocks()
    })

    it('uses the system preference when the user has not selected a theme', () => {
        vi.spyOn(window, 'matchMedia').mockReturnValue({
            matches: true,
            media: '(prefers-color-scheme: dark)',
            onchange: null,
            addListener: vi.fn(),
            removeListener: vi.fn(),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            dispatchEvent: vi.fn(),
        })

        render(
            <ThemeProvider>
                <ThemeToggle />
            </ThemeProvider>,
        )

        expect(screen.getByRole('radio', { name: /system/i })).toHaveAttribute(
            'aria-checked',
            'true',
        )
        expect(document.documentElement).toHaveClass('dark')
        expect(document.documentElement.style.colorScheme).toBe('dark')
    })

    it('restores a saved theme and persists the selected preference', () => {
        window.localStorage.setItem('villacorz.theme', 'light')

        render(
            <ThemeProvider>
                <ThemeToggle />
            </ThemeProvider>,
        )

        const darkOption = screen.getByRole('radio', { name: /dark/i })
        expect(document.documentElement).not.toHaveClass('dark')

        fireEvent.click(darkOption)

        expect(window.localStorage.getItem('villacorz.theme')).toBe('dark')
        expect(document.documentElement).toHaveClass('dark')
        expect(darkOption).toHaveAttribute('aria-checked', 'true')
    })

    it('persists system preference and tracks later OS changes', async () => {
        let systemThemeListener: (() => void) | undefined
        const systemPreference = {
            matches: false,
            media: '(prefers-color-scheme: dark)',
            onchange: null,
            addListener: vi.fn(),
            removeListener: vi.fn(),
            addEventListener: vi.fn(
                (_: string, listener: () => void) =>
                    (systemThemeListener = listener),
            ),
            removeEventListener: vi.fn(),
            dispatchEvent: vi.fn(),
        }
        vi.spyOn(window, 'matchMedia').mockReturnValue(systemPreference)
        window.localStorage.setItem('villacorz.theme', 'light')

        render(
            <ThemeProvider>
                <ThemeToggle />
            </ThemeProvider>,
        )

        fireEvent.click(screen.getByRole('radio', { name: /system/i }))
        expect(window.localStorage.getItem('villacorz.theme')).toBe('system')
        expect(document.documentElement).not.toHaveClass('dark')

        systemPreference.matches = true
        await import('@testing-library/react').then(({ act }) => act(() => { systemThemeListener?.() }))

        expect(document.documentElement).toHaveClass('dark')
    })
})
