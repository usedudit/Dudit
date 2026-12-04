import type React from "react"
import type { Metadata, Viewport } from "next"
import { Plus_Jakarta_Sans, Libre_Barcode_128_Text } from "next/font/google"
import { headers } from "next/headers"
import "./globals.css"
import { SupabaseProvider } from "@/providers/supabase-provider"
import { QueryProvider } from "@/providers/query-provider"
import { getCurrentUser } from "@/lib/auth/server-user"
import { TransitionProvider } from "@/providers/transition-provider"
import { NotificationProvider } from "@/hooks/use-notification"
import { PreventSamePageNavigation } from "@/components/PreventSamePageNavigation"
import { PWAUpdatePrompt } from "@/components/pwa/PWAUpdatePrompt"
import { LegalConsentBanner } from "@/components/legal/LegalConsentBanner"
import { TimezoneProvider } from "@/lib/date"
import { ThemeProvider } from "@/components/theme-provider"
import { RouteAwareGlobalFeatures } from "@/providers/route-aware-global-features"
import { GlobalAnnouncementBanner } from "@/components/announcements/GlobalAnnouncementBanner"
import { getGlobalAnnouncementConfig } from "@/lib/services/system-settings.service"
import { PostHogProvider } from "@/providers/posthog-provider"
import { getBannedUserProfile, getCachedBanStatus } from "@/lib/auth/ban-check"
import BannedView from "@/components/admin/BannedView"
import { AuthHashErrorHandler } from "@/components/auth/AuthHashErrorHandler"

const plusJakartaSans = Plus_Jakarta_Sans({
    subsets: ["latin"],
    display: "swap",
    // The font is loaded on demand. Preloading it on every route was
    // generating warnings on routes whose first paint does not use it.
    preload: false,
    variable: "--font-sans",
})

const libreBarcode = Libre_Barcode_128_Text({
    weight: "400",
    subsets: ["latin"],
    display: "swap",
    // Barcode text is only needed by print/label views, never during the
    // initial render of the application shell.
    preload: false,
    variable: "--font-barcode",
})

export const viewport: Viewport = {
    themeColor: "#09211b",
    width: "device-width",
    initialScale: 1,
    colorScheme: "light",
}

export const metadata: Metadata = {
    metadataBase: new URL("https://dudit.com.br"),
    title: {
        default: "Dudit | Comprou, Vendeu, Resolveu!",
        template: "%s | Dudit",
    },
    description:
        "A Dudit é um marketplace com vitrine online e sistema de gestão para pequenos negócios. Compre perto de você ou venda com 0% de comissão.",
    authors: [{ name: "Dudit" }],
    creator: "Dudit",
    publisher: "Dudit",
    robots: {
        index: true,
        follow: true,
        googleBot: {
            index: true,
            follow: true,
            "max-video-preview": -1,
            "max-image-preview": "large",
            "max-snippet": -1,
        },
    },
    openGraph: {
        type: "website",
        locale: "pt_BR",
        url: "https://dudit.com.br",
        siteName: "Dudit",
        title: "Dudit | Comprou, Vendeu, Resolveu!",
        description:
            "A Dudit é um marketplace com vitrine online e sistema de gestão para pequenos negócios. Compre perto de você ou venda com 0% de comissão.",
        images: [
            {
                url: "https://dudit.com.br/og-image.png",
                width: 1200,
                height: 630,
                alt: "Dudit - Comprou, Vendeu, Resolveu!",
            },
        ],
    },
    twitter: {
        card: "summary_large_image",
        site: "@usedudit",
        creator: "@usedudit",
        title: "Dudit | Comprou, Vendeu, Resolveu!",
        description:
            "A Dudit é um marketplace com vitrine online e sistema de gestão para pequenos negócios. Compre perto de você ou venda com 0% de comissão.",
        images: ["https://dudit.com.br/og-image.png"],
    },
    verification: {
        google: "hXFfOouvlwKXKhn4_MYJofV6FPW6",
    },
    appleWebApp: {
        capable: true,
        statusBarStyle: "black-translucent",
        title: "Dudit",
    },
    formatDetection: {
        telephone: true,
        address: true,
        email: true,
    },
    icons: {
        icon: [
            { url: "/favicon.ico?v=3", sizes: "32x32" },
            { url: "/icons/icon-192x192.png?v=3", sizes: "192x192", type: "image/png" },
            { url: "/icons/icon-512x512.png?v=3", sizes: "512x512", type: "image/png" },
        ],
        apple: [{ url: "/icons/apple-touch-icon.png?v=3", sizes: "180x180" }],
    },
    manifest: "/manifest.webmanifest",
    other: {
        "mobile-web-app-capable": "yes",
        "msapplication-TileColor": "#09211b",
    },
}

export default async function RootLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const h = await headers()
    const isPublicPage = h.get("x-dudit-public-page") === "1"
    // Skip the server-side auth round-trip on public pages (institucional, ajuda,
    // auth, manutencao). The client-side SupabaseProvider will fetch the user
    // lazily if needed, saving ~50-150ms on these routes.
    // Run global announcement lookup in parallel with auth to avoid a waterfall.
    const [user, initialAnnouncement] = await Promise.all([
        isPublicPage ? Promise.resolve(null) : getCurrentUser(),
        getGlobalAnnouncementConfig(),
    ])
    // Use the tag-invalidated ban status cache (60s TTL, invalidated immediately
    // on admin ban/unban via `user-ban-${userId}`) so non-banned users skip a
    // direct `user_profiles` query on every layout render.
    const isBanned = user ? await getCachedBanStatus(user.id)() : false
    const bannedProfile = user && isBanned ? await getBannedUserProfile(user.id) : null

    if (bannedProfile && user) {
        return (
            <html lang="pt-BR" suppressHydrationWarning className={`${plusJakartaSans.variable} ${libreBarcode.variable}`}>
                <head>
                    <title>Conta Suspensa</title>
                    <meta name="robots" content="noindex, nofollow" />
                </head>
                <body className="font-sans overflow-x-clip">
                    <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
                        <PostHogProvider>
                            <SupabaseProvider initialUser={user} initialSessionData={null}>
                                <QueryProvider>
                                    <NotificationProvider>
                                        <BannedView profile={bannedProfile} user={user} />
                                    </NotificationProvider>
                                </QueryProvider>
                            </SupabaseProvider>
                        </PostHogProvider>
                    </ThemeProvider>
                </body>
            </html>
        )
    }

    return (
        <html lang="pt-BR" suppressHydrationWarning className={`${plusJakartaSans.variable} ${libreBarcode.variable}`}>
            <body className="font-sans overflow-x-clip">
                <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
                    <PostHogProvider>
                        <SupabaseProvider initialUser={user} initialSessionData={null}>
                            <AuthHashErrorHandler />
                            <QueryProvider>
                                <GlobalAnnouncementBanner initialAnnouncement={initialAnnouncement} />
                                <PreventSamePageNavigation />
                                <NotificationProvider>
                                    <RouteAwareGlobalFeatures>
                                        <TransitionProvider>
                                            <TimezoneProvider>
                                                {children}
                                            </TimezoneProvider>
                                        </TransitionProvider>
                                    </RouteAwareGlobalFeatures>
                                </NotificationProvider>
                                <PWAUpdatePrompt />
                                {/*
                                  Legal consent intentionally remains global. The
                                  server decides whether a newly published version
                                  still needs acceptance; this is not delegated to
                                  client-side storage.
                                */}
                                <LegalConsentBanner />
                            </QueryProvider>
                        </SupabaseProvider>
                    </PostHogProvider>
                </ThemeProvider>

                <script
                    async
                    src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8357337871781593"
                    crossOrigin="anonymous"
                />
            </body>
        </html>
    )
}
