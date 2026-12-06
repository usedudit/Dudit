"use client"

import React, { useState, useEffect, useRef, useMemo, useCallback, memo } from "react"
import { HeartIcon, StarIcon, ChevronRightIcon, ChevronLeftIcon, ShieldIcon, InfoIcon, EditIcon, ClockIcon, EnergyIcon } from "@/lib/icons"
import Link from "next/link"
import { IntentPrefetchLink } from "@/components/navigation/IntentPrefetchLink"
import { useRouter } from "next/navigation"
import { getR2ImageUrl } from "@/lib/utils/get-r2-image-url"
import { getPrimaryProductDisplayImage } from "@/lib/utils/product-display-images"
import { getAvatarColor, getBannerUrlByColor, UserProfileImage } from "@/lib/utils/UserProfileImage"
import { getProductUrl, getStoreUrl, getServiceUrl, getPlanUrl } from "@/lib/utils/url-generator"
import { formatCurrency } from "@/lib/utils";
import { getBillingUnitSuffix } from "@/lib/utils/formatters"
import { getDefaultBannerSeeded } from "@/lib/utils/banner"
import { useFavorites } from "@/providers/favorites-provider"
import { useSupabase } from "@/providers/supabase-provider"
import { listActivePromotionsInBatch } from "@/app/actions/shared/promotions"
import { computeItemDisplayPrice, findApplicableBuyXPayYPromotion } from "@/lib/services/pricing-engine"
import { getLocationLabel, normalizeStateUf, type LocationContext } from "@/lib/utils/location-label"
import { calculateDistance, formatDistanceLabel, estimateAverageDeliveryTime, formatAverageDeliveryTimeFromRange, estimateDeliveryFeeLabel, formatServiceDuration } from "@/lib/services/location.service"
import { getEffectiveDeliveryRadiusLimit } from "@/lib/delivery/fee"
import { trackEvent } from "@/lib/analytics"
import Button from "../reusable/Button"
import { FormSection } from "../reusable"

const HOME_CATEGORIES = [
    { name: 'Decoração', image: '/images/Placeholder.png' },
];

const HERO_BANNERS: Array<{
    id: string
    src: string
    alt: string
    href?: string
    guestHref?: string
    campaign?: string
}> = [
    {
        id: "banner-1",
        src: "/images/banners/Banner-1.png",
        alt: "Dudit — Encontre lojas, produtos e serviços perto de você ou com entrega para todo o Brasil",
    },
    {
        id: "banner-2",
        src: "/images/banners/Banner-2.png",
        alt: "Dudit — Anuncie seus produtos e comece a vender para todo o Brasil",
        href: "/erp/produtos?create=true&utm_source=home_banner&utm_medium=banner&utm_campaign=anuncie_produto&utm_content=banner-2",
        guestHref: "/auth/login?mode=partner&announce=product&utm_source=home_banner&utm_medium=banner&utm_campaign=anuncie_produto&utm_content=banner-2",
        campaign: "anuncie_produto",
    },
]

const HERO_BANNER_INTERVAL = 6000
const HERO_BANNER_TOUCH_THRESHOLD = 40

export const HeroBanner: React.FC<{ height?: number; href?: string }> = ({ href }) => {
    const { user } = useSupabase()
    const [activeIndex, setActiveIndex] = useState(0)
    const [isPaused, setIsPaused] = useState(false)
    const touchStartX = useRef<number | null>(null)
    const total = HERO_BANNERS.length

    const goTo = useCallback((index: number) => {
        setActiveIndex(((index % total) + total) % total)
    }, [total])

    const goNext = useCallback(() => setActiveIndex((prev) => (prev + 1) % total), [total])
    const goPrev = useCallback(() => setActiveIndex((prev) => (prev - 1 + total) % total), [total])

    useEffect(() => {
        if (isPaused || total <= 1) return
        if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
        const timer = setInterval(goNext, HERO_BANNER_INTERVAL)
        return () => clearInterval(timer)
    }, [isPaused, total, goNext])

    const handleTouchStart = (e: React.TouchEvent) => {
        touchStartX.current = e.touches[0]?.clientX ?? null
    }

    const handleTouchEnd = (e: React.TouchEvent) => {
        if (touchStartX.current === null) return
        const delta = (e.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current
        touchStartX.current = null
        if (Math.abs(delta) < HERO_BANNER_TOUCH_THRESHOLD) return
        if (delta > 0) goPrev()
        else goNext()
    }

    const handleBannerClick = useCallback((
        banner: (typeof HERO_BANNERS)[number],
        index: number,
        destination: string,
    ) => {
        trackEvent("home_banner_clicked", {
            source: "home_hero_carousel",
            banner_id: banner.id,
            banner_position: index + 1,
            destination,
            campaign: banner.campaign,
        })
    }, [])

    return (
        <section className="mt-4 sm:mt-6 mb-8 sm:mb-12 px-4 lg:px-0 w-full flex justify-center">
            <div
                className="group relative w-full max-w-[1400px] rounded-xl lg:rounded-2xl overflow-hidden select-none bg-gray-100 aspect-[1400/300] dark:bg-dark-border/50 shadow-xs"
                role="region"
                aria-roledescription="carrossel"
                aria-label="Destaques Dudit"
                onMouseEnter={() => setIsPaused(true)}
                onMouseLeave={() => setIsPaused(false)}
                onFocus={() => setIsPaused(true)}
                onBlur={() => setIsPaused(false)}
                onTouchStart={handleTouchStart}
                onTouchEnd={handleTouchEnd}
            >
                <div
                    className="flex h-full w-full transition-transform duration-500 ease-out"
                    style={{ transform: `translateX(-${activeIndex * 100}%)` }}
                >
                    {HERO_BANNERS.map((banner, index) => {
                        const isActive = index === activeIndex
                        const bannerHref = banner.href
                            ? (user ? banner.href : (banner.guestHref || banner.href))
                            : href
                        const image = (
                            <img
                                src={banner.src}
                                srcSet={`${banner.src} 750w, ${banner.src} 1400w`}
                                sizes="(max-width: 768px) 100vw, 1400px"
                                alt={banner.alt}
                                width={1400}
                                height={300}
                                className="w-full h-full object-cover object-center"
                                loading={index === 0 ? "eager" : "lazy"}
                                fetchPriority={index === 0 ? "high" : "auto"}
                                decoding="async"
                                draggable={false}
                            />
                        )

                        return (
                            <div
                                key={banner.src}
                                className="relative w-full h-full shrink-0"
                                aria-hidden={!isActive}
                            >
                                {bannerHref ? (
                                    <IntentPrefetchLink
                                        href={bannerHref}
                                        aria-label={banner.alt}
                                        tabIndex={isActive ? 0 : -1}
                                        onClick={() => handleBannerClick(banner, index, bannerHref)}
                                        className={`block w-full h-full ${isActive ? "cursor-pointer" : "pointer-events-none"}`}
                                    >
                                        {image}
                                    </IntentPrefetchLink>
                                ) : (
                                    <div className={`w-full h-full ${isActive ? "" : "pointer-events-none"}`}>
                                        {image}
                                    </div>
                                )}
                            </div>
                        )
                    })}
                </div>

                {total > 1 && (
                    <>
                        <button
                            type="button"
                            onClick={goPrev}
                            aria-label="Banner anterior"
                            className="hidden md:flex absolute left-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 items-center justify-center rounded-full bg-white/80 text-brand-dark backdrop-blur-sm shadow-sm opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-white transition-opacity duration-200 dark:bg-dark-surface/80 dark:text-dark-heading dark:hover:bg-dark-surface"
                        >
                            <ChevronLeftIcon size={18} />
                        </button>
                        <button
                            type="button"
                            onClick={goNext}
                            aria-label="Próximo banner"
                            className="hidden md:flex absolute right-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 items-center justify-center rounded-full bg-white/80 text-brand-dark backdrop-blur-sm shadow-sm opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-white transition-opacity duration-200 dark:bg-dark-surface/80 dark:text-dark-heading dark:hover:bg-dark-surface"
                        >
                            <ChevronRightIcon size={18} />
                        </button>

                        <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-10 flex items-center">
                            {HERO_BANNERS.map((banner, index) => (
                                <button
                                    key={banner.src}
                                    type="button"
                                    onClick={() => goTo(index)}
                                    aria-label={`Ir para o banner ${index + 1}`}
                                    aria-current={index === activeIndex}
                                    className="group/dot flex items-center px-1 py-2"
                                >
                                    <span className={`block h-2 rounded-full shadow-sm transition-all duration-300 ${index === activeIndex
                                        ? "w-5 bg-white"
                                        : "w-2 bg-white/60 group-hover/dot:bg-white/90"
                                        }`} />
                                </button>
                            ))}
                        </div>
                    </>
                )}
            </div>
        </section>
    );
};

interface VitrineCardProps {
    vitrine: any
    hideCity?: boolean
    hideCategory?: boolean
    className?: string
    locationContext?: LocationContext | null
    userCoords?: { lat: number; lng: number } | null
    preferCityLabel?: boolean
    locationOnly?: boolean
    priority?: boolean
}

export const VitrineCard: React.FC<VitrineCardProps> = memo(({ vitrine, hideCity = false, hideCategory = false, className = "w-[280px] md:w-[320px]", locationContext = null, userCoords = null, preferCityLabel = false, locationOnly = false, priority = false }) => {
    // Resolve partner object (handle array or object)
    const rawPartner = Array.isArray(vitrine.partners) ? vitrine.partners[0] : vitrine.partners
    const partner = rawPartner || {}
    const storeName = vitrine.name || "Vendedor"
    const rawStoreAvatar = vitrine.logo_url || null
    const storeAvatar = rawStoreAvatar ? getR2ImageUrl(rawStoreAvatar, "thumb") : null
    const hasPartnerLogo = !!rawStoreAvatar && !String(rawStoreAvatar).includes("Placeholder.png")

    // Resolve banner logic strictly using banner_url (never logo_url)
    const rawBanner = vitrine.banner_url || null
    const bannerUrl = rawBanner && !rawBanner.includes("Placeholder.png") ? rawBanner : null
    const fallbackBanner = hasPartnerLogo
        ? getDefaultBannerSeeded(vitrine.id || storeName)
        : getBannerUrlByColor(getAvatarColor(storeName))
    const bannerImage = bannerUrl ? getR2ImageUrl(bannerUrl, "medium") : fallbackBanner
    const city = vitrine.city || partner?.city || ""
    const state = vitrine.state || partner?.state || ""
    const neighborhood = vitrine.neighborhood || partner?.neighborhood || ""
    const locationPartner = {
        city: city || null,
        state: state || null,
        neighborhood: neighborhood || null,
        distance_km_formatted: partner?.distance_km_formatted || vitrine.distance_km_formatted || null,
    }
    const category = hideCategory ? null : (vitrine.category || null)
    const reviewsCount = vitrine.reviewsCount ?? 0
    const showRating = (vitrine.rating ?? 0) > 0
    const isBroadScope = locationContext?.scope === "country" || locationContext?.scope === "state"
    const locationLabel = getLocationLabel(locationPartner, locationContext, { full: preferCityLabel || locationOnly })
        || ((isBroadScope || preferCityLabel || locationOnly) && city
            ? (state ? `${city}, ${normalizeStateUf(state)}` : city)
            : null)

    // Resolve distance (O(1) in-memory calculation)
    const storeLat = vitrine.latitude ?? partner?.latitude ?? vitrine.addresses?.[0]?.latitude ?? null
    const storeLng = vitrine.longitude ?? partner?.longitude ?? vitrine.addresses?.[0]?.longitude ?? null

    let distanceKm: number | null = null
    if (!isBroadScope) {
        if (partner.distance_km != null && typeof partner.distance_km === "number") {
            distanceKm = partner.distance_km
        } else if (vitrine.distance_km != null && typeof vitrine.distance_km === "number") {
            distanceKm = vitrine.distance_km
        } else if (userCoords?.lat && userCoords?.lng && storeLat != null && storeLng != null) {
            distanceKm = Number(calculateDistance(userCoords, { lat: storeLat, lng: storeLng }).toFixed(1))
        }
    }

    const distanceLabel = (preferCityLabel && locationLabel) || isBroadScope
        ? null
        : (distanceKm != null ? formatDistanceLabel(distanceKm) : (vitrine.distance_km_formatted || null))

    const rawDeliverySettings = vitrine.delivery_settings || null
    const deliverySettings = Array.isArray(rawDeliverySettings) ? rawDeliverySettings[0] : rawDeliverySettings
    const isDeliveryEnabled = deliverySettings?.is_delivery_enabled !== false && deliverySettings?.isDeliveryEnabled !== false
    const hasProducts = vitrine.has_products !== false && vitrine.type !== "services_only"

    // Only show delivery time if the store has products and delivery is enabled (not pickup only, not services only)
    const showDeliveryTime = isDeliveryEnabled && hasProducts

    // Check if seller is outside the delivery radius
    const maxDeliveryKm = getEffectiveDeliveryRadiusLimit(deliverySettings)
    const outOfRadius = isDeliveryEnabled
        && hasProducts
        && distanceKm != null
        && distanceKm > maxDeliveryKm

    const deliveryTime = (showDeliveryTime && !outOfRadius && !locationOnly)
        ? (distanceKm != null ? estimateAverageDeliveryTime(distanceKm) : (vitrine.delivery_time_formatted ? formatAverageDeliveryTimeFromRange(vitrine.delivery_time_formatted) : null))
        : null

    const deliveryFeeLabel = (outOfRadius || locationOnly) ? null : (estimateDeliveryFeeLabel({
        distanceKm,
        baseFee: deliverySettings?.base_fee ?? deliverySettings?.baseFee,
        includedKm: deliverySettings?.included_km ?? deliverySettings?.includedKm,
        extraKmPrice: deliverySettings?.extra_km_price ?? deliverySettings?.extraKmPrice,
        maxDeliveryKm: deliverySettings?.max_delivery_km ?? deliverySettings?.maxDeliveryKm,
        isDeliveryEnabled,
        deliveryPayer: deliverySettings?.delivery_payer ?? deliverySettings?.deliveryPayer,
    }) || vitrine.delivery_fee_formatted || (!isDeliveryEnabled ? "Retirada grátis" : null))

    const isFreeDelivery = deliveryFeeLabel ? (deliveryFeeLabel.toLowerCase().includes("grátis") || deliveryFeeLabel.toLowerCase().includes("gratis")) : false

    return (
        <IntentPrefetchLink
            href={getStoreUrl({ ...vitrine })}
            className={`flex flex-col group cursor-pointer transition-all duration-300 ${className}`}
        >
            <div className="relative w-full aspect-[1400/300] rounded-[16px] overflow-hidden bg-gray-100 mb-3 shrink-0 dark:bg-dark-border/50">
                <img
                    src={bannerImage}
                    alt={storeName}
                    className="w-full h-full object-cover object-center transition-transform duration-500"
                    loading={priority ? "eager" : "lazy"}
                    decoding={priority ? "sync" : "async"}
                    fetchPriority={priority ? "high" : "auto"}
                />
                <div className="absolute inset-0" />
            </div>

            <div className="flex items-center gap-3 px-1">
                <UserProfileImage
                    fullName={storeName}
                    imageUrl={storeAvatar && !storeAvatar.includes("Placeholder.png") ? storeAvatar : null}
                    className="w-12 h-12 shrink-0"
                />
                <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1 min-w-0">
                        <h3 className="font-bold text-brand-dark text-base truncate dark:text-dark-heading group-hover:text-brand-green transition-colors">
                            {storeName}
                        </h3>
                        {showRating && (
                            <div className="flex items-center gap-0.5 shrink-0 ml-1">
                                <StarIcon size={10} className="text-brand-green fill-brand-green" />
                                <span className="text-xs font-bold text-brand-dark dark:text-dark-heading">{Number(vitrine.rating ?? partner.rating).toFixed(1)}</span>
                            </div>
                        )}
                    </div>
                    <div className="flex items-center gap-1.5 text-[12px] md:text-[13px] text-brand-inactive-text mt-0.5 dark:text-dark-body truncate">
                        {category && (
                            <span className="font-medium shrink-0">{category}</span>
                        )}
                        {isBroadScope && locationLabel ? (
                            <>
                                {category && <span className="w-1 h-1 rounded-full bg-brand-inactive-text/50 shrink-0" />}
                                <span className="shrink-0">{locationLabel}</span>
                            </>
                        ) : (
                            <>
                                {category && (locationLabel || deliveryTime || distanceLabel || deliveryFeeLabel) && (
                                    <span className="w-1 h-1 rounded-full bg-brand-inactive-text/50 shrink-0" />
                                )}
                                {locationLabel && (
                                    <>
                                        <span className="shrink-0">{locationLabel}</span>
                                        {(deliveryTime || distanceLabel || deliveryFeeLabel) && (
                                            <span className="w-1 h-1 rounded-full bg-brand-inactive-text/50 shrink-0" />
                                        )}
                                    </>
                                )}
                                {deliveryTime && (
                                    <>
                                        <span className="font-medium text-brand-dark dark:text-dark-heading shrink-0">{deliveryTime}</span>
                                        {(distanceLabel || deliveryFeeLabel) && (
                                            <span className="w-1 h-1 rounded-full bg-brand-inactive-text/50 shrink-0" />
                                        )}
                                    </>
                                )}
                                {distanceLabel && (
                                    <>
                                        <span className="shrink-0">{distanceLabel}</span>
                                        {deliveryFeeLabel && (
                                            <span className="w-1 h-1 rounded-full bg-brand-inactive-text/50 shrink-0" />
                                        )}
                                    </>
                                )}
                                {deliveryFeeLabel && (
                                    <span className={`shrink-0 font-semibold ${isFreeDelivery ? "text-brand-green dark:text-emerald-400 font-bold" : "text-brand-dark dark:text-dark-heading"}`}>
                                        {deliveryFeeLabel}
                                    </span>
                                )}
                            </>
                        )}
                    </div>
                </div>
            </div>
        </IntentPrefetchLink>
    )
})

interface CategoryListProps {
    vitrines?: any[]
}

export const CategoryList: React.FC<CategoryListProps> = ({ vitrines = [] }) => {
    return (
        <section className="mx-auto mb-16 max-w-[1400px]">
            <div className="px-4 lg:px-0 mb-8 flex items-end justify-between">
                <div>
                    <h2 className="text-2xl md:text-[32px] font-bold text-brand-dark mb-1 leading-tight dark:text-dark-heading">Vitrines Populares</h2>
                    <div className="text-gray-500 font-normal text-sm md:text-base dark:text-dark-body">Explore lojas e encontre itens únicos da sua região.</div>
                </div>
                <Link
                    prefetch={false}
                    href="/explorar?type=vitrines"
                    className="hidden md:flex font-bold text-brand-green hover:underline text-sm mb-1 items-center gap-1"
                >
                    Ver todas <ChevronRightIcon size={16} />
                </Link>
            </div>

            <div className="flex overflow-x-auto gap-4 md:gap-6 px-4 lg:px-0 scrollbar-hide pb-4 snap-x snap-mandatory">
                {vitrines.length > 0 ? (
                    vitrines.slice(0, 8).map((vitrine) => (
                        <div key={vitrine.id} className="snap-start">
                            <VitrineCard vitrine={vitrine} />
                        </div>
                    ))
                ) : (
                    HOME_CATEGORIES.map((cat) => (
                        <Link href={`/explorar?q=${cat.name}`} key={cat.name} prefetch={false} className="flex flex-col gap-3 min-w-[100px] items-center text-center group snap-start">
                            <div className="w-[100px] h-[100px] md:w-[120px] md:h-[120px] rounded-full overflow-hidden border border-gray-100 transition-all dark:border-dark-border">
                                <img
                                    src={cat.image || "/images/Placeholder.png"}
                                    alt={cat.name}
                                    className="w-full h-full object-cover transition-transform duration-500"
                                    loading="lazy"
                                    decoding="async"
                                />
                            </div>
                            <span className="font-semibold text-gray-800 text-xs md:text-sm group-hover:text-brand-green transition-colors dark:text-dark-heading">{cat.name}</span>
                        </Link>
                    ))
                )}
            </div>
        </section>
    );
};

export const InfoSection: React.FC = () => {
    const items = [
        { title: 'O cliente é seu', text: 'Sem canais intermediários blindando vendas. Você controla a carteira de clientes, fidelizando-os mais a cada compra.', icon: <InfoIcon size={28} className="text-brand-green" strokeWidth={2} /> },
        { title: 'Sem cobrança de comissões', text: 'Você sabe tudo que gasta antes. Sem sustos com 15% ou 20% das suas vendas sendo engolidas pela taxa da plataforma.', icon: <ShieldIcon size={28} className="text-brand-green" strokeWidth={2} /> },
        { title: 'Personalize como quiser', text: 'Configure produtos e variações localmente. Tenha uma vitrine fiel ao rosto real da sua marca física.', icon: <EditIcon size={28} className="text-brand-green" strokeWidth={2} /> },
        { title: 'Sistema Completo e Simples', text: 'Nada de telas de ERP complexas. Entenda exatamente seu fluxo de caixa desde o balcão até a entrega final.', icon: <HeartIcon size={28} className="text-brand-green" strokeWidth={2} /> }
    ];

    return (
        <section className="mb-16">
            <div className="mx-auto max-w-[1400px]">
                <h2 className="text-2xl md:text-[32px] font-bold text-brand-dark mb-8 px-4 lg:px-0 dark:text-dark-heading">Vender online nunca foi tão simples</h2>
                <div className="flex overflow-x-auto gap-4 md:gap-6 px-4 lg:px-0 scrollbar-hide pb-4 snap-x">
                    {items.map((item, idx) => (
                        <div key={idx} className="bg-[#ffebe5] p-6 rounded-[16px] min-w-[260px] md:flex-1 flex flex-col items-start gap-4 snap-center cursor-pointer transition-shadow dark:bg-[#2a2417]">
                            <div className="w-12 h-12 rounded-full bg-white flex items-center justify-center dark:bg-dark-surface">
                                {item.icon}
                            </div>
                            <div>
                                <h3 className="font-bold text-brand-dark text-lg mb-2 leading-tight dark:text-dark-heading">{item.title}</h3>
                                <p className="text-gray-600 text-sm leading-relaxed dark:text-dark-body">{item.text}</p>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </section>
    );
};

interface ItemCardProps {
    product: {
        id: string
        name: string
        price: number
        images?: string[]
        video_thumbnail?: string | null
        originalPrice?: number
        slug?: string
        rating?: number
        reviews?: number
        partners?: {
            store_name: string
            store_avatar?: string
            store_image_url?: string
            latitude?: number | null
            longitude?: number | null
            distance_km?: number | null
            distance_km_formatted?: string | null
            city?: string | null
            state?: string | null
            neighborhood?: string | null
        }
    }
    userCoords?: { lat: number; lng: number } | null
    showSeller?: boolean
    promotions?: any[]
    hidePromoBadge?: boolean
    hideSalesCount?: boolean
    className?: string
    locationContext?: LocationContext | null
    preferCityLabel?: boolean
    locationOnly?: boolean
    priority?: boolean
}

// Simple client-side cache for partner promotions to avoid redundant network requests
const promotionsCache: Record<string, Promise<any[]>> = {}
const promotionsValueCache: Record<string, any[]> = {}

// Isolamento do botão de favorito em componente folha para evitar re-render dos cards
interface CardFavoriteButtonProps {
    productId: string
    itemType: "produto" | "servico"
    partnerUserId?: string | null
}

const CardFavoriteButton = memo(({ productId, itemType, partnerUserId }: CardFavoriteButtonProps) => {
    const { user } = useSupabase()
    const router = useRouter()
    const { isFavorited, toggleFavorite } = useFavorites()
    const isOwner = !!(user && partnerUserId && user.id === partnerUserId)
    const favorited = isFavorited(productId, itemType)

    const handleFavoriteClick = useCallback(async (e: React.MouseEvent) => {
        e.preventDefault()
        e.stopPropagation()
        if (isOwner) return
        if (!user) return router.push("/auth/login?next=" + encodeURIComponent(window.location.pathname))
        await toggleFavorite(productId, itemType)
    }, [user, router, toggleFavorite, productId, itemType, isOwner])

    return (
        <button
            onClick={handleFavoriteClick}
            className={`absolute top-2 right-2 z-10 transition-opacity w-8 h-8 rounded-full flex items-center justify-center
                ${favorited ? "opacity-100 bg-white dark:bg-dark-border" : "opacity-0 group-hover/card:opacity-100 bg-white/90 hover:bg-white dark:bg-dark-border/90 dark:hover:bg-dark-border"}`}
            aria-label={favorited ? "Remover dos favoritos" : "Adicionar aos favoritos"}
            title={favorited ? "Remover dos favoritos" : "Adicionar aos favoritos"}
        >
            <HeartIcon size={16}
                className={`transition-colors duration-200 ${favorited ? "text-brand-green fill-brand-green" : "text-brand-green"}`} />
        </button>
    )
})

// Todos os cards montados no mesmo commit pedem promoções ao mesmo tempo; em vez de
// uma Server Action por parceiro (N POSTs concorrentes na abertura da busca), agrupamos
// os IDs pendentes e fazemos UMA chamada em lote no fim do commit.
const pendingPromotions = new Map<string, { resolve: (value: any[]) => void }>()
let promotionsBatchTimer: ReturnType<typeof setTimeout> | null = null

function flushPromotionsBatch() {
    promotionsBatchTimer = null
    const entries = Array.from(pendingPromotions.entries())
    pendingPromotions.clear()
    if (entries.length === 0) return

    listActivePromotionsInBatch(entries.map(([partnerId]) => partnerId))
        .then((result) => {
            for (const [partnerId, { resolve }] of entries) {
                const promos = Array.isArray(result?.[partnerId]) ? result[partnerId] : []
                promotionsValueCache[partnerId] = promos
                resolve(promos)
            }
        })
        .catch(() => {
            for (const [partnerId, { resolve }] of entries) {
                promotionsValueCache[partnerId] = []
                resolve([])
            }
        })
}

function getCachedPartnerPromotions(partnerId: string) {
    if (!promotionsCache[partnerId]) {
        promotionsCache[partnerId] = new Promise<any[]>((resolve) => {
            pendingPromotions.set(partnerId, { resolve })
            if (promotionsBatchTimer === null) {
                promotionsBatchTimer = setTimeout(flushPromotionsBatch, 0)
            }
        })
    }
    return promotionsCache[partnerId]
}

export const ItemCard: React.FC<ItemCardProps> = memo(({ product, userCoords, showSeller = true, className = "w-[150px] md:w-[230px]", promotions: preloadedPromotions, hidePromoBadge, hideSalesCount, locationContext = null, preferCityLabel = false, locationOnly = false, priority = false }) => {
    const imageUrl = getPrimaryProductDisplayImage(product, "medium")
    const rawDistance = product.partners?.distance_km_formatted || null
    const distance = rawDistance && !rawDistance.includes("Infinity") ? rawDistance : null
    const partner = Array.isArray(product.partners) ? product.partners[0] : product.partners
    const partnerUserId = (partner as any)?.user_id
    const itemType = (product as any).itemType === "plano" ? "plano" : ((product as any).itemType === "servico" ? "servico" : "produto")

    const resolvedPartner = useMemo(() => {
        const basePartner = Array.isArray(product.partners) ? product.partners[0] : (product.partners || (product as any).partner || null)
        const city = basePartner?.city || (product as any).city || (product as any).store_city || (product as any).addresses?.[0]?.city || null
        const state = basePartner?.state || (product as any).state || (product as any).store_state || (product as any).addresses?.[0]?.state || null
        const neighborhood = basePartner?.neighborhood || (product as any).neighborhood || (product as any).store_neighborhood || (product as any).addresses?.[0]?.neighborhood || null
        return {
            ...basePartner,
            city,
            state,
            neighborhood,
        }
    }, [product])

    const rawPartnerImage = partner?.store_avatar || partner?.store_image_url || null
    const partnerImageUrl = rawPartnerImage ? getR2ImageUrl(rawPartnerImage, "thumb") : null
    const partnerId = partner?.partner_id || partner?.partnerId || partner?.id || (product as any)?.partner_id || null
    const sellerName = partner?.store_name || (product.partners as any)?.store_name || 'Vendedor'
    const sellerCategory = (product as any).category as string | null | undefined
    const sellerSubcategory = (product as any).subcategoryName as string | null | undefined
    const sellerLabel = sellerSubcategory || sellerCategory || null

    const effectiveLocationContext = locationContext || { scope: "country" as const }
    const isBroadScope = effectiveLocationContext.scope === "country" || effectiveLocationContext.scope === "state"

    const locationLabel = getLocationLabel(resolvedPartner, effectiveLocationContext, { full: preferCityLabel || locationOnly })
        || (resolvedPartner.city
            ? (resolvedPartner.state ? `${resolvedPartner.city}, ${normalizeStateUf(resolvedPartner.state)}` : resolvedPartner.city)
            : null)

    // Resolve distance & delivery estimates
    const rawStoreLat = resolvedPartner?.latitude ?? (product as any).latitude ?? (product as any).partners?.latitude ?? resolvedPartner?.addresses?.[0]?.latitude ?? (product as any).addresses?.[0]?.latitude ?? null
    const rawStoreLng = resolvedPartner?.longitude ?? (product as any).longitude ?? (product as any).partners?.longitude ?? resolvedPartner?.addresses?.[0]?.longitude ?? (product as any).addresses?.[0]?.longitude ?? null
    const storeLat = rawStoreLat != null && Number.isFinite(Number(rawStoreLat)) ? Number(rawStoreLat) : null
    const storeLng = rawStoreLng != null && Number.isFinite(Number(rawStoreLng)) ? Number(rawStoreLng) : null

    let distanceKm: number | null = null
    if (!isBroadScope) {
        if (resolvedPartner?.distance_km != null && Number.isFinite(Number(resolvedPartner.distance_km))) {
            distanceKm = Number(resolvedPartner.distance_km)
        } else if ((product as any).distance_km != null && Number.isFinite(Number((product as any).distance_km))) {
            distanceKm = Number((product as any).distance_km)
        } else if (userCoords?.lat != null && userCoords?.lng != null && storeLat != null && storeLng != null) {
            const uLat = Number(userCoords.lat)
            const uLng = Number(userCoords.lng)
            if (Number.isFinite(uLat) && Number.isFinite(uLng)) {
                distanceKm = Number(calculateDistance({ lat: uLat, lng: uLng }, { lat: storeLat, lng: storeLng }).toFixed(1))
            }
        }
    }

    const distanceLabel = !isBroadScope && distanceKm != null
        ? formatDistanceLabel(distanceKm)
        : (!isBroadScope ? (resolvedPartner?.distance_km_formatted || (product as any).distance_km_formatted || distance || null) : null)

    const metaDistanceLabel = isBroadScope
        ? locationLabel
        : (preferCityLabel ? (locationLabel || distanceLabel) : distanceLabel)

    const rawDeliverySettings = partner?.delivery_settings || (product as any).delivery_settings || null
    const deliverySettings = Array.isArray(rawDeliverySettings) ? rawDeliverySettings[0] : rawDeliverySettings
    const isDeliveryEnabled = deliverySettings?.is_delivery_enabled !== false && deliverySettings?.isDeliveryEnabled !== false
    const isPickupEnabled = deliverySettings?.is_pickup_enabled !== false && deliverySettings?.isPickupEnabled !== false
    const showDeliveryTime = !isBroadScope && itemType === "produto" && isDeliveryEnabled

    const pickupLabel = useMemo(() => {
        if (itemType !== "produto" || isDeliveryEnabled || !isPickupEnabled) return null
        const availVal = Number((product as any).availability_value ?? (product as any).availabilityValue ?? 0)
        if (availVal > 0) {
            const rawUnit = String((product as any).availability_unit ?? (product as any).availabilityUnit ?? "minutos").trim().toLowerCase()
            if (rawUnit.startsWith("min")) {
                return `Retire em ${availVal} ${availVal === 1 ? "minuto" : "minutos"}`
            }
            if (rawUnit.startsWith("hor") || rawUnit === "h") {
                return `Retire em ${availVal} ${availVal === 1 ? "hora" : "horas"}`
            }
            if (rawUnit.startsWith("dia")) {
                return `Retire em ${availVal} ${availVal === 1 ? "dia" : "dias"}`
            }
            return `Retire em ${availVal} ${rawUnit}`
        }
        return "Retire em 30 minutos"
    }, [itemType, isDeliveryEnabled, isPickupEnabled, (product as any).availability_value, (product as any).availabilityValue, (product as any).availability_unit, (product as any).availabilityUnit])

    // Check if seller is outside the delivery radius
    const maxDeliveryKm = getEffectiveDeliveryRadiusLimit(deliverySettings)
    const outOfRadius = isDeliveryEnabled
        && itemType === "produto"
        && distanceKm != null
        && distanceKm > maxDeliveryKm

    const deliveryTime = (showDeliveryTime && !outOfRadius)
        ? (distanceKm != null ? estimateAverageDeliveryTime(distanceKm) : ((product as any).delivery_time_formatted || partner?.delivery_time_formatted ? formatAverageDeliveryTimeFromRange((product as any).delivery_time_formatted || partner?.delivery_time_formatted) : null))
        : null

    const rawFee = outOfRadius ? null : (estimateDeliveryFeeLabel({
        distanceKm,
        baseFee: deliverySettings?.base_fee ?? deliverySettings?.baseFee,
        includedKm: deliverySettings?.included_km ?? deliverySettings?.includedKm,
        extraKmPrice: deliverySettings?.extra_km_price ?? deliverySettings?.extraKmPrice,
        maxDeliveryKm: deliverySettings?.max_delivery_km ?? deliverySettings?.maxDeliveryKm,
        isDeliveryEnabled,
        deliveryPayer: deliverySettings?.delivery_payer ?? deliverySettings?.deliveryPayer,
    }) || partner?.delivery_fee_formatted || (product as any).delivery_fee_formatted || (!isDeliveryEnabled ? "Retirada grátis" : null))

    const isFreeDelivery = rawFee ? (rawFee.toLowerCase().includes("grátis") || rawFee.toLowerCase().includes("gratis")) : false
    const baseFeeValue = Number(deliverySettings?.base_fee ?? deliverySettings?.baseFee ?? 0)
    const extraKmPriceValue = Number(deliverySettings?.extra_km_price ?? deliverySettings?.extraKmPrice ?? 0)
    const hasVariableDistanceFee = Number.isFinite(extraKmPriceValue) && extraKmPriceValue > 0
    const deliveryFeeLabel = outOfRadius
        ? null
        : (isFreeDelivery
            ? (isDeliveryEnabled ? "Entrega grátis" : "Retirada grátis")
            : (itemType === "produto" && distanceKm == null && isDeliveryEnabled && baseFeeValue > 0 && hasVariableDistanceFee
                ? `Entrega a partir de ${formatCurrency(baseFeeValue)}`
                : rawFee))

    const serviceDuration = itemType === "servico"
        ? formatServiceDuration((product as any).duration_minutes ?? (product as any).durationMinutes ?? (product as any).duration)
        : null

    const preloadedPromos = (product as any)._promotions || preloadedPromotions

    const [activePromotions, setActivePromotions] = useState<any[]>(() => {
        if (preloadedPromos) return preloadedPromos
        if (partnerId && promotionsValueCache[partnerId]) {
            return promotionsValueCache[partnerId]
        }
        return []
    })

    useEffect(() => {
        if (preloadedPromos) {
            setActivePromotions(preloadedPromos)
            return
        }
        if (!partnerId || promotionsValueCache[partnerId]) {
            return
        }
        getCachedPartnerPromotions(partnerId).then((promos) => {
            if (promos && promos.length > 0) {
                setActivePromotions(promos)
            }
        })
    }, [partnerId, preloadedPromos])

    const variantLowestPrice = useMemo(() => {
        const variants = (product as any).product_variants || (product as any).variants
        if (!variants || variants.length === 0) {
            if ((product as any).fallback_variant_price != null && Number((product as any).fallback_variant_price) > 0) {
                return Number((product as any).fallback_variant_price)
            }
            return null
        }
        const activeVariants = variants.filter((v: any) => v.is_active !== false)
        if (activeVariants.length === 0) {
            if ((product as any).fallback_variant_price != null && Number((product as any).fallback_variant_price) > 0) {
                return Number((product as any).fallback_variant_price)
            }
            return null
        }
        const basePrice = Number(product.originalPrice) || Number(product.price) || 0
        const prices = activeVariants
            .map((v: any) => {
                const adj = Number(v.price_adjustment ?? v.price ?? 0)
                if (adj > 0) return adj
                return basePrice > 0 ? basePrice : 0
            })
            .filter((p: number) => p > 0)

        if (prices.length > 0) {
            return Math.min(...prices)
        }
        if ((product as any).fallback_variant_price != null && Number((product as any).fallback_variant_price) > 0) {
            return Number((product as any).fallback_variant_price)
        }
        return null
    }, [(product as any).product_variants, (product as any).variants, (product as any).fallback_variant_price, product.price, product.originalPrice])

    const pricing = useMemo(() => {
        const hasVariants = !!(product as any).product_variants?.length || !!(product as any).variants?.length || !!(product as any).fallback_variant_price
        const basePrice = Number(product.originalPrice) || Number(product.price) || 0
        const effectivePrice = (hasVariants && variantLowestPrice !== null && (basePrice === 0 || variantLowestPrice > 0))
            ? (basePrice > 0 && !hasVariants ? basePrice : variantLowestPrice)
            : (basePrice > 0 ? basePrice : (variantLowestPrice || 0))
        const individualPromo = hasVariants ? null : (product.originalPrice ? Number(product.price) : null)
        return computeItemDisplayPrice(
            effectivePrice,
            individualPromo,
            activePromotions,
            { productId: itemType === "produto" ? product.id : undefined, serviceId: itemType === "servico" ? product.id : undefined, categoryId: (product as any).category_id || undefined },
        )
    }, [activePromotions, product.price, product.originalPrice, product.id, itemType, (product as any).category_id, variantLowestPrice, (product as any).product_variants, (product as any).variants, (product as any).fallback_variant_price])

    const buyXPayYPromo = useMemo(() => {
        return findApplicableBuyXPayYPromotion(activePromotions, {
            productId: itemType === "produto" ? product.id : undefined,
            serviceId: itemType === "servico" ? product.id : undefined,
            categoryId: (product as any).category_id || undefined,
        })
    }, [activePromotions, product.id, itemType, (product as any).category_id])

    const displayPrice = pricing.bestPrice
    const referencePrice = pricing.referencePrice
    const discountPercent = pricing.discountPercent

    const itemUrl = itemType === "plano"
        ? getPlanUrl(product, product.partners)
        : (itemType === "servico"
            ? getServiceUrl(product, product.partners)
            : getProductUrl(product, product.partners))

    let frequencyText = ""
    const planFrequencyType = (product as any).frequency_type || (product as any).frequencyType
    if (itemType === "plano" && planFrequencyType) {
        const freq = planFrequencyType
        if (freq === "monthly") frequencyText = "/mês"
        else if (freq === "weekly") frequencyText = "/sem"
        else if (freq === "yearly") frequencyText = "/ano"
        else if (freq === "daily") frequencyText = "/dia"
    }

    const showPrice = (product as any).show_price_in_store !== false
    const badgeLabel = (product as any)._badgeLabel as string | undefined
    const badgeVariant = (product as any)._badgeVariant as string | undefined
    const timeLeft = (product as any)._timeLeft as string | undefined
    const salesCount = Number((product as any)._sales ?? (product as any).sales_last_30_days ?? (product as any).sales ?? 0) || 0

    return (
        <div className={`relative group/card h-full shrink-0 ${className}`}>
            <IntentPrefetchLink
                href={itemUrl}
                className="block h-full flex-col hover:no-underline"
            >
                <div className="relative mb-3 overflow-hidden rounded-[16px] border border-gray-100 bg-brand-gray aspect-square dark:border-dark-border dark:bg-dark-border/30">
                    <img
                        src={imageUrl || "/images/Placeholder.png"}
                        alt={product.name}
                        className="w-full h-full object-cover transition-transform duration-500"
                        loading={priority ? "eager" : "lazy"}
                        decoding={priority ? "sync" : "async"}
                        fetchPriority={priority ? "high" : "auto"}
                    />
                    <div className="absolute top-2 left-2 z-10 flex gap-1.5 flex-wrap max-w-[80%]">
                        {!hidePromoBadge && showPrice && pricing.badgeVariant && (
                            <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] text-[10px] font-bold uppercase text-white shadow-sm tracking-wider whitespace-nowrap bg-brand-green">
                                <span>{pricing.discountPercent}% OFF</span>
                            </div>
                        )}
                        {!hidePromoBadge && showPrice && buyXPayYPromo && (
                            <div className="flex items-center gap-1 px-2 py-0.5 rounded-[4px] text-[10px] font-bold uppercase text-white shadow-sm tracking-wider whitespace-nowrap bg-brand-orange">
                                <span>{buyXPayYPromo.label}</span>
                            </div>
                        )}
                        {timeLeft && (
                            <div className={`flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] text-[10px] font-semibold uppercase text-white tracking-wider whitespace-nowrap bg-[#ffa503]`}>
                                <EnergyIcon className="w-3 h-3 shrink-0" />
                                {timeLeft}
                            </div>
                        )}
                        {badgeLabel && badgeVariant === "green" && (
                            <div className={`flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] text-[10px] font-semibold uppercase text-white tracking-wider whitespace-nowrap bg-brand-dark`}>
                                {badgeLabel}
                            </div>
                        )}
                        {badgeLabel && badgeVariant === "purple" && (
                            <div className={`flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] text-[10px] font-semibold uppercase text-white tracking-wider whitespace-nowrap bg-purple-600`}>
                                {badgeLabel}
                            </div>
                        )}
                        {badgeLabel && badgeVariant === "blue" && (
                            <div className={`flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] text-[10px] font-semibold uppercase text-white tracking-wider whitespace-nowrap bg-[#2968c8]`}>
                                {badgeLabel}
                            </div>
                        )}
                        {badgeLabel && badgeVariant === "red" && (
                            <div className={`flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] text-[10px] font-semibold uppercase text-white tracking-wider whitespace-nowrap bg-[#e11d48]`}>
                                <ClockIcon className="w-3 h-3 shrink-0" />
                                {badgeLabel}
                            </div>
                        )}
                    </div>
                    {itemType !== "plano" && (
                        <CardFavoriteButton productId={product.id} itemType={itemType} partnerUserId={partnerUserId} />
                    )}
                </div>

                <div className="px-1">
                    {/* Availability info for services - moved above title */}
                    {itemType === "servico" && (product as any)._availability && (
                        <div className="mb-2">
                            <div className="flex flex-wrap items-center gap-1 text-[11px] leading-tight">
                                <span
                                    className={
                                        (product as any)._availability.status === "available"
                                            ? "text-brand-green font-semibold truncate"
                                            : (product as any)._availability.status === "closed"
                                                ? "text-brand-orange font-medium truncate"
                                                : "text-brand-inactive-text dark:text-dark-body font-medium truncate"
                                    }
                                >
                                    {(product as any)._availability.availableSlots?.length > 0
                                        ? `${(product as any)._availability.label} · ${(product as any)._availability.availableSlots.slice(0, 2).join(", ")}`
                                        : (product as any)._availability.label}
                                </span>
                            </div>
                        </div>
                    )}

                    <h3 className="text-sm md:text-[15px] font-normal text-brand-dark line-clamp-2 min-h-[2.5em] mb-1.5 dark:text-dark-heading">
                        {product.name}
                    </h3>

                    {!hideSalesCount && salesCount > 0 && (
                        <p className="text-[11px] text-brand-inactive-text leading-tight mb-2 dark:text-dark-body">
                            {salesCount} vendidos
                        </p>
                    )}

                    <div className="flex justify-between items-center">
                        <div className="flex flex-col">
                            {showPrice && referencePrice && (
                                <span className="text-xs text-brand-inactive-text line-through dark:text-dark-body">
                                    {formatCurrency(referencePrice)}
                                </span>
                            )}
                            <div className="flex items-center gap-1.5">
                                <span className="text-base font-bold text-brand-dark leading-tight dark:text-dark-heading">
                                    {!showPrice ? (
                                        "Preço sob consulta"
                                    ) : (
                                        <>
                                            {itemType === "servico" && (product as any).price_type === "starting_at" ? "A partir de " : ""}
                                            {formatCurrency(displayPrice)}
                                            {frequencyText || (itemType === "servico" ? getBillingUnitSuffix((product as any).billing_unit) : "")}
                                        </>
                                    )}
                                </span>
                            </div>
                        </div>

                        {(product.rating ?? 0) > 0 && (
                            <div className="flex items-center gap-0.5">
                                <StarIcon size={12} className="text-brand-green fill-brand-green" />
                                <span className="text-[11px] font-bold text-brand-dark dark:text-dark-heading">{Number(product.rating).toFixed(1)}</span>
                            </div>
                        )}
                    </div>

                    {showSeller && <div className="border-t border-gray-100 my-2 dark:border-dark-border" />}

                    {showSeller && (
                        <div className="flex items-center gap-2 pt-0.5">
                            <UserProfileImage
                                fullName={sellerName}
                                imageUrl={partnerImageUrl && !partnerImageUrl.includes("Placeholder.png") ? partnerImageUrl : null}
                                className="w-7 h-7 border border-brand-gray shrink-0 dark:border-dark-border"
                            />
                            <div className="flex flex-col min-w-0 flex-1">
                                <p className="text-[11px] md:text-xs text-brand-dark font-semibold truncate leading-tight dark:text-dark-heading">
                                    {sellerName}
                                </p>
                                {locationOnly ? (
                                    <div className="flex flex-col gap-0.5 mt-0.5">
                                        {(metaDistanceLabel || locationLabel) && (
                                            <div className="flex items-center gap-1 text-[10px] md:text-[11px] text-brand-inactive-text dark:text-dark-body truncate">
                                                <span className="shrink-0">{metaDistanceLabel || locationLabel}</span>
                                                {itemType === "servico" && serviceDuration && (
                                                    <>
                                                        <span className="w-0.5 h-0.5 rounded-full bg-gray-400 dark:bg-gray-500 shrink-0" />
                                                        <span className="font-medium text-brand-dark dark:text-dark-heading shrink-0">{serviceDuration}</span>
                                                    </>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                ) : isBroadScope ? (
                                    <div className="flex flex-col gap-0.5 mt-0.5">
                                        <div className="flex items-center gap-1 text-[10px] md:text-[11px] text-brand-inactive-text dark:text-dark-body truncate">
                                            {locationLabel && (
                                                <span className="shrink-0">{locationLabel}</span>
                                            )}
                                            {itemType === "servico" && serviceDuration && (
                                                <>
                                                    {locationLabel && <span className="w-0.5 h-0.5 rounded-full bg-gray-400 dark:bg-gray-500 shrink-0" />}
                                                    <span className="font-medium text-brand-dark dark:text-dark-heading shrink-0">{serviceDuration}</span>
                                                </>
                                            )}
                                            {itemType === "produto" && deliveryFeeLabel && isFreeDelivery && (
                                                <>
                                                    {locationLabel && <span className="w-0.5 h-0.5 rounded-full bg-gray-400 dark:bg-gray-500 shrink-0" />}
                                                    <span className="shrink-0 font-medium text-brand-green font-bold">{deliveryFeeLabel}</span>
                                                </>
                                            )}
                                            {!locationLabel && !serviceDuration && (!deliveryFeeLabel || !isFreeDelivery) && (
                                                <span>{sellerLabel || "Pronta entrega"}</span>
                                            )}
                                        </div>
                                    </div>
                                ) : itemType === "servico" ? (
                                    <div className="flex flex-col gap-0.5 mt-0.5">
                                        {serviceDuration && (
                                            <div className="flex items-center gap-1 text-[10px] md:text-[11px] text-brand-inactive-text dark:text-dark-body truncate">
                                                <span className="font-medium text-brand-dark dark:text-dark-heading shrink-0">{serviceDuration}</span>
                                            </div>
                                        )}
                                    </div>
                                ) : itemType === "produto" ? (
                                    <div className="flex items-center gap-1 text-[10px] md:text-[11px] text-brand-inactive-text dark:text-dark-body truncate mt-0.5">
                                        {pickupLabel ? (
                                            <span className="font-medium text-brand-dark dark:text-dark-heading shrink-0">{pickupLabel}</span>
                                        ) : (
                                            <>
                                                {deliveryTime && (
                                                    <span className="inline-flex items-center gap-1 font-medium text-brand-dark dark:text-dark-heading shrink-0">
                                                        <img
                                                            src="/images/Capacate.png"
                                                            alt=""
                                                            aria-hidden="true"
                                                            className="w-3.5 h-3.5 object-contain shrink-0"
                                                        />
                                                        {deliveryTime}
                                                    </span>
                                                )}
                                                {deliveryTime && deliveryFeeLabel && (
                                                    <span className="w-0.5 h-0.5 rounded-full bg-gray-400 dark:bg-gray-500 shrink-0" />
                                                )}
                                                {deliveryFeeLabel ? (
                                                    <span className={`shrink-0 font-medium ${isFreeDelivery ? "text-brand-green font-bold" : ""}`}>
                                                        {deliveryFeeLabel}
                                                    </span>
                                                ) : !deliveryTime ? (
                                                    <span>Entrega a combinar</span>
                                                ) : null}
                                            </>
                                        )}
                                    </div>
                                ) : (
                                    <div className="flex items-center gap-1 text-[10px] md:text-[11px] text-brand-inactive-text dark:text-dark-body truncate mt-0.5">
                                        {metaDistanceLabel && (
                                            <span className="shrink-0">{metaDistanceLabel}</span>
                                        )}
                                        {!metaDistanceLabel && (
                                            <span>{sellerLabel || "Pronta entrega"}</span>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </IntentPrefetchLink>
        </div>
    );
});

interface ProductCarouselProps {
    title: string
    subtitle?: string
    products: any[]
    seeMoreLink?: string
    userCoords?: { lat: number; lng: number } | null
    isVitrineSection?: boolean
}

export const ProductCarousel: React.FC<ProductCarouselProps> = ({
    title,
    subtitle,
    products,
    seeMoreLink = "#",
    userCoords,
    isVitrineSection
}) => {
    if (isVitrineSection) {
        return (
            <section className="mx-auto mb-12 md:mb-16 max-w-[1400px] overflow-hidden">
                <div className="flex items-end justify-between px-4 lg:px-0">
                    <div>
                        <h2 className="text-lg lg:text-2xl font-medium text-brand-dark mb-6 dark:text-dark-heading">{title}</h2>
                        {subtitle && <p className="text-brand-inactive-text text-sm md:text-base dark:text-dark-body">{subtitle}</p>}
                    </div>
                    <Link
                        href={seeMoreLink}
                        prefetch={false}
                        className="hidden md:flex font-bold text-brand-green hover:underline text-sm mb-1 items-center gap-1"
                    >
                        Exibir mais <ChevronRightIcon size={16} />
                    </Link>
                </div>

                <div className="flex overflow-x-auto gap-4 md:gap-6 px-4 lg:px-0 scrollbar-hide pb-4 snap-x snap-mandatory">
                    {products.map((store: any) => {
                        const storeSlug = store.slug || store.store_name?.toLowerCase().replace(/\s+/g, "-") || store.id
                        const storeUrl = getStoreUrl({ id: store.id, short_id: store.short_id, slug: store.slug, store_name: store.store_name, city: store.city, state: store.state })

                        const storeImage = store.store_avatar || store.store_image_url
                        const imgUrl = storeImage ? getR2ImageUrl(storeImage, "thumb") : "/images/Placeholder.png"

                        return (
                            <IntentPrefetchLink
                                key={store.id}
                                href={storeUrl}
                                className="w-[180px] md:w-[220px] shrink-0 snap-start block hover:no-underline"
                            >
                                <div className="flex flex-col items-center gap-3 p-4 rounded-[16px] border border-gray-100 bg-white hover:shadow-md transition-all h-full dark:border-dark-border dark:bg-dark-surface">
                                    <div className="w-20 h-20 md:w-24 md:h-24 rounded-full overflow-hidden border-2 border-gray-100 bg-brand-gray shrink-0 dark:border-dark-border dark:bg-dark-border/30">
                                        <img
                                            src={imgUrl}
                                            alt={store.store_name || "Loja"}
                                            className="w-full h-full object-cover"
                                            loading="lazy"
                                            decoding="async"
                                        />
                                    </div>
                                    <div className="text-center min-w-0 w-full">
                                        <p className="text-sm md:text-[15px] font-semibold text-brand-dark truncate dark:text-dark-heading">
                                            {store.store_name || "Loja"}
                                        </p>
                                        {(store.rating ?? 0) > 0 && (
                                            <div className="flex items-center justify-center gap-1 mt-1">
                                                <StarIcon size={12} className="text-brand-green fill-brand-green" />
                                                <span className="text-xs font-bold text-brand-dark dark:text-dark-heading">{Number(store.rating).toFixed(1)}</span>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </IntentPrefetchLink>
                        )
                    })}
                </div>
            </section>
        )
    }

    return (
        <section className="mx-auto mb-12 md:mb-16 max-w-[1400px] overflow-hidden">
            <div className="flex items-end justify-between px-4 lg:px-0">
                <div>
                    <h2 className="text-lg lg:text-2xl font-medium text-brand-dark mb-6 dark:text-dark-heading">{title}</h2>
                    {subtitle && <p className="text-brand-inactive-text text-sm md:text-base dark:text-dark-body">{subtitle}</p>}
                </div>
                <Link
                    href={seeMoreLink}
                    prefetch={false}
                    className="hidden md:flex font-bold text-brand-green hover:underline text-sm mb-1 items-center gap-1"
                >
                    Exibir mais <ChevronRightIcon size={16} />
                </Link>
            </div>

            <div className="flex overflow-x-auto gap-4 md:gap-6 px-4 lg:px-0 scrollbar-hide pb-4 snap-x snap-mandatory">
                {products.map((product) => (
                    <ItemCard key={product.id} product={product} userCoords={userCoords} />
                ))}
            </div>
        </section>
    );
};

export const HorizontalCarousel = ({
    title,
    subtitle,
    items,
    renderItem,
    onSeeAll,
    seeAllHref,
    banner,
    itemWidthClass = "w-[230px]"
}: {
    title: string
    subtitle?: string
    items: any[]
    renderItem: (item: any) => React.ReactNode
    onSeeAll?: () => void
    seeAllHref?: string
    banner?: {
        title: string
        subtitle?: string
        gradient: string
        imageUrl?: string
        link?: string
    }
    itemWidthClass?: string
}) => {
    const scrollContainerRef = useRef<HTMLDivElement>(null)
    const [showLeftArrow, setShowLeftArrow] = useState(false)
    const [showRightArrow, setShowRightArrow] = useState(false)
    const [showLeftShadow, setShowLeftShadow] = useState(false)
    const [showRightShadow, setShowRightShadow] = useState(false)

    const checkScroll = () => {
        const el = scrollContainerRef.current
        if (el) {
            const hasLeftScroll = el.scrollLeft > 2
            const hasRightScroll = el.scrollLeft + el.clientWidth < el.scrollWidth - 5
            setShowLeftArrow(hasLeftScroll)
            setShowRightArrow(hasRightScroll)
            setShowLeftShadow(hasLeftScroll)
            setShowRightShadow(hasRightScroll)
        }
    }

    useEffect(() => {
        const el = scrollContainerRef.current
        if (!el || typeof window === "undefined" || window.innerWidth < 1024) return

        checkScroll()
        let rafId: number
        let debounceTimer: ReturnType<typeof setTimeout>
        const handleScroll = () => {
            cancelAnimationFrame(rafId)
            rafId = requestAnimationFrame(checkScroll)
        }
        const handleResize = () => {
            clearTimeout(debounceTimer)
            debounceTimer = setTimeout(checkScroll, 150)
        }
        el.addEventListener("scroll", handleScroll, { passive: true })
        window.addEventListener("resize", handleResize, { passive: true })

        const timer = setTimeout(checkScroll, 500)

        return () => {
            el.removeEventListener("scroll", handleScroll)
            window.removeEventListener("resize", handleResize)
            clearTimeout(timer)
            cancelAnimationFrame(rafId)
            clearTimeout(debounceTimer)
        }
    }, [items])

    const scroll = (direction: 'left' | 'right') => {
        const el = scrollContainerRef.current
        if (el) {
            const scrollAmount = el.clientWidth * 0.75
            el.scrollBy({
                left: direction === 'left' ? -scrollAmount : scrollAmount,
                behavior: 'smooth'
            })
        }
    }

    if (!items || items.length === 0) return null

    return (
        <div className="mb-10 w-full animate-fade-in">
            <FormSection
                title={title}
                description={subtitle}
                headerRight={
                    <div className="flex items-center gap-2">
                        {seeAllHref ? (
                            <Button
                                asChild
                                variant="link"
                                className="text-xs px-2 py-1 select-none"
                            >
                                <Link href={seeAllHref} prefetch={false}>
                                    Ver tudo
                                </Link>
                            </Button>
                        ) : onSeeAll ? (
                            <Button
                                variant="link"
                                onClick={onSeeAll}
                                className="text-xs px-2 py-1 select-none"
                            >
                                Ver tudo
                            </Button>
                        ) : null}
                        <div className="hidden lg:flex items-center gap-1">
                            {showLeftArrow && (
                                <Button
                                    onClick={() => scroll('left')}
                                    aria-label="Anterior"
                                    variant="filled"
                                    size="icon"
                                    className="!w-8 !h-8"
                                >
                                    <ChevronLeftIcon size={16} />
                                </Button>
                            )}
                            {showRightArrow && (
                                <Button
                                    onClick={() => scroll('right')}
                                    aria-label="Próximo"
                                    variant="filled"
                                    size="icon"
                                    className="!w-8 !h-8"
                                >
                                    <ChevronRightIcon size={16} />
                                </Button>
                            )}
                        </div>
                    </div>
                }
            />

            <div className="relative">
                <div
                    ref={scrollContainerRef}
                    className="flex gap-4 overflow-x-auto scrollbar-none snap-x snap-mandatory scroll-smooth pb-3 px-1"
                    style={{ scrollbarWidth: 'none', msOverflowStyle: 'none', WebkitOverflowScrolling: 'touch' }}
                >
                    {banner && (
                        <div className="snap-start shrink-0 w-[170px] h-auto">
                            <a
                                href={banner.link || '#'}
                                className={`flex flex-col items-center justify-center text-center p-4 rounded-[16px] w-full h-full min-h-[250px] bg-gradient-to-br ${banner.gradient} text-white hover:scale-[1.02] transition-all duration-300 shadow-md`}
                            >
                                {banner.imageUrl ? (
                                    <img src={banner.imageUrl} alt={banner.title} className="w-full h-full object-cover rounded-[16px]" />
                                ) : (
                                    <div className="flex flex-col items-center gap-3">
                                        <span className="font-extrabold text-xl leading-tight whitespace-pre-line">{banner.title}</span>
                                        {banner.subtitle && (
                                            <span className="text-xs font-medium opacity-90">{banner.subtitle}</span>
                                        )}
                                    </div>
                                )}
                            </a>
                        </div>
                    )}
                    {items.map((item, idx) => (
                        <div key={idx} className={`snap-start shrink-0 ${itemWidthClass}`}>
                            {renderItem(item)}
                        </div>
                    ))}
                </div>

                {/* Subtle edge shadows to indicate horizontal scrolling */}
                {showLeftShadow && (
                    <div
                        className="absolute left-0 top-0 bottom-0 w-8 pointer-events-none"
                        style={{
                            boxShadow: 'inset 2px 0 12px -4px rgba(0,0,0,0.05)',
                            zIndex: 10,
                        }}
                        aria-hidden="true"
                    />
                )}
                {showRightShadow && (
                    <div
                        className="absolute right-0 top-0 bottom-0 w-8 pointer-events-none"
                        style={{
                            boxShadow: 'inset -2px 0 12px -4px rgba(0,0,0,0.05)',
                            zIndex: 10,
                        }}
                        aria-hidden="true"
                    />
                )}
            </div>
        </div>
    )
};
