import type { MouseEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { useAuth } from '../../../services/useAuth'
import { scrollToHash, scrollToTop } from '../../../lib/smoothScroll'

const publicLinks = [
    { label: 'Home', href: '/#home' },
    { label: 'About us', href: '/#about' },
    { label: 'Gallery', href: '/#gallery' },
    { label: 'Testimonials', href: '/#testimonials' },
    { label: 'FAQ', href: '/#faq' },
    { label: 'Contact', href: '/#contact' },
]

const bookingLinks = [
    { label: 'Browse services', href: '/services' },
    { label: 'My bookings', href: '/bookings' },
]

const adminLinks = [
    { label: 'Dashboard', href: '/dashboard' },
    { label: 'Website manager', href: '/websiteManager' },
    { label: 'Reports', href: '/reports' },
]

const githubCollaborators = [
    { name: 'Yzabelle Mercado', username: '24-79768-spec' },
    { name: 'Harvey Dacillo', username: 'hrvycstddcll' },
    { name: 'Precious Noreen Cedo', username: 'Preciousno' },
    { name: 'Gelyn Reyes', username: 'tine-ponkan' },
    { name: 'Vincent Firmante', username: 'Vincent-Firmante' },
]

const isPlainClick = (event: MouseEvent<HTMLAnchorElement>) =>
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey

const HomeFooter = () => {
    const location = useLocation()
    const navigate = useNavigate()
    const { user } = useAuth()
    const isAdmin = user?.role === 'admin'

    const goTo = (href: string) => {
        const [pathname, hash] = href.split('#', 2)

        if (hash && (pathname === '/' || pathname === '')) {
            if (location.pathname === '/' && location.hash === `#${hash}`) {
                scrollToHash(hash)
            } else {
                navigate(href)
            }
            return
        }

        if (href === location.pathname) {
            scrollToTop()
            return
        }

        navigate(href)
    }

    const footerLink = (href: string, label: string) => (
        <li key={href}>
            <Link
                to={href}
                onClick={(event) => {
                    if (!isPlainClick(event)) return
                    event.preventDefault()
                    goTo(href)
                }}
                className="group inline-flex items-center gap-1.5 text-sm text-white/70 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3d8bff]/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#050814]"
            >
                {label}
                <ArrowUpRight
                    className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                    aria-hidden="true"
                />
            </Link>
        </li>
    )

    return (
        <footer className="relative isolate overflow-hidden bg-[#050814] pb-[calc(var(--services-footer-height,0px)+1.5rem)] text-white">
            <div className="relative mx-auto max-w-7xl px-4 pt-4 sm:px-6 sm:pt-6 lg:px-8">
                <div className="grid gap-4 border-b border-white/10 pb-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-8">
                    <div>
                        <Link
                            to="/#home"
                            onClick={(event) => {
                                if (!isPlainClick(event)) return
                                event.preventDefault()
                                goTo('/#home')
                            }}
                            className="inline-flex focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3d8bff]/70 focus-visible:ring-offset-4 focus-visible:ring-offset-[#050814]"
                        >
                            <span className="font-brittany text-xl tracking-[0.08em] text-white">
                                VillaCorz
                            </span>
                        </Link>
                        <p className="mt-1 font-poppins text-[0.65rem] font-medium uppercase tracking-[0.14em] text-[#8bbcff]">
                            Matabungkay · Lian, Batangas
                        </p>
                    </div>

                    <address className="flex flex-wrap items-center gap-x-4 gap-y-2 not-italic sm:justify-self-end">
                        <div>
                            <p className="font-poppins text-[0.6rem] font-semibold uppercase tracking-[0.16em] text-white/55">
                                Villa owner
                            </p>
                            <p className="font-jakarta text-lg font-semibold tracking-[-0.02em] text-white">
                                Jaime Castillo
                            </p>
                        </div>
                        <a
                            href="https://www.facebook.com/profile.php?id=61587624550931"
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="Message Jaime on Facebook"
                            className="inline-flex min-h-11 items-center gap-2 font-medium text-white underline decoration-[#5ea4ff]/70 underline-offset-4 transition-colors hover:text-[#b8d7ff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3d8bff]/70 focus-visible:ring-offset-4 focus-visible:ring-offset-[#050814]"
                        >
                            <svg
                                viewBox="0 0 24 24"
                                className="size-4 shrink-0 text-[#8bbcff]"
                                fill="currentColor"
                                aria-hidden="true"
                            >
                                <path d="M13.5 21v-8.2h2.8l.4-3.2h-3.2v-2c0-.9.3-1.6 1.6-1.6H17V3.1c-.3 0-1.3-.1-2.5-.1-2.5 0-4.1 1.5-4.1 4.2v2.4H7.7v3.2h2.7V21h3.1Z" />
                            </svg>
                            Message Jaime on Facebook
                            <ArrowUpRight className="size-4" aria-hidden="true" />
                        </a>
                    </address>
                </div>

                <div className="grid gap-4 border-b border-white/10 py-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:gap-8">
                    <nav aria-label="Explore VillaCorz">
                        <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-white/45">
                            Explore
                        </h2>
                        <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5">
                            {publicLinks.map((link) => footerLink(link.href, link.label))}
                        </ul>
                    </nav>

                    <nav aria-label="Plan your stay">
                        <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-white/45">
                            Plan your stay
                        </h2>
                        <ul className="mt-2 flex flex-col gap-1.5">
                            {footerLink(bookingLinks[0].href, bookingLinks[0].label)}
                            {user
                                ? footerLink(bookingLinks[1].href, bookingLinks[1].label)
                                : footerLink('/auth?mode=login', 'Guest login')}
                            {user && footerLink('/settings', 'Settings')}
                        </ul>
                    </nav>

                    {isAdmin && (
                        <nav aria-label="Admin">
                            <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-white/45">
                                Admin
                            </h2>
                            <ul className="mt-2 flex flex-col gap-1.5">
                                {adminLinks.map((link) => footerLink(link.href, link.label))}
                            </ul>
                        </nav>
                    )}
                </div>

                <section
                    aria-labelledby="footer-developers-heading"
                    className="flex flex-col gap-2 border-b border-white/10 py-3 sm:flex-row sm:items-baseline sm:gap-6"
                >
                    <h2
                        id="footer-developers-heading"
                        className="shrink-0 text-xs font-semibold uppercase tracking-[0.18em] text-white/45"
                    >
                        Developers
                    </h2>
                    <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
                        {githubCollaborators.map(({ name, username }) => (
                            <li key={username}>
                                <a
                                    href={`https://github.com/${username}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-xs text-white/65 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3d8bff]/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#050814]"
                                >
                                    {name}
                                </a>
                            </li>
                        ))}
                    </ul>
                </section>

                <div className="flex flex-col gap-3 py-4 text-xs text-white/45 sm:flex-row sm:items-center sm:justify-between">
                    <p>&copy; {new Date().getFullYear()} VillaCorz Beach House. All rights reserved.</p>
                    <button
                        type="button"
                        onClick={() => {
                            if (location.hash) {
                                navigate(location.pathname, { replace: true })
                            }
                            scrollToTop()
                        }}
                        className="inline-flex items-center gap-2 self-start font-medium uppercase tracking-[0.18em] text-white/60 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3d8bff]/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#050814]"
                    >
                        Back to top
                        <ArrowUpRight className="size-3.5 -rotate-45" aria-hidden="true" />
                    </button>
                </div>
            </div>
        </footer>
    )
}

export default HomeFooter
