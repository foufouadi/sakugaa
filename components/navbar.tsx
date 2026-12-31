"use client"

import { Bookmark, Menu, Plus, UserRound, X } from "lucide-react"
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { CONTAINER } from "@/components/card-grid"
import { HoverLink } from "@/components/hover-link"
import { PendingLabel } from "@/components/link-pending"
import { LogoMark } from "@/components/logo-mark"
import { Avatar } from "@/components/avatar"
import { useAccount } from "@/lib/account"
import { recordVisit } from "@/lib/nav-history"

const navLinks = [
    { name: "Home", href: "/" },
    { name: "For you", href: "/for-you" },
    { name: "Clips", href: "/animations" },
    { name: "Trending", href: "/trending" },
    { name: "Anime", href: "/anime" },
    { name: "Animators", href: "/artists" },
    { name: "Updates", href: "/updates" },
    { name: "About", href: "/about" },
]

/** Dans le menu du téléphone : les pages de clips l'une sous l'autre, les autres sur une seule ligne en bas. */
const CLIP_PAGES = 6
const other = "flex h-12 items-center text-base font-medium text-muted-foreground active:text-foreground aria-[current]:text-foreground"

/** « posting » : tout le monde peut poster un clip en ce moment. */
export function Navbar({ posting }: { posting: boolean }) {
    const pathname = usePathname()
    const account = useAccount()
    const [menuMounted, setMenuMounted] = useState(false)
    const [menuVisible, setMenuVisible] = useState(false)
    const [scrolled, setScrolled] = useState(false)

    const itemRefs = useRef<(HTMLAnchorElement | null)[]>([])
    const activePillRef = useRef<HTMLSpanElement>(null)
    const hoverPillRef = useRef<HTMLSpanElement>(null)
    const initializedRef = useRef(false)
    const menuTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

    const activeIndex = navLinks.findIndex((link) =>
        link.href === '/' ? pathname === '/' : pathname.startsWith(link.href)
    )

    useEffect(() => { recordVisit() }, [pathname])

    useEffect(() => () => clearTimeout(menuTimerRef.current), [])

    useEffect(() => {
        const onScroll = () => setScrolled(window.scrollY > 16)
        onScroll()
        window.addEventListener('scroll', onScroll, { passive: true })
        return () => window.removeEventListener('scroll', onScroll)
    }, [])

    const syncActivePill = useCallback((animate: boolean) => {
        const pill = activePillRef.current
        if (!pill) return
        const target = activeIndex >= 0 ? itemRefs.current[activeIndex] : null
        if (!target) {
            pill.style.opacity = '0'
            return
        }
        if (!animate) pill.style.transition = 'none'
        pill.style.opacity = '1'
        pill.style.width = `${target.offsetWidth}px`
        pill.style.transform = `translateX(${target.offsetLeft - 4}px)`
        if (!animate) {
            requestAnimationFrame(() => {
                if (activePillRef.current) activePillRef.current.style.transition = ''
            })
        }
    }, [activeIndex])

    useLayoutEffect(() => {
        syncActivePill(initializedRef.current)
        initializedRef.current = true
    }, [syncActivePill])

    // La place des noms change avec la fenêtre, mais aussi quand la police arrive après la page.
    useEffect(() => {
        const row = activePillRef.current?.parentElement
        if (!row) return
        let width = row.offsetWidth
        const observer = new ResizeObserver(() => {
            if (row.offsetWidth === width) return
            width = row.offsetWidth
            syncActivePill(false)
        })
        observer.observe(row)
        return () => observer.disconnect()
    }, [syncActivePill])

    const openMenu = () => {
        clearTimeout(menuTimerRef.current)
        setMenuMounted(true)
        requestAnimationFrame(() => requestAnimationFrame(() => setMenuVisible(true)))
    }

    const close = useCallback(() => {
        setMenuVisible(false)
        clearTimeout(menuTimerRef.current)
        menuTimerRef.current = setTimeout(() => setMenuMounted(false), 240)
    }, [])

    useEffect(() => {
        if (!menuMounted) return
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
        document.body.style.overflow = 'hidden'
        window.addEventListener('keydown', onKey)
        return () => {
            document.body.style.overflow = ''
            window.removeEventListener('keydown', onKey)
        }
    }, [menuMounted, close])

    const moveHoverPill = (index: number) => {
        const pill = hoverPillRef.current
        const target = itemRefs.current[index]
        if (!pill || !target) return
        pill.style.opacity = '1'
        pill.style.width = `${target.offsetWidth}px`
        pill.style.transform = `translateX(${target.offsetLeft - 4}px)`
    }

    const hideHoverPill = () => {
        if (hoverPillRef.current) hoverPillRef.current.style.opacity = '0'
    }

    return (
        <header>
            <nav
                aria-label="Main"
                className={`fixed top-0 left-0 right-0 z-[60] transition-[background-color,border-color,backdrop-filter] duration-300 ${
                    scrolled || menuVisible
                        ? 'bg-background/88 backdrop-blur-md border-b border-white/[0.06]'
                        : 'bg-transparent border-b border-transparent'
                }`}
            >
                <div className={`${CONTAINER} pt-4 pb-3 grid grid-cols-[auto_1fr] lg:grid-cols-[1fr_auto_1fr] items-center`}>
                    <Link href="/" prefetch={false} onClick={close} className="justify-self-start flex items-center gap-2.5 text-foreground transition-transform duration-200 active:scale-95">
                        <LogoMark className="h-[22px] w-auto shrink-0" />
                        <span className="text-xl font-bold tracking-[-0.04em]">
                            sakugaa
                        </span>
                    </Link>

                    <div
                        onPointerLeave={hideHoverPill}
                        className="relative hidden lg:flex justify-self-center items-center gap-1 p-1 rounded-full bg-surface-muted/95 border border-white/[0.08]"
                    >
                        <span
                            ref={hoverPillRef}
                            aria-hidden="true"
                            style={{ opacity: 0 }}
                            className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-full bg-white/[0.06] transition-[transform,width,opacity] duration-200 ease-out"
                        />
                        <span
                            ref={activePillRef}
                            aria-hidden="true"
                            style={{ opacity: 0 }}
                            className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-full bg-[#2C2C38] border border-white/20 shadow-[0_2px_12px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.16)] transition-[transform,width,opacity] duration-[380ms] ease-[cubic-bezier(0.32,0.72,0,1)]"
                        />
                        {navLinks.map((link, i) => {
                            const active = i === activeIndex
                            return (
                                <HoverLink
                                    key={link.name}
                                    ref={(el) => { itemRefs.current[i] = el }}
                                    href={link.href}
                                    aria-current={active ? 'page' : undefined}
                                    onPointerEnter={() => moveHoverPill(i)}
                                    className={`relative z-10 px-2 xl:px-4 py-1.5 rounded-full text-sm font-medium active:scale-95 transition-[transform,color] duration-200 ${
                                        active
                                            ? 'text-foreground font-semibold'
                                            : 'text-foreground/75 hover:text-foreground'
                                    }`}
                                >
                                    <PendingLabel>{link.name}</PendingLabel>
                                </HoverLink>
                            )
                        })}
                    </div>

                    <div className="justify-self-end flex items-center gap-2">
                        {posting && (
                            <Link
                                href="/posts/new"
                                prefetch={false}
                                onClick={close}
                                aria-label="Post a clip"
                                title="Post a clip"
                                aria-current={pathname === '/posts/new' ? 'page' : undefined}
                                className="btn-smooth hidden h-10 min-w-10 items-center justify-center gap-1.5 rounded-full bg-foreground text-sm font-semibold text-background hover:bg-white min-[22.5rem]:flex sm:px-4"
                            >
                                <Plus size={18} aria-hidden="true" /> <span className="hidden sm:inline">Post</span>
                            </Link>
                        )}
                        <Link
                            href="/favorites"
                            prefetch={false}
                            onClick={close}
                            aria-label="Favorites"
                            title="Favorites"
                            aria-current={pathname === '/favorites' ? 'page' : undefined}
                            className="btn-smooth w-10 h-10 flex items-center justify-center rounded-full bg-surface-muted border border-border text-foreground hover:border-white/35"
                        >
                            <Bookmark size={18} className={pathname === '/favorites' ? 'fill-current' : ''} aria-hidden="true" />
                        </Link>
                        <Link
                            href="/account"
                            prefetch={false}
                            onClick={close}
                            aria-label={account ? (account.unread ? `Account, ${account.unread} new` : 'Account') : 'Sign in'}
                            title={account ? 'Account' : 'Sign in'}
                            aria-current={pathname === '/account' ? 'page' : undefined}
                            className="btn-smooth w-10 h-10 flex items-center justify-center rounded-full bg-surface-muted border border-border relative text-foreground hover:border-white/35"
                        >
                            {Boolean(account?.unread) && <span aria-hidden="true" className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-background bg-rose-500" />}
                            {account ? <Avatar avatar={account.avatar} name={account.name} className="w-full h-full text-sm" /> : <UserRound size={18} aria-hidden="true" />}
                        </Link>
                        <button
                            type="button"
                            className="btn-smooth lg:hidden w-10 h-10 flex items-center justify-center rounded-full bg-surface-muted border border-border text-foreground"
                            onClick={() => (menuVisible ? close() : openMenu())}
                            aria-expanded={menuVisible}
                            aria-controls="mobile-menu"
                            aria-label={menuVisible ? "Close menu" : "Open menu"}
                        >
                            {menuVisible ? <X size={18} /> : <Menu size={18} />}
                        </button>
                    </div>
                </div>
            </nav>

            {menuMounted && (
                <>
                    <div
                        aria-hidden="true"
                        onClick={close}
                        className={`fixed inset-0 z-40 bg-black/55 backdrop-blur-xs lg:hidden transition-opacity duration-240 ${
                            menuVisible ? 'opacity-100' : 'opacity-0'
                        }`}
                    />
                    <div
                        id="mobile-menu"
                        className={`fixed top-0 left-0 right-0 z-50 lg:hidden bg-card border-b border-border rounded-b-3xl shadow-2xl max-h-dvh overflow-y-auto overscroll-contain pt-[5.25rem] pb-3 px-5 md:px-10 transition-[transform,opacity] duration-260 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                            menuVisible ? 'translate-y-0 opacity-100' : '-translate-y-4 opacity-0'
                        }`}
                    >
                        {navLinks.slice(0, CLIP_PAGES).map((link, i) => (
                            <Link
                                key={link.name}
                                href={link.href}
                                prefetch={false}
                                onClick={close}
                                aria-current={i === activeIndex ? 'page' : undefined}
                                className="flex h-12 items-center text-xl font-semibold tracking-tight text-foreground/70 active:text-foreground aria-[current]:text-foreground"
                            >
                                {link.name}
                            </Link>
                        ))}
                        <div className="mt-3 flex gap-7 border-t border-border pt-2">
                            {navLinks.slice(CLIP_PAGES).map((link, i) => (
                                <Link key={link.name} href={link.href} prefetch={false} onClick={close} aria-current={i + CLIP_PAGES === activeIndex ? 'page' : undefined} className={other}>{link.name}</Link>
                            ))}
                            {/* Sur les plus petits écrans, le bouton « + » du haut n'a pas la place. */}
                            {posting && <Link href="/posts/new" prefetch={false} onClick={close} className={`${other} min-[22.5rem]:hidden`}>Post a clip</Link>}
                        </div>
                    </div>
                </>
            )}
        </header>
    )
}
