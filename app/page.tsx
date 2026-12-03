import MarketplaceHome from "@/components/marketplace/MarketplaceHomepage"
import { HeroBanner } from "@/components/marketplace/shared-components"
import { getHomeSections, type HomeSection } from "@/app/actions/marketplace/discover"
import { resolveCityAndStateFromSlug } from "@/app/actions/marketplace/products"
import { getCurrentUser } from "@/lib/auth/authorization"
import { getMarketplaceHomeSessionData } from "@/lib/data/user"
import { MarketplaceHeader } from "@/components/marketplace/MarketplaceHeader"
import MarketplaceFooter from "@/components/marketplace/MarketplaceFooter"
import { Suspense } from "react"
import type { Metadata } from "next"
import { getSponsoredAdsForSlot } from "@/app/actions/marketplace/ads"
import type { SponsoredAd } from "@/lib/ads/types"
import { cookies } from "next/headers"
import { ESTADO_MAP } from "@/components/marketplace/explorar-constants"
import { safeJsonLdStringify } from "@/lib/utils/safe-json-ld"
import { absoluteAsset } from "@/lib/assets/static-assets"

const homeJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
        {
            "@type": "Organization",
            "@id": "https://dudit.com.br/#organization",
            name: "Dudit",
            url: "https://dudit.com.br",
            logo: absoluteAsset("/images/Icon.png"),
            description: "A Dudit é um marketplace com vitrine online e sistema de gestão para pequenos negócios.",
            areaServed: {
                "@type": "Country",
                name: "Brasil",
            },
            sameAs: [
                "https://instagram.com/usedudit",
                "https://x.com/usedudit",
            ],
            contactPoint: {
                "@type": "ContactPoint",
                contactType: "customer support",
                email: "contato@dudit.com.br",
                url: "https://dudit.com.br/institucional/contato",
                availableLanguage: ["Portuguese"],
            },
        },
        {
            "@type": "WebSite",
            "@id": "https://dudit.com.br/#website",
            url: "https://dudit.com.br",
            name: "Dudit",
            description: "A Dudit é um marketplace com vitrine online e sistema de gestão para pequenos negócios.",
            publisher: {
                "@id": "https://dudit.com.br/#organization",
            },
            inLanguage: "pt-BR",
            potentialAction: {
                "@type": "SearchAction",
                target: {
                    "@type": "EntryPoint",
                    urlTemplate: "https://dudit.com.br/explorar?q={search_term_string}",
                },
                "query-input": "required name=search_term_string",
            },
        },
    ],
}

export const metadata: Metadata = {
    title: {
        absolute: "Dudit | Comprou, Vendeu, Resolveu!",
    },
    description: "Encontre lojas, produtos e serviços perto de você ou com entrega para todo o Brasil. Veja o que tem na sua cidade e fale direto com quem vende.",
    openGraph: {
        title: "Dudit | Comprou, Vendeu, Resolveu!",
        description: "Encontre lojas, produtos e serviços perto de você ou com entrega para todo o Brasil. Veja o que tem na sua cidade e fale direto com quem vende.",
        url: "https://dudit.com.br",
        siteName: "Dudit",
        images: [
            {
                url: "https://dudit.com.br/og-image.png",
                width: 1200,
                height: 630,
                alt: "Dudit - Comprou, Vendeu, Resolveu!",
            },
        ],
        locale: "pt_BR",
        type: "website",
    },
    twitter: {
        card: "summary_large_image",
        site: "@usedudit",
        creator: "@usedudit",
        title: "Dudit | Comprou, Vendeu, Resolveu!",
        description: "Encontre lojas, produtos e serviços perto de você ou com entrega para todo o Brasil. Veja o que tem na sua cidade e fale direto com quem vende.",
        images: ["https://dudit.com.br/og-image.png"],
    },
    alternates: {
        canonical: "https://dudit.com.br",
        languages: {
            "pt-BR": "https://dudit.com.br",
        },
    },
}

async function ProductFeedWrapper({ user, userProfile, cartCount, citySlug, cityName, savedCitySlug, cookieCoords }: any) {
    let sections: HomeSection[] = []
    let homeAds: SponsoredAd[] = []
    let displayCityName: string | null = cityName

    if (cityName && citySlug) {
        const state = citySlug.split("-").pop()?.toUpperCase() || ""
        const isCountryScope = citySlug === "brasil" || cityName === "Brasil"
        const isStateScope = citySlug.startsWith("estado-")

        const matchesSavedAddress = Boolean(savedCitySlug && savedCitySlug === citySlug)
        const scope = isCountryScope ? "country" : (isStateScope ? "state" : "city")

        const coords = scope === "city"
            ? (matchesSavedAddress && userProfile?.latitude && userProfile?.longitude
                ? { lat: Number(userProfile.latitude), lng: Number(userProfile.longitude) }
                : (cookieCoords || null))
            : null

        // Scope display values
        const ctxCity = scope === "country" ? "Brasil" : cityName
        const ctxState = scope === "country" ? "BR" : (isStateScope ? citySlug.replace("estado-", "").toUpperCase() : state)
        const ctxStateOnly = isStateScope

        const ctxCitySlug = scope === "country" ? "brasil" : citySlug

        displayCityName = ctxCity

        const [sectionsResult, adsResult] = await Promise.all([
            getHomeSections({
                city: ctxCity,
                state: ctxState,
                stateOnly: ctxStateOnly,
                citySlug: ctxCitySlug,
                coords,
                userId: user?.id ?? null,
                scope,
            }),
            getSponsoredAdsForSlot("home", {
                lat: coords?.lat ?? null,
                lng: coords?.lng ?? null,
                citySlug: ctxCitySlug,
                city: ctxCity,
                state: ctxState,
            }),
        ])

        sections = sectionsResult
        homeAds = adsResult
    }

    return (
        <MarketplaceHome
            sections={sections}
            user={user}
            userProfile={userProfile}
            cartCount={cartCount}
            selectedCitySlug={citySlug}
            selectedCityName={displayCityName}
            hideHeaderAndFooter={true}
            homeAds={homeAds}
        />
    )
}

function HomeFeedSkeleton({ exploreHref }: { exploreHref: string }) {
    return (
        <div className="w-full min-h-screen bg-white flex-grow dark:bg-dark-surface pb-28 lg:pb-12">
            <HeroBanner href={exploreHref} />
            <div className="mx-auto max-w-[1400px] px-4 xl:px-0 space-y-10 pb-12">
                <div className="space-y-4">
                    <div className="h-6 w-48 bg-gray-200 rounded animate-pulse dark:bg-dark-border" />
                    <div className="flex gap-4 overflow-hidden">
                        {[1, 2, 3, 4, 5, 6].map((i) => (
                            <div key={i} className="w-[150px] md:w-[230px] shrink-0 space-y-3">
                                <div className="w-full aspect-square bg-gray-100 rounded-2xl animate-pulse dark:bg-dark-border/50" />
                                <div className="h-4 bg-gray-100 rounded w-3/4 animate-pulse dark:bg-dark-border/50" />
                                <div className="h-4 bg-gray-100 rounded w-1/2 animate-pulse dark:bg-dark-border/50" />
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    )
}

export default async function HomePage() {
    // Fetches required for the header
    const user = await getCurrentUser()

    const sessionDataPromise = user
        ? getMarketplaceHomeSessionData(user.id)
        : Promise.resolve(null)

    const sessionData = await sessionDataPromise
    const dbProfile = sessionData?.profile

    // Resolve city selection:
    // 1. Explicit city cookie (user selected a city, state, Brasil, or used current location) takes priority.
    // 2. For authenticated users without an explicit override cookie, use their default address.
    // 3. Fallback to Brasil (country scope).
    let citySlug: string | null = null
    let cityName: string | null = null

    const cookieStore = await cookies()
    const rawCookieCity = cookieStore.get("dudit_city")?.value
    const cookieCity = rawCookieCity ? decodeURIComponent(rawCookieCity).trim().toLowerCase() : null

    const rawCookieCoords = cookieStore.get("dudit_coords")?.value
    let cookieCoords: { lat: number; lng: number } | null = null
    if (rawCookieCoords) {
        const [latStr, lngStr] = decodeURIComponent(rawCookieCoords).split(",")
        const lat = Number(latStr)
        const lng = Number(lngStr)
        if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
            cookieCoords = { lat, lng }
        }
    }

    if (cookieCity === "brasil") {
        citySlug = "brasil"
        cityName = "Brasil"
    } else if (cookieCity?.startsWith("estado-")) {
        const uf = cookieCity.replace("estado-", "").toLowerCase()
        citySlug = cookieCity
        cityName = ESTADO_MAP[uf] || `Estado de ${uf.toUpperCase()}`
    } else if (cookieCity) {
        const resolved = await resolveCityAndStateFromSlug(cookieCity)
        if (resolved) {
            citySlug = cookieCity
            cityName = resolved.city
        }
    }

    const savedCitySlug = dbProfile?.city && dbProfile?.state
        ? `${dbProfile.city
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/(^-|-$)/g, "")}-${dbProfile.state.toLowerCase()}`
        : null

    if ((!citySlug || !cityName) && dbProfile?.city && dbProfile?.state && savedCitySlug) {
        cityName = dbProfile.city
        citySlug = savedCitySlug
    }

    if (!citySlug || !cityName) {
        citySlug = "brasil"
        cityName = "Brasil"
    }

    const isCountry = citySlug === "brasil" || cityName === "Brasil"
    const isState = citySlug.startsWith("estado-")
    const isCity = !isCountry && !isState

    const resolvedHeaderAddress = isCountry
        ? "Brasil"
        : (isState
            ? cityName
            : `${cityName} - ${citySlug.split("-").pop()?.toUpperCase()}`)

    const resolvedHeaderState = isCountry
        ? "BR"
        : (isState
            ? citySlug.replace("estado-", "").toUpperCase()
            : citySlug.split("-").pop()?.toUpperCase() || dbProfile?.state || null)

    const effectiveLat = isCity
        ? ((savedCitySlug && savedCitySlug === citySlug && dbProfile?.latitude != null) ? dbProfile.latitude : (cookieCoords?.lat ?? null))
        : null
    const effectiveLng = isCity
        ? ((savedCitySlug && savedCitySlug === citySlug && dbProfile?.longitude != null) ? dbProfile.longitude : (cookieCoords?.lng ?? null))
        : null

    const userProfile = dbProfile
        ? {
            full_name: dbProfile.full_name,
            latitude: effectiveLat,
            longitude: effectiveLng,
            address: resolvedHeaderAddress,
            city: isCountry ? "Brasil" : (cityName || dbProfile.city || null),
            state: resolvedHeaderState,
        }
        : {
            full_name: null,
            latitude: effectiveLat,
            longitude: effectiveLng,
            address: resolvedHeaderAddress,
            city: isCountry ? "Brasil" : cityName,
            state: resolvedHeaderState,
        }

    const cartCount = sessionData?.cartCount || 0
    const exploreHref = isCountry
        ? "/explorar/brasil"
        : `/explorar/${citySlug}`

    return (
        <div className="bg-white min-h-screen font-sans text-brand-dark flex flex-col pt-[80px] lg:pt-[108px] dark:bg-dark-background dark:text-dark-heading overflow-x-clip">
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(homeJsonLd) }}
            />
            <MarketplaceHeader currentView="home" userProfile={userProfile} cartCount={cartCount} />

            <main className="flex-grow flex flex-col">
                <h1 className="sr-only">
                    Dudit — Encontre lojas, produtos e serviços perto de você ou com entrega para todo o Brasil
                </h1>
                <Suspense fallback={<HomeFeedSkeleton exploreHref={exploreHref} />}>
                    <ProductFeedWrapper
                        user={user}
                        userProfile={userProfile}
                        cartCount={cartCount}
                        citySlug={citySlug}
                        cityName={cityName}
                        savedCitySlug={savedCitySlug}
                        cookieCoords={cookieCoords}
                    />
                </Suspense>
            </main>

            <MarketplaceFooter />
        </div>
    )
}
