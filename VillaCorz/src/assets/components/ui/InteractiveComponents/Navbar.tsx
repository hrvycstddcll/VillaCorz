import {
    useCallback,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    type CSSProperties,
    type MouseEvent,
    type ReactNode,
} from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
const logoUrl = 'https://res.cloudinary.com/ql4hruc3/image/upload/v1795364127/villacorz/ui/src/assets/VillaCorz-SVGLogo.svg'
import { ArrowUpRight, ChevronDown, Menu, X } from 'lucide-react'
import DirectionalButton from './DirectionalButton'
import GooeyNav, { type GooeyNavChild, type GooeyNavItem } from '../CssComponents/GooeyNav'
import { useAuth } from '../../../../services/useAuth'
import { getUnreadContactCount } from '../../../../services/dashboardService'
import { scrollToHash, scrollToTop } from '../../../../lib/smoothScroll'
import NotificationBell from '../NotificationBell'



const isPlainClick = (event: MouseEvent<HTMLAnchorElement>) =>
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey

const navArrowIcon = (
    <ArrowUpRight
        className="size-4 text-[#006dfc] transition-[color,transform] duration-300 ease-out group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#003079] motion-reduce:transition-none"
        aria-hidden="true"
    />
)

const servicesLinks: GooeyNavChild[] = [
    {
        label: 'Browse services',
        href: '/services',
        icon: navArrowIcon,
    },
]

const myBookingsLink: GooeyNavChild = {
    label: 'My bookings',
    href: '/bookings',
    icon: navArrowIcon,
}

const exploreLinks: GooeyNavChild[] = [
    {
        label: 'About us',
        href: '/#about',
        icon: navArrowIcon,
    },
    {
        label: 'Gallery',
        href: '/#gallery',
        icon: navArrowIcon,
    },
    {
        label: 'Testimonials',
        href: '/#testimonials',
        icon: navArrowIcon,
    },
    {
        label: 'FAQ',
        href: '/#faq',
        icon: navArrowIcon,
    },
]

const adminLinks: GooeyNavChild[] = [
    {
        label: 'Dashboard',
        href: '/dashboard',
        icon: navArrowIcon,
    },
    {
        label: 'Website manager',
        href: '/websiteManager',
        icon: navArrowIcon,
    },
    {
        label: 'Reports',
        href: '/reports',
        icon: navArrowIcon,
    },
]

const adminItem: GooeyNavItem = {
    label: 'Admin',
    href: '/dashboard',
    children: adminLinks,
}

const getActiveIndex = (pathname: string, hash: string, isAdmin: boolean) => {
    if (
        isAdmin &&
        (adminLinks.some((link) => link.href === pathname) ||
            pathname.startsWith('/manageActivities'))
    ) {
        return 4
    }
    if (pathname === '/services' || pathname === '/bookings') return 1
    if (
        hash === '#about' ||
        hash === '#gallery' ||
        hash === '#testimonials' ||
        hash === '#faq'
    ) {
        return 2
    }
    if (hash === '#contact') return 3
    return 0
}

const gooeyListClassName = 'hidden items-center gap-1 lg:flex xl:gap-2'

const gooeyLinkClassName =
    'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 font-poppins text-[clamp(0.6875rem,0.85vw,0.875rem)] uppercase tracking-[clamp(0.06em,0.14vw,0.2em)] text-gray-600 transition-colors hover:text-black focus-visible:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#006dfc]/60 focus-visible:ring-offset-2 dark:text-slate-300 dark:hover:text-white dark:focus-visible:text-white dark:focus-visible:ring-offset-[var(--vc-surface)] xl:px-3'

const mobileItemClassName =
    'block w-full rounded-xl px-4 py-3.5 text-left text-[clamp(0.875rem,2.4vw,1rem)] font-medium uppercase tracking-[clamp(0.08em,0.3vw,0.2em)] text-gray-600 transition-colors hover:bg-black/5 hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3d8bff]/60 focus-visible:ring-inset dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white'

const mobileSubItemClassName =
    'block w-full rounded-lg px-4 py-2.5 text-left text-[clamp(0.8125rem,2.1vw,0.9375rem)] font-medium tracking-wide text-gray-600 transition-colors hover:bg-black/5 hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#3d8bff]/60 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white'

const mobileSubItemActiveClassName =
    'bg-[#006dfc]/10 font-semibold text-[#003079] dark:bg-[#3b82f6]/20 dark:text-[#8bb9ff]'

const renderUnreadBadge = (count: number, label: string) =>
    count > 0 ? (
        <>
            <span
                aria-hidden="true"
                className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-white"
            >
                {count > 99 ? '99+' : count}
            </span>
            <span className="sr-only">
                {count} {label}
            </span>
        </>
    ) : null

const notchBackground: CSSProperties = {
    backgroundImage:
        "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='20' height='20' viewBox='0 0 20 20'%3E%3Cpath d='M 0 0 L 20 0 C 8.954 0 0 8.954 0 20 Z' fill='%23ffffff'/%3E%3C/svg%3E\")",
    backgroundRepeat: 'no-repeat',
    backgroundSize: '100% 100%',
}
const notchBackgroundDark: CSSProperties = {
    backgroundImage:
        "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='20' height='20' viewBox='0 0 20 20'%3E%3Cpath d='M 0 0 L 20 0 C 8.954 0 0 8.954 0 20 Z' fill='%23111b2b'/%3E%3C/svg%3E\")",
    backgroundRepeat: 'no-repeat',
    backgroundSize: '100% 100%',
}

type MobileGroup = 'services' | 'explore' | 'admin'

type MobileDisclosureProps = {
    id: string
    label: string
    open: boolean
    onToggle: () => void
    children: ReactNode
}

const MobileDisclosure = ({
    id,
    label,
    open,
    onToggle,
    children,
}: MobileDisclosureProps) => (
    <li>
        <button
            type="button"
            aria-expanded={open}
            aria-controls={id}
            onClick={onToggle}
            className={`${mobileItemClassName} flex items-center justify-between`}
        >
            {label}
            <ChevronDown
                className={`size-5 transition-transform duration-200 motion-reduce:transition-none ${
                    open ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
            />
        </button>

        <div
            id={id}
            inert={!open}
            aria-hidden={!open}
            className={`overflow-hidden transition-[max-height,opacity] duration-200 motion-reduce:transition-none ${
                open ? 'max-h-[30rem] opacity-100' : 'max-h-0 opacity-0'
            }`}
        >
            <ul className="ml-4 flex flex-col gap-1 border-l border-black/10 pb-1 pl-3 pt-1">
                {children}
            </ul>
        </div>
    </li>
)

const Navbar = () => {
    const navigate = useNavigate()
    const location = useLocation()
    const { user, loading } = useAuth()
    const [logoMarkup, setLogoMarkup] = useState('')

    useEffect(() => {
        let active = true
        fetch(logoUrl)
            .then((response) => response.text())
            .then((markup) => {
                if (active) setLogoMarkup(markup)
            })
            .catch(() => {})
        return () => {
            active = false
        }
    }, [])

    const [isOpen, setIsOpen] = useState(false)
    const [mobileGroup, setMobileGroup] = useState<MobileGroup | null>(null)
    const [dropdownState, setDropdownState] = useState<{
        key: string
        index: number | null
    }>({ key: location.key, index: null })
    const [lastDropdownIndex, setLastDropdownIndex] = useState<number | null>(
        null,
    )
    const openDropdownIndex =
        dropdownState.key === location.key ? dropdownState.index : null
    const setOpenDropdownIndex = useCallback(
        (index: number | null) => setDropdownState({ key: location.key, index }),
        [location.key],
    )
    const toggleRef = useRef<HTMLButtonElement>(null)
    const panelRef = useRef<HTMLDivElement>(null)
    const desktopMenuRef = useRef<HTMLDivElement>(null)
    const desktopPanelRef = useRef<HTMLDivElement>(null)
    const menuCloseTimerRef = useRef<number | null>(null)

    const isAdmin = user?.role === 'admin'
    const [unreadContactCount, setUnreadContactCount] = useState(0)

    useEffect(() => {
        if (!isAdmin) return

        let active = true
        const refreshUnreadContactCount = () => {
            getUnreadContactCount()
                .then((response) => {
                    if (active) {
                        setUnreadContactCount(response.data.data.count)
                    }
                })
                .catch(() => {
                    if (active) {
                        console.error('Unable to refresh unread contact count.')
                    }
                })
        }
        const refreshWhenVisible = () => {
            if (document.visibilityState === 'visible') {
                refreshUnreadContactCount()
            }
        }

        refreshUnreadContactCount()
        const interval = window.setInterval(refreshUnreadContactCount, 30_000)
        window.addEventListener('focus', refreshWhenVisible)
        window.addEventListener(
            'villacorz:contact-message-read',
            refreshUnreadContactCount,
        )
        document.addEventListener('visibilitychange', refreshWhenVisible)

        return () => {
            active = false
            window.clearInterval(interval)
            window.removeEventListener('focus', refreshWhenVisible)
            window.removeEventListener(
                'villacorz:contact-message-read',
                refreshUnreadContactCount,
            )
            document.removeEventListener('visibilitychange', refreshWhenVisible)
        }
    }, [isAdmin])

    const [internalSection, setInternalSection] = useState<string | null>(
        null,
    )

    useEffect(() => {
        if (location.pathname !== '/') return

        const sectionIds = [
            'home',
            'about',
            'gallery',
            'testimonials',
            'faq',
            'contact',
        ]
        const observer = new IntersectionObserver(
            (entries) => {
                const visible = entries.filter(
                    (entry) => entry.isIntersecting,
                )
                if (visible.length === 0) return
                const topmost = visible.sort(
                    (a, b) =>
                        a.boundingClientRect.top -
                        b.boundingClientRect.top,
                )[0]
                setInternalSection(`#${topmost.target.id}`)
            },
            { rootMargin: '-35% 0px -55% 0px', threshold: 0 },
        )

        sectionIds.forEach((id) => {
            const element = document.getElementById(id)
            if (element) observer.observe(element)
        })

        return () => observer.disconnect()
    }, [location.pathname])

    const activeSection =
        location.pathname === '/'
            ? internalSection ?? location.hash ?? '#home'
            : location.hash

    const currentHash = activeSection

    const activeHref = location.pathname.startsWith('/manageActivities')
        ? '/websiteManager'
        : `${location.pathname}${currentHash}`

    const serviceChildren = useMemo(
        () => (user ? [...servicesLinks, myBookingsLink] : servicesLinks),
        [user],
    )

    const siteItems = useMemo<GooeyNavItem[]>(
        () => [
            { label: 'Home', href: '/#home' },
            {
                label: 'Services',
                href: '/services',
                children: serviceChildren,
            },
            { label: 'Explore', href: '/#about', children: exploreLinks },
            { label: 'Contact', href: '/#contact' },
        ],
        [serviceChildren],
    )

    const adminLinksWithUnreadCount = useMemo(
        () =>
            adminLinks.map((link) =>
                link.href === '/reports'
                    ? {
                          ...link,
                          href:
                              unreadContactCount > 0
                                  ? '/reports?report=contacts&status=unread'
                                  : '/reports',
                          badgeCount: unreadContactCount,
                          badgeLabel: 'unread contact messages',
                      }
                    : link,
            ),
        [unreadContactCount],
    )

    const items = useMemo(
        () =>
            isAdmin
                ? [
                      ...siteItems,
                      { ...adminItem, children: adminLinksWithUnreadCount },
                  ]
                : siteItems,
        [isAdmin, siteItems, adminLinksWithUnreadCount],
    )

    const activeMenu =
        openDropdownIndex === null ? null : items[openDropdownIndex]
    const activeMenuLinks = activeMenu?.children?.length
        ? activeMenu.children
        : null
    const dropdownOpen = activeMenuLinks !== null
    const panelMenu =
        activeMenu ??
        (lastDropdownIndex === null ? null : (items[lastDropdownIndex] ?? null))
    const panelMenuLinks = panelMenu?.children?.length
        ? panelMenu.children
        : null

    useLayoutEffect(() => {
        const host = desktopMenuRef.current
        const panel = desktopPanelRef.current
        if (!host || !panel) return
        if (openDropdownIndex === null) return

        const index = openDropdownIndex
        const trigger = host.querySelector<HTMLElement>(
            `[data-gooey-index="${index}"] a, [data-gooey-index="${index}"] > button`,
        )
        if (!trigger) return

        let cancelled = false
        let frame: number | null = null

        const updatePosition = () => {
            if (cancelled) return

            const hostBox = host.getBoundingClientRect()
            const triggerBox = trigger.getBoundingClientRect()
            const panelWidth = panel.offsetWidth
            const preferredLeft = triggerBox.left

            const relativeLeft = preferredLeft - hostBox.left
            const gutter = 8
            const viewportWidth = document.documentElement.clientWidth
            const minLeft = gutter - hostBox.left
            const maxLeft = viewportWidth - gutter - panelWidth - hostBox.left
            const left = Math.min(
                Math.max(relativeLeft, minLeft),
                Math.max(minLeft, maxLeft),
            )

            panel.style.left = `${Math.round(left)}px`
        }

        const scheduleUpdate = () => {
            if (cancelled || frame !== null) return
            frame = window.requestAnimationFrame(() => {
                frame = null
                updatePosition()
            })
        }

        updatePosition()
        scheduleUpdate()

        const observers: ResizeObserver[] = []
        if (typeof ResizeObserver !== 'undefined') {
            const observer = new ResizeObserver(scheduleUpdate)
            observer.observe(host)
            observer.observe(trigger)
            observers.push(observer)
        }

        const visualViewport = window.visualViewport
        window.addEventListener('resize', scheduleUpdate)
        visualViewport?.addEventListener('resize', scheduleUpdate)
        document.fonts?.ready.then(scheduleUpdate)

        return () => {
            cancelled = true
            if (frame !== null) window.cancelAnimationFrame(frame)
            observers.forEach((observer) => observer.disconnect())
            window.removeEventListener('resize', scheduleUpdate)
            visualViewport?.removeEventListener('resize', scheduleUpdate)
        }
    }, [openDropdownIndex, panelMenuLinks])

    const activeIndex = getActiveIndex(
        location.pathname,
        currentHash,
        Boolean(isAdmin),
    )

    const closeMobile = () => {
        setIsOpen(false)
        setMobileGroup(null)
        setOpenDropdownIndex(null)
    }

    const toggleGroup = (group: MobileGroup) => {
        setMobileGroup((current) => (current === group ? null : group))
    }

    const clearMenuClose = () => {
        if (menuCloseTimerRef.current === null) return
        window.clearTimeout(menuCloseTimerRef.current)
        menuCloseTimerRef.current = null
    }

    const closeDropdown = () => {
        clearMenuClose()
        setOpenDropdownIndex(null)
    }

    const openDropdown = (index: number) => {
        if (!items[index]?.children?.length) return
        clearMenuClose()
        setLastDropdownIndex(index)
        setOpenDropdownIndex(index)
    }

    const scheduleMenuClose = () => {
        clearMenuClose()
        menuCloseTimerRef.current = window.setTimeout(() => {
            menuCloseTimerRef.current = null
            setOpenDropdownIndex(null)
        }, 160)
    }

    useEffect(() => {
        return () => {
            if (menuCloseTimerRef.current !== null) {
                window.clearTimeout(menuCloseTimerRef.current)
            }
        }
    }, [])

    useEffect(() => {
        if (!dropdownOpen) return

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return

            const menu = document.getElementById('desktop-menu')
            if (menu?.contains(document.activeElement) && openDropdownIndex !== null) {
                desktopMenuRef.current
                    ?.querySelector<HTMLElement>(
                        `[data-gooey-index="${openDropdownIndex}"] > button`,
                    )
                    ?.focus()
            }
            setOpenDropdownIndex(null)
        }

        const handlePointerDown = (event: PointerEvent) => {
            if (desktopMenuRef.current?.contains(event.target as Node)) return
            setOpenDropdownIndex(null)
        }

        document.addEventListener('keydown', handleKeyDown)
        document.addEventListener('pointerdown', handlePointerDown)
        return () => {
            document.removeEventListener('keydown', handleKeyDown)
            document.removeEventListener('pointerdown', handlePointerDown)
        }
    }, [dropdownOpen, openDropdownIndex, setOpenDropdownIndex])

    useEffect(() => {
        const desktop = window.matchMedia('(min-width: 1024px)')
        const handleChange = (event: MediaQueryListEvent) => {
            if (event.matches) {
                setIsOpen(false)
                setMobileGroup(null)
            } else {
                setOpenDropdownIndex(null)
            }
        }

        desktop.addEventListener('change', handleChange)
        return () => desktop.removeEventListener('change', handleChange)
    }, [location.key, setOpenDropdownIndex])

    useEffect(() => {
        if (!isOpen) return

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setIsOpen(false)
                setMobileGroup(null)
                toggleRef.current?.focus()
            }
        }

        const handlePointerDown = (event: PointerEvent) => {
            const target = event.target as Node
            if (panelRef.current?.contains(target)) return
            if (toggleRef.current?.contains(target)) return
            setIsOpen(false)
            setMobileGroup(null)
        }

        document.addEventListener('keydown', handleKeyDown)
        document.addEventListener('pointerdown', handlePointerDown)
        const previousOverflow = document.body.style.overflow
        document.body.style.overflow = 'hidden'

        return () => {
            document.removeEventListener('keydown', handleKeyDown)
            document.removeEventListener('pointerdown', handlePointerDown)
            document.body.style.overflow = previousOverflow
        }
    }, [isOpen])

    /**
     * In-app navigation keeps the navbar mounted, so the gooey pill can finish
     * its animation and the auth state never resets between routes.
     */
    const goTo = (href: string) => {
        closeMobile()
        closeDropdown()

        const hashIndex = href.indexOf('#')
        const path = hashIndex === -1 ? href : href.slice(0, hashIndex) || '/'
        const hash = hashIndex === -1 ? '' : href.slice(hashIndex)

        if (location.pathname === path && location.hash === hash) {
            if (hash) scrollToHash(hash)
            else scrollToTop()
            return
        }

        navigate(href)
    }

    const mobileChildLinkClass = (href: string) =>
        `${mobileSubItemClassName} ${
            href === activeHref ||
            (href.startsWith('/reports?') && location.pathname === '/reports')
                ? mobileSubItemActiveClassName
                : ''
        }`

    const desktopActionLabel = loading ? null : 'SETTINGS'

    const handleDesktopAction = () => {
        setOpenDropdownIndex(null)
        navigate('/settings')
    }

    return (
        <nav
            id="primary-nav"
            aria-label="Primary"
            className="fixed inset-x-0 top-0 z-[2147483647] w-full px-6"
        >
            <div
                aria-hidden="true"
                onClick={closeMobile}
                className={`fixed inset-0 bg-black/25 backdrop-blur-[2px] transition-opacity duration-200 motion-reduce:transition-none lg:hidden ${
                    isOpen
                        ? 'pointer-events-auto opacity-100'
                        : 'pointer-events-none opacity-0'
                }`}
            />

            <div className="relative">
                <div
                    className={`transition-[filter] duration-200 motion-reduce:transition-none ${
                        isOpen
                            ? 'drop-shadow-[0_2px_20px_rgba(0,0,0,0.35)]'
                            : 'drop-shadow-[0_5px_15px_rgba(0,0,0,0.38)]'
                    }`}
                >
                    <div
                        ref={desktopMenuRef}
                        onPointerLeave={scheduleMenuClose}
                        className="relative mx-auto w-[70vw] max-lg:w-[calc(100vw-3rem)] lg:max-w-[calc(100vw-12rem)]"
                    >
                        <div
                            className={`relative flex items-center justify-between gap-4 bg-white px-4 py-2.5 transition-[border-radius] duration-200 sm:px-6 motion-reduce:transition-none dark:bg-[var(--vc-surface)] ${
                                isOpen ? 'rounded-b-none' : 'rounded-b-[18px]'
                            }`}
                        >
                            <Link
                                to="/#home"
                                onClick={() => {
                                    closeMobile()
                                    closeDropdown()
                                    if (
                                        location.pathname === '/' &&
                                        location.hash === '#home'
                                    ) {
                                        scrollToTop()
                                    }
                                }}
                                className="flex h-6 w-auto shrink-0 items-center rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3d8bff]/60 focus-visible:ring-offset-2 sm:h-7 lg:h-8 [&>svg]:h-full [&>svg]:w-auto"
                                aria-label="VillaCorz Beach House"
                                dangerouslySetInnerHTML={{ __html: logoMarkup }}
                            />

                            <div className="absolute left-1/2 hidden -translate-x-1/2 lg:block">
                                <GooeyNav
                                    key={isAdmin ? 'admin-nav' : 'guest-nav'}
                                    items={items}
                                    activeIndex={activeIndex}
                                    activeHref={activeHref}
                                    onNavigate={goTo}
                                    color="#006dfc"
                                    hoverColor="rgba(0, 109, 252, 0.14)"
                                    listClassName={gooeyListClassName}
                                    linkClassName={gooeyLinkClassName}
                                    renderPanels={false}
                                    dropdownOpenIndex={openDropdownIndex}
                                    dropdownPanelId="desktop-menu"
                                    onDropdownHover={openDropdown}
                                    onDropdownLeave={scheduleMenuClose}
                                    onDropdownToggle={(index, open) => {
                                        if (open) openDropdown(index)
                                        else closeDropdown()
                                    }}
                                    onDropdownDismiss={closeDropdown}
                                />
                            </div>

                            <div className="ml-auto flex items-center gap-2 lg:absolute lg:right-4 lg:top-1/2 lg:-translate-y-1/2">
                                {user?.role === 'customer' && <NotificationBell />}
                                {desktopActionLabel && (
                                    <div className="hidden lg:block">
                                        <DirectionalButton
                                            fillColor="#ffffff"
                                            textColor="#006dfc"
                                            onClick={handleDesktopAction}
                                            className="bg-[#006dfc] px-4 py-2 font-poppins text-[clamp(0.625rem,0.75vw,0.75rem)] font-semibold tracking-wide text-white"
                                        >
                                            {desktopActionLabel}
                                        </DirectionalButton>
                                    </div>
                                )}
                                <button
                                    ref={toggleRef}
                                    type="button"
                                    aria-label={isOpen ? 'Close menu' : 'Open menu'}
                                    aria-expanded={isOpen}
                                    aria-controls="primary-navigation"
                                    onClick={() => {
                                        if (isOpen) {
                                            closeMobile()
                                        } else {
                                            closeDropdown()
                                            setIsOpen(true)
                                        }
                                    }}
                                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-black/10 bg-black/[0.02] text-black transition hover:bg-black/5 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3d8bff]/60 focus-visible:ring-offset-2 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-white/10 dark:focus-visible:ring-offset-[var(--vc-surface)] lg:hidden"
                                >
                                    {isOpen ? (
                                        <X className="h-6 w-6" aria-hidden="true" />
                                    ) : (
                                        <Menu className="h-6 w-6" aria-hidden="true" />
                                    )}
                                </button>
                            </div>

                            <span
                                aria-hidden="true"
                                style={notchBackground}
                                className="pointer-events-none absolute -right-5 top-0 h-5 w-5 dark:hidden"
                            />
                            <span
                                aria-hidden="true"
                                style={notchBackground}
                                className="pointer-events-none absolute -left-5 top-0 h-5 w-5 rotate-90 dark:hidden"
                            />
                            <span
                                aria-hidden="true"
                                style={notchBackgroundDark}
                                className="pointer-events-none absolute -right-5 top-0 hidden h-5 w-5 dark:block"
                            />
                            <span
                                aria-hidden="true"
                                style={notchBackgroundDark}
                                className="pointer-events-none absolute -left-5 top-0 hidden h-5 w-5 rotate-90 dark:block"
                            />
                        </div>

                        <div
                            ref={desktopPanelRef}
                            id="desktop-menu"
                            inert={!dropdownOpen}
                            aria-hidden={!dropdownOpen}
                            onPointerEnter={clearMenuClose}
                            className={`absolute left-0 top-full z-50 mt-1 hidden w-[22rem] max-w-[calc(100%-1rem)] rounded-[18px] bg-white shadow-[0_18px_40px_-24px_rgba(0,0,0,0.45)] transition-[grid-template-rows,opacity] duration-200 motion-reduce:transition-none dark:bg-[var(--vc-surface)] dark:shadow-[0_18px_40px_-24px_rgba(0,0,0,0.7)] lg:grid ${
                                dropdownOpen
                                    ? 'pointer-events-auto grid-rows-[1fr] opacity-100'
                                    : 'pointer-events-none grid-rows-[0fr] opacity-0'
                            }`}
                        >
                            <div className="overflow-hidden rounded-[18px]">
                                <div className="px-5 pb-4 pt-3">
                                    {panelMenu && (
                                        <p className="mb-2 font-poppins text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-400">
                                            {panelMenu.label}
                                        </p>
                                    )}
                                    <ul className="flex flex-col gap-0.5">
                                        {panelMenuLinks?.map((link) => (
                                            <li key={link.href}>
                                                <Link
                                                    to={link.href}
                                                    onClick={(event) => {
                                                        if (!isPlainClick(event)) return
                                                        event.preventDefault()
                                                        goTo(link.href)
                                                    }}
                                                    className={`group flex items-center gap-2.5 rounded-md py-1.5 font-poppins text-[13px] font-semibold text-slate-700 transition-colors hover:bg-transparent hover:text-[#003079] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006dfc] dark:text-slate-200 dark:hover:text-[#8bb9ff] ${
                                                        link.href === activeHref ||
                                                        (link.href.startsWith('/reports?') &&
                                                            location.pathname === '/reports')
                                                            ? 'text-[#003079] dark:text-[#8bb9ff]'
                                                            : ''
                                                    }`}
                                                >
                                                    {link.icon}
                                                    <span className="min-w-0 flex-1">
                                                        {link.label}
                                                    </span>
                                                    {link.badgeCount !== undefined &&
                                                        renderUnreadBadge(
                                                            link.badgeCount,
                                                            link.badgeLabel ??
                                                                'notifications',
                                                        )}
                                                </Link>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div
                    ref={panelRef}
                    id="primary-navigation"
                    role="dialog"
                    aria-modal={isOpen}
                    aria-label="Navigation menu"
                    inert={!isOpen}
                    aria-hidden={!isOpen}
                    className={`absolute inset-x-0 top-full origin-top overflow-hidden rounded-b-[18px] bg-white shadow-[0_24px_48px_-24px_rgba(0,0,0,0.45)] transition duration-200 ease-out motion-reduce:transition-none dark:bg-[var(--vc-surface)] dark:shadow-[0_24px_48px_-24px_rgba(0,0,0,0.7)] lg:hidden ${
                        isOpen
                            ? 'pointer-events-auto translate-y-0 opacity-100'
                            : 'pointer-events-none -translate-y-2 opacity-0'
                    }`}
                >
                    <div className="max-h-[calc(100dvh-5rem)] overflow-y-auto overscroll-contain p-2">
                        <ul className="flex flex-col gap-1">
                            <li>
                                <Link
                                    to="/#home"
                                    onClick={closeMobile}
                                    className={mobileItemClassName}
                                >
                                    Home
                                </Link>
                            </li>

                            <MobileDisclosure
                                id="mobile-services-menu"
                                label="Services"
                                open={mobileGroup === 'services'}
                                onToggle={() => toggleGroup('services')}
                            >
                                {serviceChildren.map((link) => (
                                    <li key={link.href}>
                                        <Link
                                            to={link.href}
                                            onClick={closeMobile}
                                            aria-current={
                                                link.href === activeHref
                                                    ? 'page'
                                                    : undefined
                                            }
                                            className={mobileChildLinkClass(
                                                link.href,
                                            )}
                                        >
                                            {link.label}
                                        </Link>
                                    </li>
                                ))}
                            </MobileDisclosure>

                            <MobileDisclosure
                                id="mobile-explore-menu"
                                label="Explore"
                                open={mobileGroup === 'explore'}
                                onToggle={() => toggleGroup('explore')}
                            >
                                {exploreLinks.map((link) => (
                                    <li key={link.href}>
                                        <Link
                                            to={link.href}
                                            onClick={closeMobile}
                                            aria-current={
                                                link.href === activeHref
                                                    ? 'page'
                                                    : undefined
                                            }
                                            className={mobileChildLinkClass(
                                                link.href,
                                            )}
                                        >
                                            {link.label}
                                        </Link>
                                    </li>
                                ))}
                            </MobileDisclosure>

                            <li>
                                <Link
                                    to="/#contact"
                                    onClick={closeMobile}
                                    aria-current={
                                        activeHref === '/#contact'
                                            ? 'page'
                                            : undefined
                                    }
                                    className={`${mobileItemClassName} ${
                                        activeHref === '/#contact'
                                            ? mobileSubItemActiveClassName
                                            : ''
                                    }`}
                                >
                                    Contact
                                </Link>
                            </li>
                        </ul>

                        {isAdmin && (
                            <div className="mt-1 border-t border-black/10 pt-2 dark:border-white/10">
                                <ul>
                                    <MobileDisclosure
                                        id="mobile-admin-menu"
                                        label="Admin"
                                        open={mobileGroup === 'admin'}
                                        onToggle={() => toggleGroup('admin')}
                                    >
                                        {adminLinksWithUnreadCount.map((link) => (
                                            <li key={link.href}>
                                                <NavLink
                                                    to={link.href}
                                                    onClick={closeMobile}
                                                    className={({ isActive }) =>
                                                        `${mobileSubItemClassName} ${
                                                            isActive
                                                                ? mobileSubItemActiveClassName
                                                                : ''
                                                        }`
                                                    }
                                                >
                                                    <span className="flex w-full items-center justify-between">
                                                        {link.label}
                                                        {link.badgeCount !== undefined &&
                                                            renderUnreadBadge(
                                                                link.badgeCount,
                                                                link.badgeLabel ??
                                                                    'notifications',
                                                            )}
                                                    </span>
                                                </NavLink>
                                            </li>
                                        ))}
                                    </MobileDisclosure>
                                </ul>
                            </div>
                        )}

                        <div className="mt-1 border-t border-black/10 pt-2 dark:border-white/10">
                            <ul>
                                <li>
                                    <Link
                                        to="/settings"
                                        onClick={closeMobile}
                                        aria-current={
                                            location.pathname === '/settings'
                                                ? 'page'
                                                : undefined
                                        }
                                        className={`${mobileItemClassName} ${
                                            location.pathname === '/settings'
                                                ? mobileSubItemActiveClassName
                                                : ''
                                        }`}
                                    >
                                        Settings
                                    </Link>
                                </li>
                            </ul>
                        </div>
                    </div>
                </div>
            </div>
        </nav>
    )
}

export default Navbar
