import type { MouseEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowUpRight, MapPin } from 'lucide-react'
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
        <footer className="relative isolate overflow-hidden bg-[#050814] pb-[calc(var(--services-footer-height,0px)+7rem)] text-white">
            <div
                className="pointer-events-none absolute -right-24 -top-32 size-80 rounded-full bg-[#006dfc]/20 blur-3xl"
                aria-hidden="true"
            />
            <div
                className="pointer-events-none absolute -bottom-40 -left-24 size-96 rounded-full bg-[#0b9ad9]/10 blur-3xl"
                aria-hidden="true"
            />

            <div className="relative mx-auto max-w-7xl px-5 pt-14 sm:px-8 sm:pt-16 lg:px-12">
                <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-12">
                    <div className="sm:col-span-2 lg:col-span-1">
                        <Link
                            to="/#home"
                            onClick={(event) => {
                                if (!isPlainClick(event)) return
                                event.preventDefault()
                                goTo('/#home')
                            }}
                            className="inline-flex focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3d8bff]/70 focus-visible:ring-offset-4 focus-visible:ring-offset-[#050814]"
                        >
                            <span className="font-brittany text-3xl tracking-[0.08em] text-white">
                                VillaCorz
                            </span>
                        </Link>
                        <p className="mt-4 max-w-xs text-sm leading-7 text-white/65">
                            A calm beachfront stay in Matabungkay, built for
                            slow mornings, shared meals, and time by the sea.
                        </p>
                        <p className="mt-5 inline-flex items-start gap-2 text-sm text-white/60">
                            <MapPin
                                className="mt-0.5 size-4 shrink-0 text-[#5ea4ff]"
                                aria-hidden="true"
                            />
                            Matabungkay, Lian, Batangas
                        </p>
                    </div>

                    <div>
                        <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-white/45">
                            Explore
                        </h2>
                        <ul className="mt-5 flex flex-col gap-3">
                            {publicLinks.map((link) =>
                                footerLink(link.href, link.label),
                            )}
                        </ul>
                    </div>

                    <div>
                        <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-white/45">
                            Book your stay
                        </h2>
                        <ul className="mt-5 flex flex-col gap-3">
                            {footerLink(bookingLinks[0].href, bookingLinks[0].label)}
                            {user &&
                                footerLink(
                                    bookingLinks[1].href,
                                    bookingLinks[1].label,
                                )}
                            {!user &&
                                footerLink(
                                    '/auth?mode=login',
                                    'Guest login',
                                )}
                            {user && footerLink('/settings', 'Settings')}
                        </ul>
                    </div>

                    {isAdmin && (
                        <div>
                            <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-white/45">
                                Admin
                            </h2>
                            <ul className="mt-5 flex flex-col gap-3">
                                {adminLinks.map((link) =>
                                    footerLink(link.href, link.label),
                                )}
                            </ul>
                        </div>
                    )}
                </div>

                <div className="mt-12 flex flex-col gap-4 border-t border-white/10 py-6 text-xs text-white/45 sm:flex-row sm:items-center sm:justify-between">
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
