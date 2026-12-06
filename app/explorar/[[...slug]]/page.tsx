import { Suspense } from "react"
import { safeJsonLdStringify } from "@/lib/utils/safe-json-ld"
import { ExplorarPageClient } from "@/components/marketplace/ExplorarPageClient"
import { getCachedExploreCategories, getCachedExploreProducts, resolveCityAndStateFromSlug } from "@/app/actions/marketplace/products"
import { resolveCityCoordsFromSlug } from "@/app/actions/marketplace/search"
import { getCommunityVideos } from "@/app/actions/marketplace/community-videos"
import type { Metadata } from "next"
import { getCurrentUser } from "@/lib/auth/authorization"
import { parseMarketplaceType } from "@/lib/types/marketplace"
import { getMarketplaceHomeSessionData } from "@/lib/data/user"
import { traceRequestPhase } from "@/lib/observability/request-trace"
import { MarketplaceHeader } from "@/components/marketplace/MarketplaceHeader"
import MarketplaceFooter from "@/components/marketplace/MarketplaceFooter"
import { enrichMarketplaceDistance } from "@/lib/services/location.service"
import { getSponsoredAdsForSlot } from "@/app/actions/marketplace/ads"
import type { SponsoredAd } from "@/lib/ads/types"
import ThreeDotsLoader from "@/components/reusable/ThreeDotsLoader"
import { cookies } from "next/headers"
import { FALLBACK_CATEGORIES, ESTADO_MAP, CATEGORY_SLUG_MAP } from "@/components/marketplace/explorar-constants"
import { matchesShippingFilter } from "@/components/marketplace/explorar-filters"
import { FormSection } from "@/components/reusable/FormSection"
import { ListItem } from "@/components/reusable/ListItem"
import { notFound } from "next/navigation"
import { isValidCitySlug } from "@/lib/validation/city"
import { IntentPrefetchLink } from "@/components/navigation/IntentPrefetchLink"
import Link from "next/link"
import { Button } from "@/components/reusable/Button"
import { getProductUrl, getServiceUrl, getStoreUrl, getPlanUrl } from "@/lib/utils/url-generator"

function isValidLocationSlug(slug: string): boolean {
    if (!slug) return false
    if (slug === "brasil") return true
    if (slug.startsWith("estado-")) {
        const uf = slug.replace("estado-", "").toLowerCase()
        return !!ESTADO_MAP[uf]
    }
    return isValidCitySlug(slug)
}

export async function generateMetadata({
    params,
    searchParams,
}: {
    params: Promise<{ slug?: string[] }>
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}): Promise<Metadata> {
    const resolvedParams = await params
    const resolvedSearchParams = await searchParams
    const hasSearchQuery = typeof resolvedSearchParams?.q === "string" && resolvedSearchParams.q.trim().length > 0
    const slug = resolvedParams.slug || []
    if (slug.length > 2) {
        return {
            title: "Página não encontrada",
            robots: { index: false, follow: false },
        }
    }

    const [location, category] = slug

    if (location && !isValidLocationSlug(location)) {
        return {
            title: "Página não encontrada",
            robots: { index: false, follow: false },
        }
    }

    if (category && !CATEGORY_SLUG_MAP[category]) {
        return {
            title: "Página não encontrada",
            robots: { index: false, follow: false },
        }
    }

    const categoryName = category ? (CATEGORY_SLUG_MAP[category] || category.replace(/-/g, " ")) : null

    // Build canonical URL without query params
    const pathParts = slug.length > 0 ? ["/explorar", ...slug] : ["/explorar"]
    const canonical = `https://dudit.com.br${pathParts.join("/")}`

    // Base site name and OG image
    const ogSiteName = "Dudit"
    const defaultOgImage = "https://dudit.com.br/og-image.png"

    const buildExploreMetadata = (title: string, description: string, ogTitle?: string, keywords?: string[]): Metadata => {
        const resolvedOgTitle = ogTitle || `${title} | ${ogSiteName}`
        return {
            title,
            description,
            ...(keywords?.length ? { keywords } : {}),
            robots: hasSearchQuery
                ? { index: false, follow: true }
                : {
                    index: true,
                    follow: true,
                    googleBot: {
                        index: true,
                        follow: true,
                        "max-image-preview": "large",
                        "max-snippet": -1,
                        "max-video-preview": -1,
                    },
                },
            alternates: { canonical },
            openGraph: {
                title: resolvedOgTitle,
                description,
                url: canonical,
                siteName: ogSiteName,
                locale: "pt_BR",
                type: "website",
                images: [
                    {
                        url: defaultOgImage,
                        width: 1200,
                        height: 630,
                        alt: resolvedOgTitle,
                    },
                ],
            },
            twitter: {
                card: "summary_large_image",
                title: resolvedOgTitle,
                description,
                images: [defaultOgImage],
            },
        }
    }

    // --- CASE 1: /explorar (no slug) ---
    if (!location) {
        return buildExploreMetadata(
            "Comprar na Dudit - Produtos, Serviços, Lojas e Assinaturas no Brasil",
            "Compre produtos, agende serviços, descubra lojas e assinaturas perto de você ou com envio para todo o Brasil. Compra direta pelo catálogo ou WhatsApp.",
            `Comprar na Dudit | ${ogSiteName}`,
            ["produtos locais", "serviços locais", "lojas perto de mim", "assinaturas", "marketplace local", "dudit"]
        )
    }

    // --- CASE 2: /explorar/brasil or /explorar/brasil/[categoria] ---
    if (location === "brasil") {
        if (categoryName) {
            return buildExploreMetadata(
                `${categoryName} no Brasil inteiro`,
                `Encontre produtos, serviços, lojas e ofertas de ${categoryName.toLowerCase()} em todo o Brasil. Compre direto de quem vende na Dudit.`,
                undefined,
                [categoryName, `${categoryName} no Brasil`, `lojas de ${categoryName}`, `produtos de ${categoryName}`, "dudit"]
            )
        }

        return buildExploreMetadata(
            "Comprar no Brasil inteiro - Produtos, serviços, lojas e assinaturas",
            "Encontre produtos, serviços, lojas e assinaturas em todo o Brasil. Compre direto de quem vende na Dudit.",
            undefined,
            ["comprar no Brasil", "produtos", "serviços", "lojas", "assinaturas", "dudit"]
        )
    }

    // --- CASE 3: /explorar/estado-[uf] or /explorar/estado-[uf]/[categoria] ---
    const isEstado = location.startsWith("estado-")
    if (isEstado) {
        const uf = location.replace("estado-", "").toLowerCase()
        const estadoNome = ESTADO_MAP[uf] || uf.toUpperCase()

        if (categoryName) {
            return buildExploreMetadata(
                `${categoryName} em ${estadoNome}`,
                `Encontre produtos, serviços e lojas de ${categoryName.toLowerCase()} em ${estadoNome}. Compre direto de vendedores e prestadores locais na Dudit.`,
                undefined,
                [`${categoryName} em ${estadoNome}`, `lojas de ${categoryName} em ${estadoNome}`, `serviços de ${categoryName} em ${estadoNome}`, "dudit"]
            )
        }

        return buildExploreMetadata(
            `Comprar em ${estadoNome} - Produtos, serviços e lojas locais`,
            `Encontre produtos, serviços, lojas e assinaturas em ${estadoNome}. Compre direto de quem vende na Dudit.`,
            undefined,
            [`comprar em ${estadoNome}`, `lojas em ${estadoNome}`, `serviços em ${estadoNome}`, `produtos em ${estadoNome}`, "dudit"]
        )
    }

    let cidadeDisplay = ""
    let cidadeNomeCurto = ""
    const resolvedCity = await resolveCityAndStateFromSlug(location)
    if (resolvedCity) {
        cidadeNomeCurto = resolvedCity.city
        cidadeDisplay = `${resolvedCity.city}, ${resolvedCity.state}`
    } else {
        const cityNameRaw = location
            .split("-")
            .slice(0, -1)
            .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
            .join(" ")
        const stateUf = location.split("-").pop()?.toUpperCase() || ""
        cidadeNomeCurto = cityNameRaw
        cidadeDisplay = `${cityNameRaw}, ${stateUf}`
    }

    if (categoryName) {
        return buildExploreMetadata(
            `${categoryName} em ${cidadeDisplay}`,
            `Encontre ${categoryName.toLowerCase()} em ${cidadeDisplay}: produtos, serviços, lojas e vitrines locais perto de você na Dudit.`,
            undefined,
            [
                `${categoryName} em ${cidadeNomeCurto}`,
                `${categoryName} em ${cidadeDisplay}`,
                `lojas de ${categoryName} em ${cidadeNomeCurto}`,
                `comprar ${categoryName} em ${cidadeNomeCurto}`,
                `serviços de ${categoryName} em ${cidadeNomeCurto}`,
                `dudit ${cidadeNomeCurto}`,
            ]
        )
    }

    return buildExploreMetadata(
        `Comprar em ${cidadeDisplay} - Produtos, serviços e lojas locais`,
        `Encontre produtos, serviços, lojas, vitrines e assinaturas em ${cidadeDisplay}. Compre direto de quem vende perto de você na Dudit.`,
        undefined,
        [
            `comprar em ${cidadeNomeCurto}`,
            `lojas em ${cidadeNomeCurto}`,
            `produtos em ${cidadeNomeCurto}`,
            `serviços em ${cidadeNomeCurto}`,
            `assinaturas em ${cidadeNomeCurto}`,
            `dudit ${cidadeNomeCurto}`,
        ]
    )
}

export default async function ExplorarPage({
    params,
    searchParams,
}: {
    params: Promise<{ slug?: string[] }>
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
    const pageStartedAt = performance.now()
    const resolvedParams = await params
    const resolvedSearchParams = await searchParams

    const routeSlugs = resolvedParams.slug || []
    if (routeSlugs.length > 2) {
        notFound()
    }

    const routeFirstSlug = routeSlugs[0] || ""
    if (routeFirstSlug && !isValidLocationSlug(routeFirstSlug)) {
        notFound()
    }

    const routeCategorySlug = routeSlugs[1] || ""
    if (routeCategorySlug && !CATEGORY_SLUG_MAP[routeCategorySlug]) {
        notFound()
    }

    const query = typeof resolvedSearchParams.q === "string" ? resolvedSearchParams.q : ""
    const type = parseMarketplaceType(resolvedSearchParams.type)
    const section = typeof resolvedSearchParams.section === "string" ? resolvedSearchParams.section : undefined

    const hasSearchIntent = !!query
        || type !== "tudo"
        || !!section
        || typeof resolvedSearchParams.categoria === "string"
        // Filtros aplicados (preço, promoção, avaliação, raio...) também são
        // "intenção de busca": sem isso, um link compartilhado com filtros
        // cairia na landing page e perderia tudo o que o usuário escolheu.
        || ["preco_min", "preco_max", "promo", "cond", "envio", "avaliacao", "entrega", "raio", "vitrine", "agrupar", "ord"]
            .some((key) => resolvedSearchParams[key] !== undefined)

    const normalizeCityToSlug = (city: string, state: string) => {
        const normCity = city
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/(^-|-$)/g, "")
        return `${normCity}-${state.toLowerCase()}`
    }

    // Inicia a sessão do usuário em segundo plano de forma paralela
    const userSessionPromise = getCurrentUser()
        .then(async (user) => {
            if (!user) return null
            const sessionData = await getMarketplaceHomeSessionData(user.id)
            return { user, sessionData }
        })
        .catch(() => null)

    // Landing page: sem slug na rota e sem intenção de busca → renderiza cards de categorias
    if (!routeFirstSlug && !hasSearchIntent) {
        const landingSessionStartedAt = performance.now()
        const sessionResult = await userSessionPromise
        await traceRequestPhase("page.explore.landing_session", landingSessionStartedAt, {
            authenticated: Boolean(sessionResult?.user),
        })
        const user = sessionResult?.user || null
        const sessionData = sessionResult?.sessionData || null

        const userProfile = sessionData?.profile
            ? {
                full_name: sessionData.profile.full_name,
                latitude: sessionData.profile.latitude,
                longitude: sessionData.profile.longitude,
                address: sessionData.profile.city
                    ? `${sessionData.profile.city} - ${sessionData.profile.state}`
                    : null,
                city: sessionData.profile.city || null,
                state: sessionData.profile.state || null,
                avatar_url: sessionData.profile.avatar_url || null,
                userId: user?.id || null,
            }
            : null

        const cartCount = sessionData?.cartCount || 0

        // Resolve city for category links (cookie → profile → brasil)
        let landingCitySlug = "brasil"
        const cookieStore = await cookies()
        const savedCity = cookieStore.get("dudit_city")?.value
        if (savedCity) {
            landingCitySlug = savedCity
        } else if (userProfile?.city && userProfile?.state) {
            landingCitySlug = normalizeCityToSlug(userProfile.city, userProfile.state)
        }

        await traceRequestPhase("page.explore.data_ready", pageStartedAt, { route: "landing" })
        return (
            <div className="min-h-screen bg-white dark:bg-dark-background pt-[40px] lg:pt-[110px] font-sans flex flex-col">
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{
                        __html: safeJsonLdStringify({
                            "@context": "https://schema.org",
                            "@type": "CollectionPage",
                            name: "Explorar | Dudit",
                            description: "Descubra produtos, serviços e negócios perto de você.",
                            url: "https://dudit.com.br/explorar",
                        })
                    }}
                />
                <MarketplaceHeader userProfile={userProfile} cartCount={cartCount} />

                <main className="flex-1 max-w-7xl mx-auto w-full px-4 lg:px-8 py-8 lg:py-12 pb-24 lg:pb-12 space-y-10">
                    <div>
                        <h1 className="text-2xl lg:text-4xl font-bold text-brand-dark dark:text-dark-heading mb-2">
                            Explorar na Dudit
                        </h1>
                        <p className="text-sm lg:text-base text-brand-inactive-text dark:text-dark-body max-w-2xl">
                            Encontre produtos, serviços e lojas na sua cidade ou com envio para todo o Brasil.
                        </p>

                        <div className="flex flex-wrap gap-2.5 mt-6">
                            <IntentPrefetchLink
                                href="/explorar/brasil"
                                className="px-4 py-2 rounded-full bg-brand-dark text-white dark:bg-brand-green text-sm font-semibold hover:opacity-90 transition-opacity"
                            >
                                Ver tudo no Brasil
                            </IntentPrefetchLink>
                            <IntentPrefetchLink
                                href={`/explorar/${landingCitySlug}?type=produtos`}
                                className="px-4 py-2 rounded-full border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface text-sm font-semibold text-brand-dark dark:text-dark-heading hover:border-brand-green transition-colors"
                            >
                                Produtos
                            </IntentPrefetchLink>
                            <IntentPrefetchLink
                                href={`/explorar/${landingCitySlug}?type=servicos`}
                                className="px-4 py-2 rounded-full border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface text-sm font-semibold text-brand-dark dark:text-dark-heading hover:border-brand-green transition-colors"
                            >
                                Serviços
                            </IntentPrefetchLink>
                            <IntentPrefetchLink
                                href={`/explorar/${landingCitySlug}?type=vitrines`}
                                className="px-4 py-2 rounded-full border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface text-sm font-semibold text-brand-dark dark:text-dark-heading hover:border-brand-green transition-colors"
                            >
                                Lojas e vitrines
                            </IntentPrefetchLink>
                        </div>
                    </div>

                    {(() => {
                        const productCategories = FALLBACK_CATEGORIES.filter(cat => cat.slug !== "servicos")
                        const serviceCategories = [
                            { slug: "reformas-e-manutencao", name: "Reformas e Manutenção" },
                            { slug: "assistencia-tecnica", name: "Assistência Técnica" },
                            { slug: "beleza-e-estetica", name: "Beleza e Estética" },
                            { slug: "fretes-e-profissionais", name: "Fretes e Profissionais" },
                            { slug: "outros-servicos", name: "Outros Serviços" },
                        ]

                        return (
                            <>
                                <FormSection title="Categorias de Produtos">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                        {productCategories.map((cat) => (
                                            <IntentPrefetchLink key={cat.slug} href={`/explorar/${landingCitySlug}/${cat.slug}`} className="block">
                                                <ListItem
                                                    icon={
                                                        cat.icon_url ? (
                                                            <img
                                                                src={cat.icon_url}
                                                                alt={cat.name}
                                                                className="w-6 h-6 object-contain"
                                                            />
                                                        ) : (
                                                            <span className="text-lg" aria-hidden="true">📦</span>
                                                        )
                                                    }
                                                    className="px-4 py-3"
                                                    title={cat.name}
                                                    showChevron
                                                />
                                            </IntentPrefetchLink>
                                        ))}
                                    </div>
                                </FormSection>

                                <FormSection title="Categorias de Serviços" hasSeparator>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                        {serviceCategories.map((cat) => (
                                            <IntentPrefetchLink key={cat.slug} href={`/explorar/${landingCitySlug}/${cat.slug}`} className="block">
                                                <ListItem
                                                    className="px-4 py-3"
                                                    title={cat.name}
                                                    showChevron
                                                />
                                            </IntentPrefetchLink>
                                        ))}
                                    </div>
                                </FormSection>

                                <FormSection title="Explorar por Estado" hasSeparator>
                                    <div className="flex flex-wrap gap-2">
                                        {Object.entries(ESTADO_MAP).map(([uf, nome]) => (
                                            <IntentPrefetchLink
                                                key={uf}
                                                href={`/explorar/estado-${uf}`}
                                                className="px-3 py-1.5 rounded-full border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface text-xs font-medium text-brand-dark dark:text-dark-heading hover:border-brand-green hover:text-brand-green transition-colors"
                                            >
                                                {nome} ({uf.toUpperCase()})
                                            </IntentPrefetchLink>
                                        ))}
                                    </div>
                                </FormSection>

                                <div className="relative bg-brand-dark rounded-2xl px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-4 overflow-hidden">
                                    <div className="absolute inset-0 opacity-10 pointer-events-none select-none" aria-hidden="true">
                                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] border border-white rounded-full" />
                                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[320px] h-[320px] border border-white rounded-full" />
                                    </div>
                                    <p className="text-base md:text-lg font-bold text-white text-center sm:text-left relative z-10 leading-snug">
                                        Tem um negócio? Venda na sua cidade e em todo o Brasil com 0% de comissão.
                                    </p>
                                    <Button asChild className="h-10 shrink-0 relative z-10">
                                        <Link href="/auth/login?mode=partner" prefetch={false}>
                                            Começar grátis
                                        </Link>
                                    </Button>
                                </div>
                            </>
                        )
                    })()}
                </main>

                <MarketplaceFooter />
            </div>
        )
    }

    // Com busca (?q=, type, section...), permanece em /explorar e resolve o escopo para a
    // cidade do usuário (perfil → cookie → Brasil), mantendo o ?q= na URL.
    let slug = routeSlugs
    let firstSlug = routeFirstSlug
    let initialUserProfilePromise = userSessionPromise.then((res) => {
        const user = res?.user || null
        const sessionData = res?.sessionData || null
        return {
            userProfile: sessionData?.profile
                ? {
                    full_name: sessionData.profile.full_name,
                    latitude: sessionData.profile.latitude,
                    longitude: sessionData.profile.longitude,
                    address: sessionData.profile.city
                        ? `${sessionData.profile.city} - ${sessionData.profile.state}`
                        : null,
                    city: sessionData.profile.city || null,
                    state: sessionData.profile.state || null,
                    avatar_url: sessionData.profile.avatar_url || null,
                    userId: user?.id || null,
                }
                : null,
            cartCount: sessionData?.cartCount || 0,
        }
    })

    if (!firstSlug) {
        let scopeSlug: string | null = null
        const cookieStore = await cookies()
        const savedCity = cookieStore.get("dudit_city")?.value

        if (savedCity) {
            scopeSlug = savedCity
        } else {
            const { userProfile } = await initialUserProfilePromise
            if (userProfile?.city && userProfile?.state) {
                scopeSlug = normalizeCityToSlug(userProfile.city, userProfile.state)
            }
        }

        firstSlug = scopeSlug || "brasil"
        slug = [firstSlug]
    }

    // Detecta se é um estado (formato: "estado-sp") ou uma cidade
    const isStateRoute = firstSlug.startsWith("estado-")
    const stateSlug = isStateRoute ? firstSlug : null
    const cidade = !isStateRoute ? firstSlug : ""

    const categorySlug = slug[1] || ""
    const categoriaFromPath = categorySlug ? (CATEGORY_SLUG_MAP[categorySlug] || categorySlug) : ""
    const categoriaFromQuery = typeof resolvedSearchParams.categoria === "string" ? resolvedSearchParams.categoria : ""
    const categoria = categoriaFromPath || categoriaFromQuery

    const serverFetchType = type

    // Map section to a display title
    const sectionTitles: Record<string, string> = {
        trending: "🔥 Bombando na sua região",
        "ending-soon": "⏰ Acabando hoje",
        nearby: "📍 Perto de você",
        recent: "🆕 Recém anunciados",
        gems: "💎 Achados da Dudit",
        "for-you": "Recomendados para você",
        "best-sellers": "⭐ Mais vendidos",
        "top-rated": "🏆 Melhor avaliados",
        promos: "🎯 Promoções especiais",
        "most-viewed": "💬 Mais visualizados",
        popular: "🔥 Populares",
        products: "🛍️ Produtos",
        businesses: "🏢 Negócios",
        "well-rated": "⭐ Bem avaliados",
        "on-offer": "🎯 Em oferta",
        "high-demand": "🔥 Em alta",
        "newly-announced": "🆕 Novos anunciados",
    }
    const sectionTitle = section ? sectionTitles[section] || "Explorar" : undefined

    // Para estados, passa apenas o slug do estado; a função searchMarketplaceByCity filtrará por estado
    const searchSlug = stateSlug ? stateSlug : cidade
    const isSpecificCityRoute = cidade && cidade !== "brasil" && !cidade.startsWith("estado-")

    // Coordenadas preliminares da cidade da rota (sem bloquear a busca de produtos)
    const cityCoordsPromise = searchSlug && isSpecificCityRoute
        ? resolveCityCoordsFromSlug(searchSlug).catch(() => null)
        : Promise.resolve(null)

    // Tudo que não depende um do outro sobe em paralelo: busca, nome da cidade,
    // coordenadas, escopo do cookie e vídeos da comunidade.
    const explorePromise = section === "for-you"
        ? Promise.resolve({
            items: [] as any[],
            moreDistantSellers: [] as any[],
            moreDistantItems: [] as any[],
            searchIntent: null,
            proximityRings: null,
        })
        : getCachedExploreProducts(query, serverFetchType, searchSlug, section)
            .then((fetched) => ({
                items: fetched.items || [],
                moreDistantSellers: fetched.moreDistantSellers || [],
                moreDistantItems: fetched.moreDistantItems || [],
                searchIntent: fetched.searchIntent ?? null,
                proximityRings: fetched.proximityRings ?? null,
            }))
            .catch((err) => {
                console.error("[ExplorarPage] Error fetching explore products:", err)
                return {
                    items: [] as any[],
                    moreDistantSellers: [] as any[],
                    moreDistantItems: [] as any[],
                    searchIntent: null,
                    proximityRings: null,
                }
            })

    const cityPromise: Promise<{ city: string; state: string } | null> = isSpecificCityRoute
        ? resolveCityAndStateFromSlug(cidade).catch(() => null)
        : Promise.resolve(null)

    const cookieScopePromise = (async () => {
        // Se a rota já for uma cidade específica ou estado, escopo de cookie não é necessário para a listagem
        if (isSpecificCityRoute || isStateRoute) return null
        const { userProfile } = await initialUserProfilePromise
        if (userProfile?.city && userProfile?.state) return null
        const cookieStore = await cookies()
        const cookieCity = cookieStore.get("dudit_city")?.value
        if (!cookieCity || cookieCity === "brasil" || cookieCity.startsWith("estado-")) return null
        const needsCoords = !userProfile?.latitude || !userProfile?.longitude
        const [resolved, coords] = await Promise.all([
            resolveCityAndStateFromSlug(cookieCity).catch(() => null),
            needsCoords ? resolveCityCoordsFromSlug(cookieCity).catch(() => null) : Promise.resolve(null),
        ])
        return { cookieCity, resolved, coords }
    })()

    // Só busca vídeos da comunidade quando a página vai realmente renderizar o carrossel (modo seções em "tudo").
    const shouldFetchVideos = !query && type === "tudo" && !section && !categoria
    const videosPromise = shouldFetchVideos
        ? getCommunityVideos(searchSlug || undefined)
            .catch((err) => {
                console.error("[ExplorarPage] Error fetching community videos:", err)
                return { items: [] as Awaited<ReturnType<typeof getCommunityVideos>>["items"], nextCursor: null, hasMore: false }
            })
        : Promise.resolve({ items: [] as Awaited<ReturnType<typeof getCommunityVideos>>["items"], nextCursor: null, hasMore: false })

    const categoriesPromise = getCachedExploreCategories().catch(() => ({
        products: [] as { id?: string; name: string; icon_url: string | null }[],
        services: [] as { id?: string; name: string; icon_url: string | null }[],
        partners: [] as { id?: string; name: string; icon_url: string | null }[],
    }))

    const parallelDataStartedAt = performance.now()
    const [
        fetched,
        resolvedCity,
        cityCoordsResolved,
        cookieScope,
        communityVideosData,
        userSessionRes,
        initialCategories,
    ] = await Promise.all([
        explorePromise,
        cityPromise,
        cityCoordsPromise,
        cookieScopePromise,
        videosPromise,
        initialUserProfilePromise,
        categoriesPromise,
    ])
    await traceRequestPhase("page.explore.parallel_data", parallelDataStartedAt, {
        resultCount: fetched.items.length,
        videoCount: communityVideosData.items.length,
        authenticated: Boolean(userSessionRes.userProfile),
    })

    const userProfile = userSessionRes.userProfile
    const cartCount = userSessionRes.cartCount

    let exploreItems: any[] = fetched.items
    let moreDistantSellers: any[] = fetched.moreDistantSellers
    let moreDistantItems: any[] = fetched.moreDistantItems

    let resolvedCityName: string | null = resolvedCity ? `${resolvedCity.city} - ${resolvedCity.state}` : null

    const cookieStoreForCoords = await cookies()
    const rawCookieCoords = cookieStoreForCoords.get("dudit_coords")?.value
    let cookieCoords: { lat: number; lng: number } | null = null
    if (rawCookieCoords) {
        const [latStr, lngStr] = decodeURIComponent(rawCookieCoords).split(",")
        const lat = Number(latStr)
        const lng = Number(lngStr)
        if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
            cookieCoords = { lat, lng }
        }
    }

    // Coordenadas de referência: perfil do usuário tem prioridade, depois GPS (dudit_coords), depois centro da cidade
    const refCoords = (userProfile?.latitude && userProfile?.longitude)
        ? { lat: userProfile.latitude, lng: userProfile.longitude }
        : (cookieCoords || cityCoordsResolved)

    let productsWithDistance = exploreItems
    let moreDistantSellersWithDistance = moreDistantSellers
    let moreDistantItemsWithDistance = moreDistantItems
    let proximityRingsWithDistance = fetched.proximityRings

    // Sempre enriquece com refCoords reais do usuário/GPS para garantir distâncias exatas
    if (refCoords) {
        try {
            const enrichIfNeeded = (list: any[]) =>
                list.length > 0 ? enrichMarketplaceDistance(list, refCoords) : list

            productsWithDistance = enrichIfNeeded(exploreItems || [])
            moreDistantSellersWithDistance = enrichIfNeeded(moreDistantSellers || [])
            moreDistantItemsWithDistance = enrichIfNeeded(moreDistantItems || [])

            if (proximityRingsWithDistance) {
                proximityRingsWithDistance = {
                    ...proximityRingsWithDistance,
                    nearby: enrichIfNeeded(proximityRingsWithDistance.nearby || []),
                    regional: enrichIfNeeded(proximityRingsWithDistance.regional || []),
                    regionalSellers: enrichIfNeeded(proximityRingsWithDistance.regionalSellers || []),
                    nationalShipping: enrichIfNeeded(proximityRingsWithDistance.nationalShipping || []),
                    otherDistant: enrichIfNeeded(proximityRingsWithDistance.otherDistant || []),
                    otherDistantSellers: enrichIfNeeded(proximityRingsWithDistance.otherDistantSellers || []),
                }
            }
        } catch (err) {
            console.error("[ExplorarPage] Error enriching distances:", err)
        }
    }

    // Resolução de localização para anúncios:
    let userCitySlug: string | null = null
    let userCityName: string | null = userProfile?.city || null
    let userStateName: string | null = userProfile?.state || null
    let userLat: number | null = userProfile?.latitude ?? null
    let userLng: number | null = userProfile?.longitude ?? null

    if (userProfile?.city && userProfile?.state) {
        userCitySlug = normalizeCityToSlug(userProfile.city, userProfile.state)
    } else if (cookieScope) {
        userCitySlug = cookieScope.cookieCity
        if (cookieScope.resolved) {
            userCityName = cookieScope.resolved.city
            userStateName = cookieScope.resolved.state
        }
        if ((!userLat || !userLng) && cookieScope.coords) {
            userLat = cookieScope.coords.lat
            userLng = cookieScope.coords.lng
        }
    }

    let targetCitySlug: string | null = null
    let targetCity: string | null = null
    let targetState: string | null = null
    let targetLat: number | null = userLat
    let targetLng: number | null = userLng

    if (isSpecificCityRoute) {
        targetCitySlug = cidade
        targetCity = resolvedCityName ? resolvedCityName.split(" - ")[0] : null
        targetState = cidade.split("-").pop()?.toUpperCase() || null
        if (!targetLat || !targetLng) {
            targetLat = refCoords?.lat ?? null
            targetLng = refCoords?.lng ?? null
        }
    } else if (isStateRoute && stateSlug) {
        targetState = stateSlug.replace(/^estado-/, "").toUpperCase()
        targetCitySlug = (userStateName?.toUpperCase() === targetState) ? userCitySlug : null
        targetCity = (userStateName?.toUpperCase() === targetState) ? userCityName : null
    } else {
        targetCitySlug = userCitySlug
        targetCity = userCityName
        targetState = userStateName
    }

    const adLocation = {
        lat: targetLat,
        lng: targetLng,
        citySlug: targetCitySlug,
        city: targetCity,
        state: targetState,
    }

    let exploreAds: SponsoredAd[] = []
    let searchAds: SponsoredAd[] = []
    const adsStartedAt = performance.now()
    if (query) {
        searchAds = await getSponsoredAdsForSlot("search", adLocation)
        if (searchAds.length === 0) {
            exploreAds = await getSponsoredAdsForSlot("explore", adLocation)
        }
    } else {
        exploreAds = await getSponsoredAdsForSlot("explore", adLocation)
    }
    await traceRequestPhase("page.explore.ads", adsStartedAt, {
        searchAdCount: searchAds.length,
        exploreAdCount: exploreAds.length,
    })

    // BreadcrumbList Schema
    const breadcrumbItems: { name: string; item: string }[] = [
        { name: "Home", item: "https://dudit.com.br" },
        { name: "Explorar", item: "https://dudit.com.br/explorar" },
    ]

    if (isStateRoute && stateSlug) {
        const uf = stateSlug.replace("estado-", "").toLowerCase()
        const estadoNome = ESTADO_MAP[uf] || uf.toUpperCase()
        breadcrumbItems.push({
            name: estadoNome,
            item: `https://dudit.com.br/explorar/${stateSlug}`,
        })
    } else if (cidade === "brasil") {
        breadcrumbItems.push({
            name: "Brasil",
            item: "https://dudit.com.br/explorar/brasil",
        })
    } else if (routeFirstSlug && cidade) {
        const cidadeNome = resolvedCityName || cidade
            .split("-")
            .slice(0, -1)
            .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
            .join(" ")
        const ufRaw = cidade.split("-").pop()?.toLowerCase() || ""
        const uf = ufRaw.toUpperCase()
        if (ufRaw && ESTADO_MAP[ufRaw]) {
            breadcrumbItems.push({
                name: ESTADO_MAP[ufRaw],
                item: `https://dudit.com.br/explorar/estado-${ufRaw}`,
            })
        }
        breadcrumbItems.push({
            name: `${cidadeNome}, ${uf}`,
            item: `https://dudit.com.br/explorar/${cidade}`,
        })
    }

    if (categoria) {
        breadcrumbItems.push({
            name: categoria,
            item: `https://dudit.com.br/explorar/${slug.join("/")}`,
        })
    }

    const breadcrumbLd = {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: breadcrumbItems.map((item, i) => ({
            "@type": "ListItem",
            position: i + 1,
            name: item.name,
            item: item.item,
        })),
    }

    // CollectionPage + ItemList JSON-LD para SEO local e GEO (Google / IA)
    const canonicalPageUrl = `https://dudit.com.br${slug.length > 0 ? `/explorar/${slug.join("/")}` : "/explorar"}`
    const locationDisplayForLd = isStateRoute && stateSlug
        ? (ESTADO_MAP[stateSlug.replace("estado-", "").toLowerCase()] || stateSlug.replace("estado-", "").toUpperCase())
        : cidade === "brasil"
            ? "Brasil"
            : (resolvedCityName || (cidade ? cidade.split("-").slice(0, -1).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ") : "Brasil"))

    const listItemsForLd = (productsWithDistance || []).slice(0, 20).map((item: any, idx: number) => {
        const itemType = item.itemType || item.type
        let relUrl = ""
        let schemaType = "Product"
        if (itemType === "loja") {
            relUrl = getStoreUrl(item)
            schemaType = "LocalBusiness"
        } else if (itemType === "servico") {
            relUrl = getServiceUrl(item)
            schemaType = "Service"
        } else if (itemType === "plano") {
            relUrl = getPlanUrl(item)
            schemaType = "Product"
        } else {
            relUrl = getProductUrl(item, item.partners || item.partner)
            schemaType = "Product"
        }
        const itemPrice = item.promotional_price ?? item.price
        return {
            "@type": "ListItem",
            position: idx + 1,
            url: relUrl ? `https://dudit.com.br${relUrl}` : canonicalPageUrl,
            item: {
                "@type": schemaType,
                name: item.name || item.title || "Item",
                ...(relUrl ? { url: `https://dudit.com.br${relUrl}` } : {}),
                ...(schemaType !== "LocalBusiness" && typeof itemPrice === "number" && itemPrice > 0
                    ? {
                        offers: {
                            "@type": "Offer",
                            priceCurrency: "BRL",
                            price: itemPrice,
                            availability: "https://schema.org/InStock",
                        },
                    }
                    : {}),
            },
        }
    })

    const collectionPageLd = {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: categoria ? `${categoria} em ${locationDisplayForLd} | Dudit` : `Explorar em ${locationDisplayForLd} | Dudit`,
        description: categoria
            ? `Produtos, serviços, lojas e assinaturas de ${categoria} em ${locationDisplayForLd} na Dudit.`
            : `Produtos, serviços, lojas, vitrines e assinaturas em ${locationDisplayForLd} na Dudit.`,
        url: canonicalPageUrl,
        inLanguage: "pt-BR",
        ...(categoria ? { about: { "@type": "Thing", name: categoria } } : {}),
        areaServed: isStateRoute
            ? { "@type": "State", name: locationDisplayForLd }
            : cidade === "brasil" || !cidade
                ? { "@type": "Country", name: "Brasil" }
                : { "@type": "City", name: locationDisplayForLd },
        ...(listItemsForLd.length > 0
            ? {
                mainEntity: {
                    "@type": "ItemList",
                    numberOfItems: listItemsForLd.length,
                    itemListElement: listItemsForLd,
                },
            }
            : {}),
    }

    // Fallback nacional para páginas locais vazias (sem busca por texto):
    // evita tela vazia em cidades ainda sem lojas cadastradas, exibindo
    // produtos com envio nacional para todo o Brasil.
    let nationalFallbackItems: any[] = []
    const nationalFallbackStartedAt = performance.now()
    let attemptedNationalFallback = false
    if (
        !query &&
        searchSlug &&
        searchSlug !== "brasil" &&
        productsWithDistance.length === 0 &&
        serverFetchType !== "servicos" &&
        serverFetchType !== "vitrines" &&
        section !== "for-you"
    ) {
        attemptedNationalFallback = true
        try {
            const nationalFetched = await getCachedExploreProducts("", "produtos", "brasil", section)
            nationalFallbackItems = (nationalFetched.items || [])
                .filter((item: any) => matchesShippingFilter(item))
                .slice(0, 12)
        } catch (err) {
            console.error("[ExplorarPage] Error fetching national fallback products:", err)
        }
    }
    await traceRequestPhase("page.explore.national_fallback", nationalFallbackStartedAt, {
        attempted: attemptedNationalFallback,
        resultCount: nationalFallbackItems.length,
    })

    await traceRequestPhase("page.explore.data_ready", pageStartedAt, {
        resultCount: productsWithDistance.length,
        adCount: searchAds.length + exploreAds.length,
    })
    return (
        <div className="min-h-screen bg-white dark:bg-dark-background pt-[40px] lg:pt-[110px] font-sans flex flex-col">
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(breadcrumbLd) }}
            />
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(collectionPageLd) }}
            />
            <MarketplaceHeader userProfile={userProfile} cartCount={cartCount} />

            <Suspense fallback={
                <div className="min-h-screen bg-white dark:bg-dark-background pt-[40px] lg:pt-[110px] font-sans flex flex-col items-center justify-center">
                    <ThreeDotsLoader />
                </div>
            }>
                <ExplorarPageClient
                    initialResults={productsWithDistance}
                    initialMoreDistantSellers={proximityRingsWithDistance ? [] : moreDistantSellersWithDistance}
                    initialMoreDistantItems={proximityRingsWithDistance ? [] : moreDistantItemsWithDistance}
                    initialNationalFallbackItems={nationalFallbackItems}
                    initialSearchIntent={fetched.searchIntent}
                    initialProximityRings={proximityRingsWithDistance ? { ...proximityRingsWithDistance, nearby: [] } : null}
                    initialCategories={initialCategories}
                    initialSection={section}
                    query={query}
                    type={type}
                    cidade={searchSlug}
                    resolvedCityName={resolvedCityName}
                    categoria={categoria}
                    sectionTitle={sectionTitle}
                    userProfile={userProfile}
                    cartCount={cartCount}
                    hideHeaderAndFooter={true}
                    exploreAds={exploreAds}
                    searchAds={searchAds}
                    isStateRoute={isStateRoute}
                    communityVideos={communityVideosData.items}
                />
            </Suspense>

            <MarketplaceFooter />
        </div>
    )
}
