import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
    ArrowUpRight,
    ChevronRight,
    Database,
    Download,
    Loader2,
    LogIn,
    LogOut,
    UserPlus,
    UserRound,
} from 'lucide-react'
import BackButton from '../ui/InteractiveComponents/BackButton'
import LogoutModal from '../ui/ModalComponents/LogoutModal'
import { useAuth } from '../../../services/useAuth'
import ThemeToggle from '../ui/ThemeToggle'
import {
    createBackup,
    downloadBackup,
    listBackups,
    type BackupFile,
} from '../../../services/backupService'

const optionCardClassName =
    'group flex w-full items-start gap-4 rounded-2xl border border-[rgba(0,0,0,0.06)] bg-white p-4 text-left shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-[border-color,box-shadow] duration-150 hover:border-[#006dfc]/25 hover:shadow-[0_8px_24px_rgba(15,23,42,0.08)] motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc] sm:p-5'

const optionChevronClassName =
    'mt-2.5 size-5 shrink-0 text-slate-400 transition-[color,transform] duration-150 group-hover:translate-x-0.5 group-hover:text-[#006dfc] motion-reduce:transition-none'

const githubCollaborators = [
    { name: 'Yzabelle Mercado', username: '24-79768-spec' },
    { name: 'Harvey Dacillo', username: 'hrvycstddcll' },
    { name: 'Precious Noreen Cedo', username: 'Preciousno' },
    { name: 'Gelyn Reyes', username: 'tine-ponkan' },
    { name: 'Vincent Firmante', username: 'Vincent-Firmante' },
]

const SettingsHub = () => {
    const navigate = useNavigate()
    const { user, logout } = useAuth()
    const [showLogoutModal, setShowLogoutModal] = useState(false)
    const [backups, setBackups] = useState<BackupFile[]>([])
    const [showAllBackups, setShowAllBackups] = useState(false)
    const [backupBusy, setBackupBusy] = useState(false)
    const [backupError, setBackupError] = useState<string | null>(null)
    const isAdmin = user?.role === 'admin'

    const fullName = [user?.firstname, user?.lastname]
        .filter(Boolean)
        .join(' ')
        .trim()

    const initials = useMemo(() => {
        const letters = [user?.firstname, user?.lastname]
            .filter(Boolean)
            .map((part) => part!.charAt(0).toUpperCase())
            .join('')

        return letters || 'VC'
    }, [user?.firstname, user?.lastname])

    const handleLogout = async () => {
        try {
            await logout()
            setShowLogoutModal(false)
            navigate('/')
        } catch {
            alert('Unable to log out. Please try again.')
        }
    }

    useEffect(() => {
        if (!isAdmin) {
            return
        }

        let active = true

        listBackups()
            .then((response) => {
                if (active) {
                    setBackups(response.data.data)
                }
            })
            .catch(() => {
                if (active) {
                    setBackupError('Unable to load saved backups.')
                }
            })

        return () => {
            active = false
        }
    }, [isAdmin])

    const handleCreateBackup = async () => {
        setBackupBusy(true)
        setBackupError(null)

        try {
            const response = await createBackup()
            setBackups((previous) => [response.data.data, ...previous])
        } catch {
            setBackupError('Unable to save a backup. Please try again.')
        } finally {
            setBackupBusy(false)
        }
    }

    const handleDownloadBackup = async (filename: string) => {
        setBackupBusy(true)
        setBackupError(null)

        try {
            const response = await downloadBackup(filename)
            const url = URL.createObjectURL(response.data)
            const anchor = document.createElement('a')
            anchor.href = url
            anchor.download = filename
            document.body.appendChild(anchor)
            anchor.click()
            anchor.remove()
            URL.revokeObjectURL(url)
        } catch {
            setBackupError('Unable to download the backup. Please try again.')
        } finally {
            setBackupBusy(false)
        }
    }

    const visibleBackups = showAllBackups ? backups : backups.slice(0, 3)

    return (
        <main className="min-h-svh bg-slate-50 px-4 pb-10 pt-6 font-poppins sm:px-7 sm:pt-8">
            <div className="mx-auto w-full max-w-3xl">
                <BackButton className="mb-5" variant="secondary" />

                <header className="mb-6">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#006dfc] dark:text-[#8bb9ff]">
                        {user ? 'Your account' : 'Welcome'}
                    </p>
                    <h1 className="mt-1.5 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-[var(--vc-text)]">
                        Settings
                    </h1>
                    <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-600 dark:text-[var(--vc-text-secondary)]">
                        {user
                            ? 'Manage your account details, sign-in security, and this session.'
                            : 'Sign in, create an account, or learn more about the team behind VillaCorz.'}
                    </p>
                </header>

                <ThemeToggle className="mb-6" />

                {user ? (
                    <>
                        <div className="mb-6 flex items-center gap-4 rounded-2xl border border-[rgba(0,0,0,0.06)] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:p-5">
                            <span
                                aria-hidden="true"
                                className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#006dfc]/10 text-base font-semibold text-[#006dfc]"
                            >
                                {initials}
                            </span>
                            <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-slate-900">
                                    {fullName || 'Your account'}
                                </p>
                                <p className="mt-0.5 truncate text-xs text-slate-500">
                                    {user.email}
                                </p>
                            </div>
                        </div>

                        <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
                            Account
                        </h2>

                        <div className="grid gap-3">
                            <Link
                                to="/account/settings"
                                className={optionCardClassName}
                            >
                                <span
                                    aria-hidden="true"
                                    className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-[#006dfc]"
                                >
                                    <UserRound className="size-5" />
                                </span>
                                <span className="flex min-w-0 flex-1 flex-col">
                                    <span className="text-base font-semibold text-slate-900">
                                        Account settings
                                    </span>
                                    <span className="mt-1 text-sm leading-5 text-slate-600">
                                        Name, contact details, and password.
                                    </span>
                                </span>
                                <ChevronRight
                                    aria-hidden="true"
                                    className={optionChevronClassName}
                                />
                            </Link>

                            <button
                                type="button"
                                onClick={() => setShowLogoutModal(true)}
                                className={optionCardClassName}
                            >
                                <span
                                    aria-hidden="true"
                                    className="grid size-10 shrink-0 place-items-center rounded-xl bg-rose-50 text-rose-600"
                                >
                                    <LogOut className="size-5" />
                                </span>
                                <span className="flex min-w-0 flex-1 flex-col">
                                    <span className="text-base font-semibold text-rose-600">
                                        Log out
                                    </span>
                                    <span className="mt-1 text-sm leading-5 text-slate-600">
                                        Sign out of VillaCorz on this device.
                                    </span>
                                </span>
                                <ChevronRight
                                    aria-hidden="true"
                                    className={`${optionChevronClassName} group-hover:text-rose-500`}
                                />
                            </button>
                        </div>

                        {isAdmin ? (
                            <section className="mt-7" aria-label="System backups">
                                <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
                                    System
                                </h2>
                                <div className="rounded-2xl border border-[rgba(0,0,0,0.06)] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:p-5">
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                        <div>
                                            <p className="text-base font-semibold text-slate-900">
                                                Database backup
                                            </p>
                                            <p className="mt-1 text-sm leading-5 text-slate-600">
                                                Save a SQL snapshot, then download it from
                                                recent backups.
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={handleCreateBackup}
                                            disabled={backupBusy}
                                            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#006dfc] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0057c9] disabled:cursor-not-allowed disabled:opacity-60"
                                        >
                                            {backupBusy ? (
                                                <Loader2
                                                    aria-hidden="true"
                                                    className="size-4 animate-spin"
                                                />
                                            ) : (
                                                <Database
                                                    aria-hidden="true"
                                                    className="size-4"
                                                />
                                            )}
                                            {backupBusy ? 'Saving…' : 'Save backup'}
                                        </button>
                                    </div>

                                    {backupError && (
                                        <p
                                            role="alert"
                                            className="mt-3 text-sm text-rose-600"
                                        >
                                            {backupError}
                                        </p>
                                    )}

                                    {backups.length > 0 ? (
                                        <div className="mt-4 border-t border-slate-100 pt-3">
                                            <div className="mb-1 flex items-center justify-between gap-3">
                                                <h3 className="text-xs font-semibold text-slate-700">
                                                    Recent backups
                                                </h3>
                                                <span className="text-xs text-slate-500">
                                                    {backups.length} saved
                                                </span>
                                            </div>
                                            <ul className="divide-y divide-slate-100">
                                                {visibleBackups.map((backup) => (
                                                    <li
                                                        key={backup.filename}
                                                        className="flex flex-wrap items-center justify-between gap-3 py-2.5"
                                                    >
                                                        <div className="min-w-0">
                                                            <p className="truncate font-mono text-xs font-medium text-slate-700">
                                                                {backup.filename}
                                                            </p>
                                                            <p className="mt-0.5 text-xs leading-5 text-slate-500">
                                                                {new Date(
                                                                    backup.created_at,
                                                                ).toLocaleString()}{' '}
                                                                ·{' '}
                                                                {(
                                                                    backup.size /
                                                                    1024 /
                                                                    1024
                                                                ).toFixed(2)}{' '}
                                                                MB
                                                            </p>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                handleDownloadBackup(
                                                                    backup.filename,
                                                                )
                                                            }
                                                            disabled={backupBusy}
                                                            aria-label={`Download ${backup.filename}`}
                                                            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                                                        >
                                                            <Download
                                                                aria-hidden="true"
                                                                className="size-3.5"
                                                            />
                                                            Download
                                                        </button>
                                                    </li>
                                                ))}
                                            </ul>
                                            {backups.length > 3 && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setShowAllBackups((expanded) => !expanded)
                                                    }
                                                    aria-expanded={showAllBackups}
                                                    className="mt-2 min-h-10 rounded-lg px-3 text-sm font-semibold text-[#006dfc] hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc]"
                                                >
                                                    {showAllBackups
                                                        ? 'Show fewer backups'
                                                        : `Show all ${backups.length} backups`}
                                                </button>
                                            )}
                                        </div>
                                    ) : (
                                        <p className="mt-4 text-xs text-slate-500">
                                            No backups saved yet.
                                        </p>
                                    )}
                                </div>
                            </section>
                        ) : (
                            <p className="mt-6 text-xs leading-5 text-slate-500">
                                System settings will appear here as they become
                                available.
                            </p>
                        )}
                    </>
                ) : (
                    <>
                        <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
                            Account access
                        </h2>
                        <div className="grid gap-3">
                            <Link to="/auth?mode=login" className={optionCardClassName}>
                                <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-[#006dfc]">
                                    <LogIn className="size-5" />
                                </span>
                                <span className="flex min-w-0 flex-1 flex-col">
                                    <span className="text-base font-semibold text-slate-900">Log in</span>
                                    <span className="mt-1 text-sm leading-5 text-slate-600">Sign in to manage bookings and account details.</span>
                                </span>
                                <ChevronRight aria-hidden="true" className={optionChevronClassName} />
                            </Link>
                            <Link to="/auth?mode=register" className={optionCardClassName}>
                                <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-700">
                                    <UserPlus className="size-5" />
                                </span>
                                <span className="flex min-w-0 flex-1 flex-col">
                                    <span className="text-base font-semibold text-slate-900">Register</span>
                                    <span className="mt-1 text-sm leading-5 text-slate-600">Create an account to book and track your stay.</span>
                                </span>
                                <ChevronRight aria-hidden="true" className={optionChevronClassName} />
                            </Link>
                        </div>

                        <section className="mt-7" aria-label="Developers">
                            <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
                                Developers
                            </h2>
                            <div className="rounded-2xl border border-[rgba(0,0,0,0.06)] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:p-5">
                                <ul className="grid gap-2 sm:grid-cols-2">
                                    {githubCollaborators.map(({ name, username }) => (
                                        <li key={username}>
                                            <a
                                                href={`https://github.com/${username}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="group flex items-center justify-between gap-3 rounded-xl border border-slate-100 px-3 py-2.5 text-sm text-slate-700 transition-colors hover:border-[#006dfc]/20 hover:bg-blue-50/40 hover:text-[#003079] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc]"
                                            >
                                                <span className="min-w-0">
                                                    <span className="block font-medium">{name}</span>
                                                    <span className="block truncate text-xs text-slate-500">@{username}</span>
                                                </span>
                                                <ArrowUpRight className="size-4 shrink-0 text-slate-400 group-hover:text-[#006dfc]" aria-hidden="true" />
                                            </a>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        </section>
                    </>
                )}
            </div>

            {showLogoutModal && (
                <LogoutModal
                    onCancel={() => setShowLogoutModal(false)}
                    onConfirm={handleLogout}
                />
            )}
        </main>
    )
}

export default SettingsHub
