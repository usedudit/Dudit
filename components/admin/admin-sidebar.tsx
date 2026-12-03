"use client"

import { useState, useEffect, useRef, useCallback } from "react"
import { usePathname } from "next/navigation"
import Link from "next/link"
import { cn } from "@/lib/utils"
import {
    XIcon,
    ChevronRightIcon,
    ChevronDownIcon,
    HomeIcon,
    ShieldIcon,
    ShoppingCartIcon,
    ReturnIcon,
    FileTextIcon,
    WrenchIcon,
    TagIcon,
    VideoIcon,
    MoneyIcon,
    UserIcon,
    MegaphoneIcon,
    FlagIcon,
    FileIcon,
    BriefcaseIcon,
    MotorbikeIcon,
    AnalyticsIcon,
    RepeatIcon,
    SettingsConfigIcon,
} from "@/lib/icons"
import * as TooltipPrimitive from "@radix-ui/react-tooltip"
import { useSidebarState } from "@/lib/hooks/use-sidebar-state"
import { motion } from "framer-motion"
import { createPortal } from "react-dom"
import { Drawer } from "vaul"

interface SubMenuItem {
    label: string
    href: string
}

interface NavItem {
    icon: any
    label: string
    href?: string
    submenu?: SubMenuItem[]
}

interface NavSection {
    title?: string
    items: NavItem[]
}

const navSections: NavSection[] = [
    {
        title: "Visão Geral",
        items: [
            {
                icon: HomeIcon,
                label: "Visão Geral",
                href: "/ddt-admin",
            },
            {
                icon: AnalyticsIcon,
                label: "Analytics",
                href: "/ddt-admin/analytics",
            },
        ],
    },
    {
        title: "Vendas & Operação",
        items: [
            {
                icon: ShoppingCartIcon,
                label: "Pedidos",
                href: "/ddt-admin/orders",
            },
            {
                icon: ReturnIcon,
                label: "Trocas e Devoluções",
                href: "/ddt-admin/returns",
            },
            {
                icon: FileTextIcon,
                label: "Orçamentos",
                href: "/ddt-admin/orcamentos",
            },
            {
                icon: WrenchIcon,
                label: "Ordens de Serviço",
                href: "/ddt-admin/ordens-de-servico",
            },
        ],
    },
    {
        title: "Marketing & Comunidade",
        items: [
            {
                icon: TagIcon,
                label: "Campanhas & Promoções",
                href: "/ddt-admin/promocoes",
            },
            {
                icon: VideoIcon,
                label: "Vídeos da Comunidade",
                href: "/ddt-admin/videos",
            },
            {
                icon: FileTextIcon,
                label: "Blog do Dino",
                href: "/ddt-admin/blog",
            },
            {
                icon: MegaphoneIcon,
                label: "Publicidade",
                href: "/ddt-admin/advertising",
            },
            {
                icon: MoneyIcon,
                label: "Indicações",
                href: "/ddt-admin/indicacoes",
            },
        ],
    },
    {
        title: "Ecossistema & Logística",
        items: [
            {
                icon: BriefcaseIcon,
                label: "Parceiros & Lojas",
                href: "/ddt-admin/partners",
            },
            {
                icon: MotorbikeIcon,
                label: "Entregadores",
                href: "/ddt-admin/entregadores",
            },
        ],
    },
    {
        title: "Financeiro & SaaS",
        items: [
            {
                icon: MoneyIcon,
                label: "Faturamento",
                href: "/ddt-admin/billing",
                submenu: [
                    { label: "Dashboard", href: "/ddt-admin/billing" },
                    { label: "Reembolsos", href: "/ddt-admin/billing/reembolsos" },
                ],
            },
            {
                icon: RepeatIcon,
                label: "Assinaturas & Planos",
                href: "/ddt-admin/subscriptions",
                submenu: [
                    { label: "Assinaturas SaaS (Lojas)", href: "/ddt-admin/subscriptions" },
                    { label: "Planos Recorrentes", href: "/ddt-admin/catalog/plans" },
                ],
            },
        ],
    },
    {
        title: "Segurança & Moderação",
        items: [
            {
                icon: ShieldIcon,
                label: "Moderação",
                href: "/ddt-admin/moderation",
            },
            {
                icon: FlagIcon,
                label: "Denúncias",
                href: "/ddt-admin/reports",
            },
            {
                icon: UserIcon,
                label: "Usuários / Punições",
                href: "/ddt-admin/users",
            },
            {
                icon: ShieldIcon,
                label: "Contas Excluídas",
                href: "/ddt-admin/compliance",
            },
            {
                icon: FileIcon,
                label: "Logs de Auditoria",
                href: "/ddt-admin/audit",
            },
        ],
    },
    {
        title: "Sistema",
        items: [
            {
                icon: SettingsConfigIcon,
                label: "Sistema & Manutenção",
                href: "/ddt-admin/system",
            },
        ],
    },
]

const allNavItems = navSections.flatMap((section) => section.items)

import { useSidebar } from "@/lib/sidebar-context"
import { getAdminSidebarBadgesAction } from "@/app/actions/admin/badges"

interface AdminSidebarProps {
    initialExpanded?: boolean
}

export function AdminSidebar({ initialExpanded = true }: AdminSidebarProps) {
    const pathname = usePathname()
    const fallbackSidebar = useSidebarState(initialExpanded)

    let sidebarContext: ReturnType<typeof useSidebar> | null = null
    try {
        sidebarContext = useSidebar()
    } catch {
        // Outside SidebarProvider
    }

    const isExpanded = sidebarContext ? sidebarContext.isExpanded : fallbackSidebar.isExpanded
    const toggleSidebar = sidebarContext ? sidebarContext.toggleSidebar : fallbackSidebar.toggleSidebar
    const isCollapsed = !isExpanded

    const isMobileOpen = sidebarContext ? sidebarContext.isMobileOpen : false
    const setIsMobileOpen = sidebarContext ? sidebarContext.setIsMobileOpen : () => { }

    const [isMounted, setIsMounted] = useState(false)
    const [openSubmenu, setOpenSubmenu] = useState<string | null>(null)
    const [badges, setBadges] = useState<{ moderation: number; reports: number; returns: number }>({
        moderation: 0,
        reports: 0,
        returns: 0,
    })

    // Controle de Hover com Delay
    const [hoveredItem, setHoveredItem] = useState<string | null>(null)
    const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null)

    const sidebarRef = useRef<HTMLDivElement>(null)

    const isActivePath = useCallback((href: string) => {
        if (href === "/ddt-admin") {
            return pathname === href
        }
        return pathname === href || pathname?.startsWith(href + "/")
    }, [pathname])

    useEffect(() => {
        setIsMounted(true)
    }, [])

    useEffect(() => {
        let isCancelled = false
        getAdminSidebarBadgesAction().then((res) => {
            if (!isCancelled && res) setBadges(res)
        }).catch(() => { })
        return () => { isCancelled = true }
    }, [pathname])

    const getItemBadge = useCallback((href?: string) => {
        if (!href) return null
        if (href === "/ddt-admin/moderation" && badges.moderation > 0) return badges.moderation
        if (href === "/ddt-admin/reports" && badges.reports > 0) return badges.reports
        if (href === "/ddt-admin/returns" && badges.returns > 0) return badges.returns
        return null
    }, [badges])

    useEffect(() => {
        if (isCollapsed) return

        const activeItem = allNavItems.find((item) =>
            item.submenu?.some((sub) => isActivePath(sub.href)),
        )
        if (activeItem && openSubmenu !== activeItem.label) {
            setOpenSubmenu(activeItem.label)
        }
    }, [pathname, isCollapsed, isActivePath])

    useEffect(() => {
        if (isCollapsed) {
            setOpenSubmenu(null)
            setHoveredItem(null)
        }
    }, [isCollapsed])

    const toggleSubmenu = (label: string) => {
        setOpenSubmenu((prev) => (prev === label ? null : label))
    }

    const [hoverTop, setHoverTop] = useState<number>(0)

    // Lógica de Hover com Delay
    const handleMouseEnter = (label: string, e?: React.MouseEvent) => {
        if (!isCollapsed) return
        if (hoverTimeoutRef.current) {
            clearTimeout(hoverTimeoutRef.current)
            hoverTimeoutRef.current = null
        }
        if (e) {
            const rect = e.currentTarget.getBoundingClientRect()
            setHoverTop(rect.top)
        }
        setHoveredItem(label)
    }

    const handleMouseLeave = () => {
        if (!isCollapsed) return
        hoverTimeoutRef.current = setTimeout(() => {
            setHoveredItem(null)
        }, 150) // 150ms de tolerância
    }

    if (!isMounted) return null

    // Cores Forçadas do Dark Mode
    const activeClasses = "bg-brand-green/10 text-brand-green font-medium"
    const inactiveClasses = "text-brand-inactive-text hover:text-white hover:bg-white/5"

    return (
        <TooltipPrimitive.Provider delayDuration={0}>
            {/* DESKTOP SIDEBAR */}
            <div
                ref={sidebarRef}
                className={cn(
                    "hidden md:flex flex-col h-screen max-h-screen border-r shrink-0 sticky top-0 z-40 select-none",
                    "bg-brand-dark dark:bg-dark-background border-dark-border",
                    "transition-[width] duration-300 ease-in-out",
                    isCollapsed ? "md:w-[68px]" : "md:w-64",
                )}
            >
                <div className="h-[65px] flex items-center px-3 overflow-hidden shrink-0 relative transition-all duration-300">
                    <Link href="/" prefetch={false} className="flex items-center gap-3 w-full h-full relative">
                        <div className="flex items-center justify-center shrink-0 w-[44px]">
                            <img
                                src="/images/Icon.png"
                                alt="Dudit Icon"
                                className="h-8 w-auto object-contain transition-all duration-300"
                            />
                        </div>
                        <div
                            className={cn(
                                "transition-all duration-300 ease-in-out overflow-hidden flex items-center",
                                isCollapsed ? "max-w-0 opacity-0" : "max-w-[150px] opacity-100"
                            )}
                        >
                            <img
                                src="/images/Logo.png"
                                alt="Dudit Logo"
                                className="h-7 w-auto object-contain"
                            />
                        </div>
                    </Link>
                </div>

                <div className="px-3 mb-2">
                    <div className="h-px w-full bg-dark-border" />
                </div>

                <button
                    onClick={toggleSidebar}
                    className={cn(
                        "hidden md:flex items-center justify-center absolute -right-3 top-8 z-50 w-6 h-6",
                        "bg-dark-surface border border-dark-border rounded-full shadow-sm hover:bg-dark-border",
                        "transition-transform duration-300",
                    )}
                >
                    <ChevronRightIcon
                        className={cn("w-3 h-3 transition-transform duration-300 text-gray-400", isCollapsed ? "rotate-0" : "rotate-180")}
                    />
                </button>

                <nav
                    className="flex-1 min-h-0 py-2 px-3 pb-10 overflow-y-auto no-scrollbar scrollbar-hide select-none"
                    style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
                >
                    <div className="space-y-4">
                        {navSections.map((section, sIndex) => {
                            return (
                                <div key={section.title || sIndex} className="space-y-1">
                                    {!isCollapsed && section.title && (
                                        <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400 dark:text-neutral-500 select-none">
                                            {section.title}
                                        </div>
                                    )}
                                    {isCollapsed && sIndex > 0 && (
                                        <div className="my-2 mx-2 border-t border-dark-border/40" />
                                    )}
                                    <ul className="space-y-1">
                                        {section.items.map((item) => {
                                            const Icon = item.icon
                                            const hasSubmenu = item.submenu && item.submenu.length > 0
                                            const isMenuExpanded = openSubmenu === item.label

                                            const isDirectActive = item.href ? isActivePath(item.href) : false
                                            const isSubActive = hasSubmenu && item.submenu?.some((sub) => isActivePath(sub.href))
                                            const isActiveGroup = isDirectActive || isSubActive
                                            const badge = getItemBadge(item.href)

                                            return (
                                                <li
                                                    key={item.label}
                                                    className="relative group w-full"
                                                    onMouseEnter={(e) => handleMouseEnter(item.label, e)}
                                                    onMouseLeave={handleMouseLeave}
                                                >
                                                    <div className="w-full">
                                                        <button
                                                            onClick={(e) => {
                                                                if (!isCollapsed && hasSubmenu) {
                                                                    toggleSubmenu(item.label)
                                                                }
                                                            }}
                                                            className={cn(
                                                                "flex items-center rounded-lg transition-colors duration-200 group relative min-h-[44px] w-full justify-start",
                                                                isActiveGroup ? activeClasses : inactiveClasses
                                                            )}
                                                        >
                                                            {item.href && !hasSubmenu ? (
                                                                <Link href={item.href} prefetch={false} className="absolute inset-0 z-10" />
                                                            ) : null}

                                                            <div className="w-[44px] h-[44px] flex items-center justify-center shrink-0 relative">
                                                                <Icon
                                                                    className={cn(
                                                                        "w-[20px] h-[20px] transition-colors",
                                                                        isActiveGroup ? "text-brand-green" : "text-current"
                                                                    )}
                                                                />
                                                                {badge && isCollapsed && (
                                                                    <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-brand-red ring-2 ring-dark-surface" />
                                                                )}
                                                            </div>

                                                            <span
                                                                className={cn(
                                                                    "text-[14px] font-medium whitespace-nowrap overflow-hidden transition-all duration-300 ease-in-out origin-left flex-1 text-left",
                                                                    isCollapsed
                                                                        ? "max-w-0 opacity-0 translate-x-[-10px]"
                                                                        : "max-w-[150px] opacity-100 translate-x-0",
                                                                )}
                                                            >
                                                                {item.label}
                                                            </span>

                                                            {badge && !isCollapsed && (
                                                                <span className="mr-2 px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-brand-red text-white leading-none">
                                                                    {badge}
                                                                </span>
                                                            )}

                                                            {hasSubmenu && !isCollapsed && (
                                                                <ChevronDownIcon
                                                                    className={cn(
                                                                        "w-4 h-4 mr-2 transition-transform duration-200 opacity-60",
                                                                        isMenuExpanded ? "rotate-180" : "rotate-0",
                                                                    )}
                                                                />
                                                            )}
                                                        </button>

                                                        {/* SUBMENU - MODO EXPANDIDO */}
                                                        {hasSubmenu && !isCollapsed && (
                                                            <div
                                                                className={cn(
                                                                    "overflow-hidden transition-all duration-300 ease-in-out",
                                                                    isMenuExpanded ? "max-h-[500px] opacity-100 mt-1" : "max-h-0 opacity-0",
                                                                )}
                                                            >
                                                                <div className="relative ml-[22px]">
                                                                    <ul className="space-y-1">
                                                                        {item.submenu!.map((subItem, index) => {
                                                                            const isActive = isActivePath(subItem.href)
                                                                            const isLast = index === item.submenu!.length - 1

                                                                            return (
                                                                                <li key={subItem.href} className="relative pl-6">
                                                                                    <div className="absolute left-0 top-0 bottom-0 w-6 pointer-events-none">
                                                                                        <div
                                                                                            className={cn(
                                                                                                "absolute left-0 top-0 w-[12px] h-[calc(50%)]",
                                                                                                "border-l border-b border-white/10 border-dark-border",
                                                                                                "rounded-bl-[8px]",
                                                                                            )}
                                                                                        />
                                                                                        {!isLast && (
                                                                                            <div
                                                                                                className={cn(
                                                                                                    "absolute left-0 top-[50%] bottom-[-4px] w-0",
                                                                                                    "border-l border-dark-border",
                                                                                                )}
                                                                                            />
                                                                                        )}
                                                                                    </div>

                                                                                    <Link
                                                                                        href={subItem.href}
                                                                                        prefetch={false}
                                                                                        className={cn(
                                                                                            "flex items-center px-3 py-2 rounded-lg text-sm transition-colors duration-200 relative z-10",
                                                                                            isActive ? activeClasses : inactiveClasses
                                                                                        )}
                                                                                    >
                                                                                        {subItem.label}
                                                                                    </Link>
                                                                                </li>
                                                                            )
                                                                        })}
                                                                    </ul>
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                </li>
                                            )
                                        })}
                                    </ul>
                                </div>
                            )
                        })}
                    </div>
                </nav>
            </div>

            {/* MOBILE BOTTOM SHEET (VAUL) */}
            <Drawer.Root open={isMobileOpen} onOpenChange={setIsMobileOpen}>
                <Drawer.Portal>
                    <Drawer.Overlay className="fixed inset-0 bg-black/40 z-50" />
                    <Drawer.Content className="bg-brand-dark dark:bg-dark-background border-t border-dark-border flex flex-col rounded-t-[20px] h-[85vh] fixed bottom-0 left-0 right-0 z-[60] outline-none">
                        <div className="mx-auto w-12 h-1.5 shrink-0 rounded-full bg-dark-border mt-3 mb-2" />

                        <div className="px-4 py-2 flex items-center justify-between shrink-0">
                            <Link
                                href="/ddt-admin"
                                prefetch={false}
                                onClick={() => setIsMobileOpen(false)}
                                className="flex items-center gap-3 group"
                            >
                                <div className="flex items-center justify-center shrink-0 w-[36px]">
                                    <img
                                        src="/images/Icon.png"
                                        alt="Dudit"
                                        className="h-7 w-auto object-contain transition-transform group-hover:scale-105"
                                    />
                                </div>
                                <img
                                    src="/images/Logo.png"
                                    alt="Dudit Logo"
                                    className="h-6 w-auto object-contain"
                                />
                            </Link>

                            <button
                                type="button"
                                onClick={() => setIsMobileOpen(false)}
                                className="p-1.5 rounded-lg text-brand-inactive-text hover:text-white hover:bg-white/10 transition-colors"
                            >
                                <XIcon className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="px-4 my-1 shrink-0">
                            <div className="h-px w-full bg-dark-border" />
                        </div>

                        <div className="p-4 pt-1 flex-1 overflow-y-auto no-scrollbar">
                            <nav className="flex flex-col gap-3">
                                {navSections.map((section, sIndex) => (
                                    <div key={section.title || sIndex} className="flex flex-col gap-1">
                                        {section.title && (
                                            <div className="px-3 pt-2 pb-0.5 text-[11px] font-bold uppercase tracking-wider text-neutral-400 dark:text-neutral-500 select-none">
                                                {section.title}
                                            </div>
                                        )}
                                        {section.items.map((item) => {
                                            const Icon = item.icon
                                            const hasSubmenu = item.submenu && item.submenu.length > 0
                                            const isMenuExpanded = openSubmenu === item.label
                                            const isActive = item.href ? isActivePath(item.href) : (hasSubmenu && item.submenu?.some((sub) => isActivePath(sub.href)))
                                            const badge = getItemBadge(item.href)

                                            return (
                                                <div key={item.label} className="flex flex-col">
                                                    {item.href && !hasSubmenu ? (
                                                        <Link
                                                            href={item.href}
                                                            prefetch={false}
                                                            className={cn(
                                                                "flex items-center gap-3 p-3 rounded-xl transition-colors relative",
                                                                isActive ? activeClasses : inactiveClasses
                                                            )}
                                                            onClick={() => setIsMobileOpen(false)}
                                                        >
                                                            <Icon size={20} className={isActive ? "text-brand-green" : ""} />
                                                            <span className="text-[15px] font-medium flex-1 text-left">{item.label}</span>
                                                            {badge && (
                                                                <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-brand-red text-white leading-none">
                                                                    {badge}
                                                                </span>
                                                            )}
                                                        </Link>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            onClick={() => hasSubmenu ? toggleSubmenu(item.label) : null}
                                                            className={cn(
                                                                "flex items-center gap-3 p-3 rounded-xl transition-colors relative",
                                                                isActive ? activeClasses : inactiveClasses
                                                            )}
                                                        >
                                                            <Icon size={20} className={isActive ? "text-brand-green" : ""} />
                                                            <span className="text-[15px] font-medium flex-1 text-left">{item.label}</span>
                                                            {badge && (
                                                                <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-brand-red text-white leading-none mr-2">
                                                                    {badge}
                                                                </span>
                                                            )}
                                                            {hasSubmenu && (
                                                                <ChevronDownIcon className={cn("w-4 h-4 opacity-50 transition-transform", isMenuExpanded ? "rotate-180" : "")} />
                                                            )}
                                                        </button>
                                                    )}

                                                    {hasSubmenu && isMenuExpanded && (
                                                        <div className="flex flex-col gap-1 pl-11 pr-3 pb-2">
                                                            {item.submenu!.map((sub) => (
                                                                <Link
                                                                    key={sub.href}
                                                                    href={sub.href}
                                                                    prefetch={false}
                                                                    className={cn(
                                                                        "py-2 px-3 rounded-lg text-sm transition-colors",
                                                                        isActivePath(sub.href) ? activeClasses : inactiveClasses
                                                                    )}
                                                                    onClick={() => setIsMobileOpen(false)}
                                                                >
                                                                    {sub.label}
                                                                </Link>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            )
                                        })}
                                    </div>
                                ))}
                            </nav>
                        </div>
                    </Drawer.Content>
                </Drawer.Portal>
            </Drawer.Root>
            {isMounted && isCollapsed && hoveredItem && typeof document !== "undefined" && (() => {
                const hoveredNav = allNavItems.find((i) => i.label === hoveredItem)
                if (!hoveredNav) return null
                const hasSubmenu = Boolean(hoveredNav.submenu && hoveredNav.submenu.length > 0)
                const badge = getItemBadge(hoveredNav.href)
                const cardHeight = hasSubmenu ? 220 : 90

                return createPortal(
                    <div
                        style={{
                            position: "fixed",
                            top: Math.max(12, Math.min(typeof window !== "undefined" ? window.innerHeight - cardHeight : 500, hoverTop)),
                            left: 76,
                            zIndex: 9999,
                        }}
                        onMouseEnter={() => {
                            if (hoverTimeoutRef.current) {
                                clearTimeout(hoverTimeoutRef.current)
                                hoverTimeoutRef.current = null
                            }
                        }}
                        onMouseLeave={handleMouseLeave}
                    >
                        <motion.div
                            initial={{ opacity: 0, x: 10, scale: 0.95 }}
                            animate={{ opacity: 1, x: 0, scale: 1 }}
                            exit={{ opacity: 0, x: 5, scale: 0.95 }}
                            transition={{ duration: 0.15, ease: "easeOut" }}
                            className="bg-dark-surface border border-dark-border rounded-xl shadow-2xl min-w-[200px] overflow-hidden"
                        >
                            <div className="px-4 py-3 border-b border-dark-border bg-dark-surface/50 flex items-center justify-between">
                                <span className="text-sm font-bold text-white block">{hoveredNav.label}</span>
                                {badge ? (
                                    <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-brand-red text-white leading-none">
                                        {badge}
                                    </span>
                                ) : null}
                            </div>

                            <div className="py-1 bg-dark-background">
                                {hasSubmenu ? (
                                    hoveredNav.submenu!.map((subItem) => {
                                        const isActive = isActivePath(subItem.href)
                                        return (
                                            <Link
                                                key={subItem.href}
                                                href={subItem.href}
                                                prefetch={false}
                                                className="w-full text-left px-4 py-2.5 text-sm text-brand-inactive-text hover:text-white hover:bg-white/5 transition-colors flex items-center justify-between group/sub"
                                                onClick={() => setHoveredItem(null)}
                                            >
                                                <span className={isActive ? "text-brand-green font-medium" : ""}>
                                                    {subItem.label}
                                                </span>
                                            </Link>
                                        )
                                    })
                                ) : hoveredNav.href ? (
                                    <Link
                                        href={hoveredNav.href}
                                        prefetch={false}
                                        className="block p-2 hover:bg-white/5 transition-colors"
                                        onClick={() => setHoveredItem(null)}
                                    >
                                        <div className="text-xs text-brand-inactive-text px-2 pb-1">Navegar para {hoveredNav.label}</div>
                                    </Link>
                                ) : (
                                    <div className="p-2">
                                        <div className="text-xs text-brand-inactive-text px-2 pb-1">Navegar para {hoveredNav.label}</div>
                                    </div>
                                )}
                            </div>
                        </motion.div>
                    </div>,
                    document.body
                )
            })()}
        </TooltipPrimitive.Provider>
    )
}
