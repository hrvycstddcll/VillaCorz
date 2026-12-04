import { createContext } from 'react'

export type Theme = 'light' | 'dark'
export type ThemePreference = Theme | 'system'

export type ThemeContextValue = {
    theme: Theme
    preference: ThemePreference
    setPreference: (preference: ThemePreference) => void
}

export const THEME_STORAGE_KEY = 'villacorz.theme'
export const ThemeContext = createContext<ThemeContextValue | null>(null)

export const getStoredThemePreference = (): ThemePreference | null => {
    try {
        const storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY)
        return storedTheme === 'light' ||
            storedTheme === 'dark' ||
            storedTheme === 'system'
            ? storedTheme
            : null
    } catch (error) {
        console.error('Unable to read the saved theme preference.', error)
        return null
    }
}

export const getSystemTheme = (): Theme =>
    window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'

let themeTransitionTimer: number | undefined

export const applyTheme = (
    theme: Theme,
    { animate = false }: { animate?: boolean } = {},
) => {
    const root = document.documentElement

    if (animate) {
        if (themeTransitionTimer) window.clearTimeout(themeTransitionTimer)
        root.classList.add('theme-transition')
        themeTransitionTimer = window.setTimeout(() => {
            root.classList.remove('theme-transition')
            themeTransitionTimer = undefined
        }, 220)
    }

    root.classList.toggle('dark', theme === 'dark')
    root.style.colorScheme = theme
}
