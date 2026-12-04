import { Monitor, Moon, Sun } from 'lucide-react'
import { useTheme } from '../../../services/useTheme'
import RubberSegment from './ReactBits/RubberSegment'

type ThemeToggleProps = {
    className?: string
}

const themeOptions = [
    { value: 'light', label: 'Light', icon: <Sun size={15} aria-hidden="true" /> },
    { value: 'dark', label: 'Dark', icon: <Moon size={15} aria-hidden="true" /> },
    {
        value: 'system',
        label: 'System',
        icon: <Monitor size={15} aria-hidden="true" />,
    },
]

export default function ThemeToggle({ className = '' }: ThemeToggleProps) {
    const { theme, preference, setPreference } = useTheme()
    const dark = theme === 'dark'

    const handlePreferenceChange = (value: string) => {
        if (value === 'light' || value === 'dark' || value === 'system') {
            setPreference(value)
        }
    }

    return (
        <section
            aria-labelledby="appearance-heading"
            className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-[var(--vc-border)] dark:bg-[var(--vc-surface)] sm:p-5 ${className}`.trim()}
        >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h2
                        id="appearance-heading"
                        className="text-base font-semibold text-slate-900 dark:text-[var(--vc-text)]"
                    >
                        Appearance
                    </h2>
                    <p className="mt-1 text-sm leading-5 text-slate-600 dark:text-[var(--vc-text-secondary)]">
                        Choose a theme or follow your device setting.
                    </p>
                </div>
                <RubberSegment
                    aria-label="Theme preference"
                    items={themeOptions}
                    value={preference}
                    onChange={handlePreferenceChange}
                    size="md"
                    trackColor={dark ? '#091321' : '#e2e8f0'}
                    thumbColor={dark ? '#25344a' : '#ffffff'}
                    textColor={dark ? '#bdc9d8' : '#475569'}
                    activeTextColor={dark ? '#8bb9ff' : '#1d5ccc'}
                    className="w-full sm:w-auto"
                />
            </div>
        </section>
    )
}
