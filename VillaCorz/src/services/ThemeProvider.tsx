import {
    useCallback,
    useEffect,
    useRef,
    useState,
    type ReactNode,
} from 'react'
import {
    applyTheme,
    getStoredThemePreference,
    getSystemTheme,
    THEME_STORAGE_KEY,
    ThemeContext,
    type Theme,
    type ThemePreference,
} from './theme'

export function ThemeProvider({ children }: { children: ReactNode }) {
    const [preference, setPreferenceState] = useState<ThemePreference>(
        () => getStoredThemePreference() ?? 'system',
    )
    const [systemTheme, setSystemTheme] = useState(getSystemTheme)
    const previousTheme = useRef<Theme | null>(null)
    const theme = preference === 'system' ? systemTheme : preference

    useEffect(() => {
        applyTheme(theme, {
            animate:
                previousTheme.current !== null &&
                previousTheme.current !== theme,
        })
        previousTheme.current = theme
    }, [theme])

    useEffect(() => {
        const systemPreference = window.matchMedia(
            '(prefers-color-scheme: dark)',
        )
        const syncSystemTheme = () => {
            setSystemTheme(systemPreference.matches ? 'dark' : 'light')
        }

        systemPreference.addEventListener('change', syncSystemTheme)
        return () =>
            systemPreference.removeEventListener('change', syncSystemTheme)
    }, [])

    const setPreference = useCallback((nextPreference: ThemePreference) => {
        setPreferenceState(nextPreference)

        try {
            window.localStorage.setItem(THEME_STORAGE_KEY, nextPreference)
        } catch (error) {
            console.error('Unable to save the theme preference.', error)
        }
    }, [])

    return (
        <ThemeContext.Provider value={{ theme, preference, setPreference }}>
            {children}
        </ThemeContext.Provider>
    )
}
