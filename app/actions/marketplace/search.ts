"use server"

import { getAdminClient } from "@/lib/supabase/admin"
import { redis } from "@/lib/redis"
import { RateLimitCategory } from "@/lib/rate-limiter"
import { requireRateLimit } from "@/lib/security/require-rate-limit"
import { unstable_cache } from "next/cache"
import { cache } from "react"
import { MarketplaceSearchType } from "@/lib/types/marketplace"
import { getCurrentUser } from "@/lib/auth/server-user"
import { getMarketplaceHomeSessionData } from "@/lib/data/user"
import { enrichMarketplaceDistance, calculateDistance } from "@/lib/services/location.service"
import { resolveCityAndStateFromSlug } from "./products"
import { normalizeSearchQuery } from "@/lib/search/normalize"
import { parseSearchIntent, type ParsedSearchIntent } from "@/lib/search/intent-parser"
import { buildProximityRings, type ProximityRingsResult } from "@/lib/search/proximity-rings"
import { enrichServicesWithAvailability } from "@/lib/search/service-availability"
import { resolveAiSearchIntent } from "@/lib/search/ai-intent-fallback"
import { applySellerDiversity, calcCategoryBrowseScore, rankMarketplaceItems } from "@/lib/marketplace/ranking"
import { recordMarketplaceSearchTelemetry } from "@/lib/services/analytics.service"
import { getVariantFinalPrice } from "@/lib/services/variant-pricing"
import { traceRequestPhase } from "@/lib/observability/request-trace"

const FTS_RPC_CACHE_TTL_MS = 60_000
const FTS_RPC_CACHE_MAX = 300
const ftsRpcCache = new Map<string, { data: any[]; expiresAt: number }>()
const inFlightFtsRpc = new Map<string, Promise<{ data: any; error: any; usedFallback: boolean }>>()

function extractFirstVariantFallback(variants: any[] | null | undefined, basePrice?: number) {
    if (!variants || variants.length === 0) return { fallback_variant_image: null, fallback_variant_price: null }
    const activeVariants = variants.filter((v: any) => v.is_active !== false)
    const withImage = activeVariants.find((v: any) => v.variant_options?.image) || variants.find((v: any) => v.variant_options?.image)
    const image = withImage?.variant_options?.image || null

    const prices = (activeVariants.length > 0 ? activeVariants : variants)
        .map((v: any) => Number(v.price_adjustment || 0))
        .filter((p: number) => p > 0)

    const lowestPrice = prices.length > 0 ? Math.min(...prices) : null

    return { fallback_variant_image: image, fallback_variant_price: lowestPrice }
}

// ─── Badges de vitrine (Últimos N / Destaque / promoções) ──────────────────
// Mesma lógica centralizada em lib/marketplace/badges.ts para que o ItemCard
// renderize badges consistentes no /explorar, na home e nas lojas.

async function decorateExploreItems(
    items: any[],
    options: { includePromotions?: boolean; userId?: string | null } = {}
): Promise<any[]> {
    if (!Array.isArray(items) || items.length === 0) return items

    // Clona produtos: os arrays podem ser compartilhados com o searchMemoryCache
    // e não podem ser mutados com badges de um usuário específico.
    const cloned = items.map((item) => {
        if (!item || item.itemType !== "produto") return item
        return {
            ...item,
            _sales: item._sales !== undefined ? item._sales : (Number(item.sales_last_30_days ?? 0) || 0),
        _stock: item._stock !== undefined ? item._stock : (Number(item.stock_available ?? item.stock_quantity ?? 0) || 0),
        }
    })

    let userId: string | null = options.userId !== undefined ? options.userId : null
    if (options.userId === undefined) {
        try {
            const user = await getCurrentUser()
            userId = user?.id ?? null
        } catch { }
    }

    const { applyMarketplaceBadges } = await import("@/lib/marketplace/badges")
    const decorated = applyMarketplaceBadges(cloned, {
        userId,
        maxHighlights: 4,
        maxHighlightRatio: 0.05,
        onePerStore: true,
    })

    if (options.includePromotions) {
        try {
            const partnerIds = new Set<string>()
            for (const item of decorated) {
                if (!item || item.itemType !== "produto") continue
                if (item._campaignPromotionsResolved) continue
                const raw = Array.isArray(item.partners) ? item.partners[0] : item.partners
                if (raw?.id) partnerIds.add(String(raw.id))
            }
            if (partnerIds.size > 0) {
                const { listActivePromotionsForPartnersAction } = await import("@/app/actions/shared/promotions")
                const promoMap = await listActivePromotionsForPartnersAction([...partnerIds])
                if (promoMap.size > 0) {
                    for (const item of decorated) {
                        if (!item || item.itemType !== "produto") continue
                        const raw = Array.isArray(item.partners) ? item.partners[0] : item.partners
                        const promos = raw?.id ? promoMap.get(String(raw.id)) : undefined
                        if (promos && promos.length > 0) item._promotions = promos
                    }
                }
            }
        } catch { /* promoções de campanha são best-effort */ }
    }

    for (const item of decorated) {
        if (item?._campaignPromotionsResolved) delete item._campaignPromotionsResolved
    }

    return decorated
}

function applyShowcasePenalty(items: any[]): any[] {
    const active: any[] = []
    const inactive: any[] = []
    for (const item of items) {
        const rawStore = Array.isArray(item.stores) ? item.stores[0] : item.stores
        if (rawStore?.is_showcase_active === false) {
            inactive.push(item)
        } else {
            active.push(item)
        }
    }
    return [...active, ...inactive]
}

function normalizePlan(item: any) {
    const rawPartner = Array.isArray(item.partners) ? item.partners[0] : item.partners
    const rawStore = Array.isArray(item.stores) ? item.stores[0] : item.stores
    const storeAddr = rawStore?.addresses?.[0] || rawPartner?.addresses?.[0]
    const storeImage = rawStore?.logo_url
    const partner = rawPartner ? {
        ...rawPartner,
        store_name: rawStore?.name,
        slug: rawStore?.slug,
        store_avatar: storeImage || "/images/Placeholder.png",
        store_image_url: storeImage,
        city: storeAddr?.city || null,
        state: storeAddr?.state || null,
        neighborhood: storeAddr?.neighborhood || null
    } : null

    let computedPrice = 0
    let firstImage: string | null = null

    if (item.recurring_plan_items && Array.isArray(item.recurring_plan_items)) {
        for (const planItem of item.recurring_plan_items) {
            const qty = Number(planItem.quantity || 1)
            let itemPrice = Number(planItem.unit_price || 0)

            if (itemPrice <= 0) {
                if (planItem.item_type === 'product' && planItem.products) {
                    itemPrice = Number(planItem.products.price || 0)
                } else if (planItem.item_type === 'service' && planItem.services) {
                    itemPrice = Number(planItem.services.price || 0)
                }
            }
            computedPrice += qty * itemPrice

            if (!firstImage) {
                if (planItem.item_type === 'product' && planItem.products) {
                    const imgs = planItem.products.images
                    if (Array.isArray(imgs) && imgs.length > 0) {
                        firstImage = imgs[0]
                    } else if (planItem.products.video_thumbnail) {
                        firstImage = planItem.products.video_thumbnail
                    }
                } else if (planItem.item_type === 'service' && planItem.services) {
                    const imgs = planItem.services.images
                    if (Array.isArray(imgs) && imgs.length > 0) {
                        firstImage = imgs[0]
                    } else if (planItem.services.video_thumbnail) {
                        firstImage = planItem.services.video_thumbnail
                    }
                }
            }
        }
    }

    // Prioriza a imagem principal cadastrada no próprio plano recorrente; fallback para o primeiro item (produto/serviço) ou logo da loja
    const ownImages = (Array.isArray(item.images) ? item.images : [])
        .filter((img: any): img is string => typeof img === "string" && img.trim().length > 0)
    const fallbackImage = firstImage || rawStore?.logo_url || "/images/Placeholder.png"
    const finalImages = ownImages.length > 0 ? ownImages : [fallbackImage]

    const planRep = Number(rawStore?.marketplace_reputation || 0)
    return {
        id: item.id,
        short_id: item.short_id || null,
        name: item.name,
        description: item.description,
        price: computedPrice,
        images: finalImages,
        moderation_status: item.moderation_status || null,
        moderation_reason: item.moderation_reason || null,
        itemType: 'plano',
        partners: partner,
        frequency_type: item.frequency_type,
        frequency_interval: item.frequency_interval,
        created_at: item.created_at,
        subcategoryName: null,
        marketplace_score: Number(item.marketplace_score || 0),
        signups_last_30_days: Number(item.signups_last_30_days || 0),
        signups_last_7_days: Number(item.signups_last_7_days || 0),
        total_signups: Number(item.total_signups || 0),
        views_count: Number(item.views_count || 0),
        favorites_count: Number(item.favorites_count || 0),
        marketplace_reputation: planRep,
        seller_reputation: planRep,
    }
}

const cityCoordsCache = new Map<string, { lat: number; lng: number } | null>()
const cityCoordsInflight = new Map<string, Promise<{ lat: number; lng: number } | null>>()

const normalizePlaceValue = (value: string | null | undefined) =>
    (value || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim()

function pickBestAddress(primary?: any, fallback?: any): any | null {
    const toList = (val: any): any[] => (Array.isArray(val) ? val.filter(Boolean) : val ? [val] : [])
    const pick = (list: any[]): any | null => {
        if (list.length === 0) return null
        return (
            list.find((a) => a.is_default && (a.city || a.state)) ||
            list.find((a) => (a.city || a.state) && a.latitude != null && a.longitude != null) ||
            list.find((a) => a.city || a.state) ||
            list[0]
        )
    }
    return pick(toList(primary)) || pick(toList(fallback))
}

function itemDistanceKm(item: any): number {
    const distance = item?.partners?.distance_km ?? item?.distance_km
    return typeof distance === "number" && Number.isFinite(distance) ? distance : Infinity
}

/**
 * Ordena os resultados distantes usando o mesmo ranqueamento unificado do marketplace
 * (marketplace_score + popularidade + frescor + avaliação + reputação + relevância textual).
 */
function sortDistantByRankAndDistance<T>(items: T[]): T[] {
    return rankMarketplaceItems(items as any[]) as T[]
}

/**
 * A busca por cidade filtra por partner_id (RPC FTS), mas um parceiro pode ter lojas em
 * varios municipios. Itens publicados na loja de outra cidade voltariam como "locais".
 * Este filtro mantem apenas itens realmente dentro do escopo (cidade ou raio) buscado.
 */
function isItemWithinSearchScope(
    item: any,
    scope: {
        city: string | null
        state: string | null
        center: { lat: number; lng: number } | null
        radius: number | null
    }
): boolean {
    const partner = item?.partners || {}
    const lat = partner.latitude ?? item?.latitude
    const lng = partner.longitude ?? item?.longitude
    const hasCoords = lat !== null && lat !== undefined && lng !== null && lng !== undefined &&
        Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))

    if (scope.radius && scope.center && hasCoords) {
        return calculateDistance(scope.center, { lat: Number(lat), lng: Number(lng) }) <= scope.radius
    }

    if (scope.city) {
        const itemCity = normalizePlaceValue(partner.city ?? item?.city)
        if (!itemCity) return true
        if (itemCity !== normalizePlaceValue(scope.city)) return false
        const itemState = normalizePlaceValue(partner.state ?? item?.state)
        if (itemState && scope.state && itemState !== normalizePlaceValue(scope.state)) return false
    } else if (scope.state) {
        const itemState = normalizePlaceValue(partner.state ?? item?.state)
        if (!itemState || itemState !== normalizePlaceValue(scope.state)) return false
    }

    return true
}

export async function resolveCityCoordsFromSlug(cidadeSlug: string): Promise<{ lat: number; lng: number } | null> {
    if (!cidadeSlug || cidadeSlug === "brasil" || cidadeSlug.startsWith("estado-")) return null
    if (cityCoordsCache.has(cidadeSlug)) {
        return cityCoordsCache.get(cidadeSlug) || null
    }
    const inflight = cityCoordsInflight.get(cidadeSlug)
    if (inflight) return inflight

    const parts = cidadeSlug.split("-")
    const state = parts.pop()?.toUpperCase() || ""
    const targetCitySlug = parts.join("-")

    if (!state || state.length !== 2 || !targetCitySlug) {
        cityCoordsCache.set(cidadeSlug, null)
        return null
    }

    const promise = (async () => {
        try {
            const resolved = await resolveCityAndStateFromSlug(cidadeSlug)
            const dbCity = resolved?.city
            const dbState = resolved?.state || state

            if (!dbCity) {
                cityCoordsCache.set(cidadeSlug, null)
                return null
            }

            const supabase = getAdminClient()
            const { data, error } = await supabase
                .from("addresses")
                .select("latitude, longitude")
                .ilike("city", dbCity)
                .ilike("state", dbState)
                .not("latitude", "is", null)
                .limit(1)

            if (error || !data || data.length === 0) {
                cityCoordsCache.set(cidadeSlug, null)
                return null
            }
            const result = { lat: Number(data[0].latitude), lng: Number(data[0].longitude) }
            cityCoordsCache.set(cidadeSlug, result)
            return result
        } finally {
            cityCoordsInflight.delete(cidadeSlug)
        }
    })()

    cityCoordsInflight.set(cidadeSlug, promise)
    return promise
}

/**
 * FUNÇÃO DIRETA para uso em Server Components (SSR).

 * Sem rate limiting, sem overhead de serialização de Server Action.
 * NÃO EXPOSTA como export de "use server" - só pode ser importada pelo servidor.
 */

export const searchMarketplaceDirect = cache(async (
    query: string,
    type: MarketplaceSearchType,
    limits: { vitrines?: number; produtos?: number; servicos?: number; planos?: number; geral?: number; cursor?: number; lastId?: string; cidade?: string } = {}
) => {
    const { results } = await searchMarketplaceDirectFull(query, type, limits)
    return results
})

export const searchMarketplaceDirectFull = cache(async (
    query: string,
    type: MarketplaceSearchType,
    limits: {
        vitrines?: number;
        produtos?: number;
        servicos?: number;
        planos?: number;
        geral?: number;
        cursor?: number;
        lastId?: string;
        cursorRank?: number;
        cidade?: string;
        radius?: number;
        latitude?: number;
        longitude?: number;
        centerCoords?: { lat: number; lng: number } | null;
        section?: string;
        userId?: string | null;
    } = {}
) => {
    const searchStartedAt = performance.now()
    const isCity = limits.cidade && limits.cidade !== "brasil" && !limits.cidade.startsWith("estado-")
    const isFirstPage = !limits.cursor && !limits.lastId
    const hasTextQuery = Boolean(query && query.trim() !== "")
    const shouldFetchDistant = isCity && isFirstPage && hasTextQuery

    // Fase 1 + Fase 3: Interpretação determinística (0ms) + IA cirúrgica (Redis 30d) só quando necessário
    const intentStartedAt = performance.now()
    let searchIntent: ParsedSearchIntent | null = hasTextQuery ? parseSearchIntent(query) : null
    if (searchIntent && isFirstPage && searchIntent.needsAiFallback) {
        searchIntent = await resolveAiSearchIntent(query, searchIntent)
    }
    await traceRequestPhase("search.intent", intentStartedAt, {
        source: searchIntent?.source || "none",
        needsAi: Boolean(searchIntent?.needsAiFallback),
    })

    const effectiveQuery = searchIntent?.cleanQuery || query

    // Coordenadas conhecidas sem rede (repassadoras pelo cliente ou coordenadas de cidade já resolvidas)
    const immediateCoords = limits.centerCoords || (limits.latitude && limits.longitude
        ? { lat: limits.latitude, lng: limits.longitude }
        : null)

    // Sessão/coords só são obrigatórias antes da busca quando há filtro de raio
    // (o cálculo de distância usa o resultado ao final, não o início).
    const sessionCoordsStartedAt = performance.now()
    const sessionCoordsPromise = (async (): Promise<{ coords: { lat: number; lng: number } | null; userId: string | null }> => {
        if (immediateCoords && limits.userId !== undefined) {
            return { coords: immediateCoords, userId: limits.userId }
        }
        const user = limits.userId !== undefined ? null : await getCurrentUser()
        const resolvedUserId = limits.userId !== undefined ? limits.userId : (user?.id ?? null)
        if (immediateCoords) {
            return { coords: immediateCoords, userId: resolvedUserId }
        }
        const sessionData = resolvedUserId ? await getMarketplaceHomeSessionData(resolvedUserId) : null
        if (sessionData?.profile?.latitude && sessionData?.profile?.longitude) {
            return {
                coords: { lat: sessionData.profile.latitude, lng: sessionData.profile.longitude },
                userId: resolvedUserId,
            }
        }
        if (limits.cidade) {
            return { coords: await resolveCityCoordsFromSlug(limits.cidade), userId: resolvedUserId }
        }
        return { coords: null, userId: resolvedUserId }
    })().then(async (result) => {
        await traceRequestPhase("search.session_location", sessionCoordsStartedAt, {
            hasCoords: Boolean(result.coords),
            authenticated: Boolean(result.userId),
        })
        return result
    })

    const extraStoreTerms =
        hasTextQuery &&
        isFirstPage &&
        searchIntent &&
        searchIntent.relatedTerms.length > 0 &&
        (type === "tudo" || type === "vitrines")
            ? searchIntent.relatedTerms.slice(0, 6)
            : undefined

    const localSearchStartedAt = performance.now()
    const localPromise = (limits.radius
        ? sessionCoordsPromise.then(({ coords }) => _searchMarketplaceCore(effectiveQuery, type, {
            ...limits,
            extraStoreTerms,
            centerCoords: coords
        }))
        : _searchMarketplaceCore(effectiveQuery, type, {
            ...limits,
            extraStoreTerms,
            centerCoords: immediateCoords
        })).then(async (result) => {
            await traceRequestPhase("search.local", localSearchStartedAt, { resultCount: result.results.length })
            return result
        })

    const distantSearchStartedAt = performance.now()
    const distantPromise = shouldFetchDistant
        ? _searchMarketplaceCore(effectiveQuery, type, {
            vitrines: type === 'vitrines' || type === 'tudo' ? 20 : 0,
            produtos: type === 'produtos' || type === 'tudo' ? 20 : 0,
            servicos: type === 'servicos' || type === 'tudo' ? 20 : 0,
            planos: type === 'planos' || type === 'tudo' ? 20 : 0,
            geral: 40,
            extraStoreTerms,
        })
        : Promise.resolve({ results: [] }).then(async (result) => {
            await traceRequestPhase("search.distant", distantSearchStartedAt, { skipped: true, resultCount: 0 })
            return result
        })
    const tracedDistantPromise = shouldFetchDistant
        ? distantPromise.then(async (result) => {
            await traceRequestPhase("search.distant", distantSearchStartedAt, { resultCount: result.results.length })
            return result
        })
        : distantPromise

    // Escopo local roda junto com a busca: só é consumido no filtro pós-busca.
    const localScopeStartedAt = performance.now()
    const localScopePromise = (isCity && limits.cidade
        ? resolveCityAndStateFromSlug(limits.cidade)
        : Promise.resolve(null)).then(async (city) => {
            await traceRequestPhase("search.city_scope", localScopeStartedAt, { resolved: Boolean(city) })
            return city
        })

    let [sessionInfo, localRes, distantRes, localScopeCity] = await Promise.all([
        sessionCoordsPromise,
        localPromise,
        tracedDistantPromise,
        localScopePromise,
    ])
    const finalCoords = sessionInfo.coords
    const resolvedUserId = sessionInfo.userId

    // Fase 3 (Zero-result fallback): se a busca limpa não encontrou nada, consulta IA + cache e tenta 1x com o termo sugerido
    if (
        hasTextQuery &&
        isFirstPage &&
        searchIntent &&
        searchIntent.source === "rules" &&
        (localRes.results?.length ?? 0) === 0 &&
        (distantRes.results?.length ?? 0) === 0
    ) {
        const fallbackStartedAt = performance.now()
        const aiIntent = await resolveAiSearchIntent(query, searchIntent, { forceOnZeroResults: true })
        await traceRequestPhase("search.zero_result_ai", fallbackStartedAt, {
            source: aiIntent.source,
            queryChanged: Boolean(aiIntent.cleanQuery && aiIntent.cleanQuery !== effectiveQuery),
        })
        if (aiIntent.cleanQuery && aiIntent.cleanQuery !== effectiveQuery) {
            searchIntent = aiIntent
            const aiExtraStoreTerms =
                aiIntent.relatedTerms.length > 0 && (type === "tudo" || type === "vitrines")
                    ? aiIntent.relatedTerms.slice(0, 6)
                    : undefined
            const [retryLocal, retryDistant] = await Promise.all([
                _searchMarketplaceCore(aiIntent.cleanQuery, type, {
                    ...limits,
                    extraStoreTerms: aiExtraStoreTerms,
                    centerCoords: finalCoords,
                }),
                shouldFetchDistant
                    ? _searchMarketplaceCore(aiIntent.cleanQuery, type, {
                        vitrines: type === 'vitrines' || type === 'tudo' ? 20 : 0,
                        produtos: type === 'produtos' || type === 'tudo' ? 20 : 0,
                        servicos: type === 'servicos' || type === 'tudo' ? 20 : 0,
                        planos: type === 'planos' || type === 'tudo' ? 20 : 0,
                        geral: 40,
                        extraStoreTerms: aiExtraStoreTerms,
                    })
                    : Promise.resolve({ results: [] }),
            ])
            localRes = retryLocal
            distantRes = retryDistant
        }
    }

    const isStateOnlyScope = Boolean(limits.cidade && limits.cidade.startsWith("estado-"))
    const scopedStateUF = isStateOnlyScope
        ? limits.cidade!.replace("estado-", "").toUpperCase()
        : (localScopeCity?.state ?? null)

    const localResults = (localRes.results || []).filter((item: any) =>
        isItemWithinSearchScope(item, {
            city: localScopeCity?.city ?? null,
            state: scopedStateUF,
            center: finalCoords,
            radius: limits.radius ?? null,
        })
    )

    let resultsWithDistance = enrichMarketplaceDistance(localResults, finalCoords)

    let moreDistantSellers: any[] = []
    let moreDistantItems: any[] = []

    if (shouldFetchDistant && distantRes.results && distantRes.results.length > 0) {
        const localIds = new Set(localResults.map((r: any) => `${r.itemType}:${r.id}`))
        const distantFiltered = distantRes.results.filter((r: any) => !localIds.has(`${r.itemType}:${r.id}`))

        const enrichedDistant = enrichMarketplaceDistance(distantFiltered, finalCoords)

        moreDistantSellers = sortDistantByRankAndDistance(
            enrichedDistant.filter((r: any) => r.itemType === 'loja')
        ).slice(0, 20)
        moreDistantItems = sortDistantByRankAndDistance(
            enrichedDistant.filter((r: any) => r.itemType !== 'loja')
        ).slice(0, 20)
    }

    // Fase 2: Sempre enriquece serviços da 1ª página com horários disponíveis (hoje por padrão, ou janela pedida)
    // em um único batch (locais + distantes juntos). Só prioriza serviços no topo quando a intenção é serviço.
    const hasAnyServices =
        isFirstPage &&
        (resultsWithDistance.some((r: any) => r.itemType === "servico") ||
            moreDistantItems.some((r: any) => r.itemType === "servico"))

    if (searchIntent && (searchIntent.intent === "service" || searchIntent.timeWindow)) {
        if (type === "tudo" && resultsWithDistance.length > 1) {
            resultsWithDistance = [
                ...resultsWithDistance.filter((r: any) => r.itemType === "servico"),
                ...resultsWithDistance.filter((r: any) => r.itemType !== "servico"),
            ]
        }
    }

    if (hasAnyServices) {
        const serviceAvailabilityStartedAt = performance.now()
        const supabase = getAdminClient()
        const localLen = resultsWithDistance.length
        const combined = [...resultsWithDistance, ...moreDistantItems]
        const enrichedCombined = await enrichServicesWithAvailability(
            combined,
            searchIntent?.timeWindow ?? null,
            supabase,
        )
        resultsWithDistance = enrichedCombined.slice(0, localLen)
        moreDistantItems = enrichedCombined.slice(localLen)
        await traceRequestPhase("search.service_availability", serviceAvailabilityStartedAt, {
            serviceCount: combined.filter((item: any) => item.itemType === "servico").length,
        })
    }

    let finalResults = resultsWithDistance

    if (limits.section) {
        const filterSection = (list: any[]) => {
            let filtered = list
            if (limits.section === "promos") {
                filtered = list.filter(p => p.itemType === 'produto' && p.promotional_price !== null && p.promotional_price !== undefined)
            } else if (limits.section === "best-rated") {
                filtered = list.filter(p => p.itemType === 'produto' && (p.rating ?? 0) >= 4.8)
            } else if (limits.section === "best-sellers") {
                filtered = list.filter(p => p.itemType === 'produto')
            }
            return [...filtered].sort((a, b) => calcCategoryBrowseScore(b) - calcCategoryBrowseScore(a))
        }

        finalResults = filterSection(finalResults)
        if (moreDistantItems.length > 0) {
            moreDistantItems = filterSection(moreDistantItems)
        }
    }

    // Registra telemetria de busca apenas na 1ª página (sem cursor/lastId) para termos reais
    if (query && query.trim().length >= 2 && isFirstPage) {
        const hasResults = Boolean(finalResults && finalResults.length > 0)
        recordMarketplaceSearchTelemetry({
            query: query.trim(),
            hasResults,
            resultsCount: finalResults.length,
            citySlug: limits.cidade || null,
            itemType: type,
        }).catch(() => { })
    }

    const decorateStartedAt = performance.now()
    const [decoratedResults, decoratedDistantItems] = await Promise.all([
        decorateExploreItems(finalResults, { includePromotions: isFirstPage, userId: resolvedUserId }),
        decorateExploreItems(moreDistantItems, { userId: resolvedUserId }),
    ])
    await traceRequestPhase("search.decorate_promotions", decorateStartedAt, {
        resultCount: finalResults.length,
        distantCount: moreDistantItems.length,
    })

    // Fase 1: Anéis de proximidade (Perto de você -> Cidades vizinhas -> Envio nacional CEP)
    const proximityRings: ProximityRingsResult<any> | null = hasTextQuery && isFirstPage
        ? buildProximityRings(decoratedResults, decoratedDistantItems, moreDistantSellers, {
            intent: searchIntent?.intent ?? "mixed",
            localState: localScopeCity?.state ?? null,
        })
        : null

    await traceRequestPhase("search.marketplace.total", searchStartedAt, {
        resultCount: decoratedResults.length,
        distantCount: decoratedDistantItems.length,
        hasTextQuery,
        hasRadius: Boolean(limits.radius),
    })

    return {
        results: decoratedResults,
        moreDistantSellers,
        moreDistantItems: decoratedDistantItems,
        searchIntent,
        proximityRings,
    }
})

export type MarketplaceListCursor = { createdAt?: string; id: string; rank?: number }

/**
 * SERVER ACTION para uso do CLIENT (infinite scroll, busca manual).
 * Aplica rate limiting para proteção contra bots.
 */
export const searchMarketplace = async (
    query: string,
    type: 'produtos' | 'servicos' | 'vitrines' | 'tudo' | 'planos' = 'tudo',
    limits: {
        vitrines?: number;
        produtos?: number;
        servicos?: number;
        planos?: number;
        geral?: number;
        cursor?: MarketplaceListCursor | null;
        cidade?: string;
        radius?: number;
        latitude?: number;
        longitude?: number;
        section?: string;
    } = {}
) => {
    // Rate limit APENAS para chamadas do client (POST / Server Actions)
    const { success } = await requireRateLimit(RateLimitCategory.API_GENERAL)
    if (!success) {
        console.warn("[Security] Rate limit exceeded on searchMarketplace")
        return { items: [], nextCursor: null, hasMore: false as const }
    }

    const cursor = limits.cursor ?? null
    const cursorMs = cursor?.createdAt ? new Date(cursor.createdAt).getTime() : undefined
    const lastId = cursor?.id || undefined
    const cursorRank = typeof cursor?.rank === "number" ? cursor.rank : undefined

    const { results, moreDistantSellers, moreDistantItems, searchIntent, proximityRings } = await searchMarketplaceDirectFull(query, type, {
        vitrines: limits.vitrines,
        produtos: limits.produtos,
        servicos: limits.servicos,
        planos: limits.planos,
        geral: limits.geral,
        cursor: Number.isFinite(cursorMs as any) ? cursorMs : undefined,
        lastId,
        cursorRank,
        cidade: limits.cidade,
        radius: limits.radius,
        latitude: limits.latitude,
        longitude: limits.longitude,
        section: limits.section,
    })


    const items = results || []
    const last = items[items.length - 1]
    const nextCursor: MarketplaceListCursor | null = last?.id
        ? {
            id: String(last.id),
            ...(last.created_at ? { createdAt: String(last.created_at) } : {}),
            ...(typeof last._searchRank === "number" ? { rank: last._searchRank } : {}),
        }
        : null

    const limitCount =
        type === "tudo"
            ? (limits.geral ?? 60)
            : type === "vitrines"
                ? (limits.vitrines ?? 40)
                : type === "produtos"
                    ? (limits.produtos ?? 20)
                    : type === "planos"
                        ? (limits.planos ?? 20)
                        : (limits.servicos ?? 20)

    const hasMore = items.length >= limitCount && !!nextCursor
    return { items, nextCursor, hasMore, moreDistantSellers, moreDistantItems, searchIntent, proximityRings }
}

const SEARCH_REDIS_VERSION_TTL_MS = 500
const SEARCH_REDIS_ENTRY_TTL_SECONDS = 30
const SEARCH_REDIS_MAX_ENTRY_BYTES = 256 * 1024
const SEARCH_REDIS_CONFIGURED = Boolean(
    (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL)
    && (process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN)
)
const SEARCH_REDIS_DATABASE_NAMESPACE = (() => {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
    if (supabaseUrl) {
        try {
            return new URL(supabaseUrl).host
        } catch { }
    }
    return "default-db"
})()
const SEARCH_REDIS_ENVIRONMENT_NAMESPACE = process.env.RAILWAY_ENVIRONMENT_ID
    || process.env.VERCEL_GIT_COMMIT_REF
    || process.env.VERCEL_ENV
    || process.env.NODE_ENV
    || "default-env"
const SEARCH_REDIS_DEPLOYMENT_NAMESPACE = process.env.RAILWAY_DEPLOYMENT_ID || "shared-deployment"
const SEARCH_REDIS_NAMESPACE = `${SEARCH_REDIS_DATABASE_NAMESPACE}:${SEARCH_REDIS_ENVIRONMENT_NAMESPACE}:${SEARCH_REDIS_DEPLOYMENT_NAMESPACE}`
const SEARCH_REDIS_VERSION_KEY = `dudit:marketplace-search:v1:${SEARCH_REDIS_DATABASE_NAMESPACE}:version`
const SEARCH_REDIS_TIMEOUT_MS = 150
const SEARCH_REDIS_MAX_CONCURRENT_CACHE_OPS = 3
const SEARCH_REDIS_CACHE_QUEUE_TIMEOUT_MS = 50
const SEARCH_REDIS_MAX_CACHE_QUEUE = 6

class SearchRedisBusyError extends Error {
    constructor() {
        super("Marketplace Redis cache queue is saturated")
        this.name = "SearchRedisBusyError"
    }
}

type SearchRedisWaiter = {
    grant: () => void
    reject: (error: Error) => void
    timer: ReturnType<typeof setTimeout>
}

let activeSearchRedisCacheOps = 0
const queuedSearchRedisCacheOps: SearchRedisWaiter[] = []

function withSearchRedisTimeout<T>(operation: Promise<T>, label: string): Promise<T> {
    let timeout: ReturnType<typeof setTimeout> | undefined
    const timeoutPromise = new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error(`Marketplace Redis ${label} timed out`)), SEARCH_REDIS_TIMEOUT_MS)
    })
    return Promise.race([operation, timeoutPromise]).finally(() => {
        if (timeout) clearTimeout(timeout)
    })
}

async function withSearchRedisCacheSlot<T>(operation: () => Promise<T>, label: string): Promise<T> {
    if (activeSearchRedisCacheOps >= SEARCH_REDIS_MAX_CONCURRENT_CACHE_OPS) {
        if (queuedSearchRedisCacheOps.length >= SEARCH_REDIS_MAX_CACHE_QUEUE) {
            throw new SearchRedisBusyError()
        }
        await new Promise<void>((resolve, reject) => {
            const waiter: SearchRedisWaiter = {
                grant: resolve,
                reject,
                timer: setTimeout(() => {
                    const index = queuedSearchRedisCacheOps.indexOf(waiter)
                    if (index !== -1) queuedSearchRedisCacheOps.splice(index, 1)
                    reject(new SearchRedisBusyError())
                }, SEARCH_REDIS_CACHE_QUEUE_TIMEOUT_MS),
            }
            queuedSearchRedisCacheOps.push(waiter)
        })
    } else {
        activeSearchRedisCacheOps++
    }

    try {
        return await withSearchRedisTimeout(operation(), label)
    } finally {
        const next = queuedSearchRedisCacheOps.shift()
        if (next) {
            clearTimeout(next.timer)
            next.grant()
        } else {
            activeSearchRedisCacheOps = Math.max(0, activeSearchRedisCacheOps - 1)
        }
    }
}

let localGlobalVersion = 0
let cachedGlobalVersion = 0
let cachedGlobalVersionExpiresAt = 0
let cachedGlobalVersionDistributed = false
let globalVersionGeneration = 0
let globalVersionRefresh: Promise<{ version: number; distributed: boolean }> | null = null

async function getCachedGlobalVersion(): Promise<{ version: number; distributed: boolean }> {
    if (!SEARCH_REDIS_CONFIGURED) return { version: localGlobalVersion, distributed: false }
    if (Date.now() < cachedGlobalVersionExpiresAt) {
        return { version: cachedGlobalVersion, distributed: cachedGlobalVersionDistributed }
    }
    if (globalVersionRefresh) return globalVersionRefresh

    const generation = globalVersionGeneration
    const refresh = (async () => {
        try {
            const rawVersion = await withSearchRedisTimeout(
                redis.get<number | string>(SEARCH_REDIS_VERSION_KEY),
                "version read"
            )
            const parsedVersion = rawVersion == null ? 0 : Number(rawVersion)
            if (!Number.isFinite(parsedVersion)) throw new Error("Invalid marketplace search cache version")

            if (generation !== globalVersionGeneration) {
                return { version: localGlobalVersion, distributed: false }
            }

            localGlobalVersion = parsedVersion
            cachedGlobalVersion = parsedVersion
            cachedGlobalVersionDistributed = true
            cachedGlobalVersionExpiresAt = Date.now() + SEARCH_REDIS_VERSION_TTL_MS
            return { version: parsedVersion, distributed: true }
        } catch (error) {
            if (generation === globalVersionGeneration) {
                cachedGlobalVersionDistributed = false
                cachedGlobalVersionExpiresAt = Date.now() + SEARCH_REDIS_VERSION_TTL_MS
            }
            console.warn("[MarketplaceSearch] Shared cache version unavailable; using local cache only", error)
            return { version: localGlobalVersion, distributed: false }
        }
    })()
    globalVersionRefresh = refresh
    try {
        return await refresh
    } finally {
        if (globalVersionRefresh === refresh) globalVersionRefresh = null
    }
}

const searchMemoryCache = new Map<string, { results: any[]; filteredIds: string[]; expiresAt: number }>()
const inFlightSearches = new Map<string, Promise<{ results: any[]; filteredIds: string[] }>>()
const inFlightCatalogRefreshes = new Map<string, Promise<{ results: any[]; filteredIds: string[] } | null>>()
const MAX_SEARCH_MEMORY_ENTRIES = 500

function stripFreshCatalogFields(item: any): any {
    if (item?.itemType === "produto") {
        const {
            price, promotional_price, stock_available, stock_quantity, is_active, status,
            deleted_at, show_in_marketplace, moderation_status, allow_sell_without_stock,
            is_on_promotion, fallback_variant_price, ...staticFields
        } = item
        return staticFields
    }
    if (item?.itemType === "servico") {
        const {
            price, promotional_price, is_active, deleted_at, show_in_marketplace,
            moderation_status, ...staticFields
        } = item
        return staticFields
    }
    if (item?.itemType === "plano") {
        const { price, status, show_in_marketplace, moderation_status, ...staticFields } = item
        return staticFields
    }
    return item
}

/**
 * The process-local cache stores search order and mostly static presentation
 * data. Prices, availability, and catalog visibility are always fetched again
 * before returning a cache hit, so one app instance cannot serve a stale SKU
 * after another instance updates it.
 */
async function refreshCachedMarketplaceFields(cachedResults: any[]): Promise<{ results: any[]; filteredIds: string[] } | null> {
    const productIds = [...new Set(cachedResults.filter((item) => item?.itemType === "produto").map((item) => String(item.id)))]
    const serviceIds = [...new Set(cachedResults.filter((item) => item?.itemType === "servico").map((item) => String(item.id)))]
    const planIds = [...new Set(cachedResults.filter((item) => item?.itemType === "plano").map((item) => String(item.id)))]

    if (!productIds.length && !serviceIds.length && !planIds.length) {
        return { results: cachedResults, filteredIds: cachedResults.map((item) => `${item.itemType}:${item.id}`) }
    }

    const supabase = getAdminClient()
    const [productsRes, servicesRes, plansRes] = await Promise.all([
        productIds.length
            ? supabase.from("products")
                .select("id, price, promotional_price, stock_available, stock_quantity, is_active, status, deleted_at, show_in_marketplace, moderation_status, allow_sell_without_stock, is_on_promotion, product_variants(price_adjustment, is_active)")
                .in("id", productIds)
                .eq("is_active", true)
                .is("deleted_at", null)
                .eq("show_in_marketplace", true)
                .or("moderation_status.eq.approved,moderation_status.is.null")
            : Promise.resolve({ data: [], error: null }),
        serviceIds.length
            ? supabase.from("services")
                .select("id, price, promotional_price, is_active, deleted_at, show_in_marketplace, moderation_status")
                .in("id", serviceIds)
                .eq("is_active", true)
                .is("deleted_at", null)
                .eq("show_in_marketplace", true)
                .or("moderation_status.eq.approved,moderation_status.is.null")
            : Promise.resolve({ data: [], error: null }),
        planIds.length
            ? supabase.from("recurring_plans")
                .select("id, status, show_in_marketplace, moderation_status, recurring_plan_items(quantity, unit_price, item_type, products:product_id(price), services:service_id(price))")
                .in("id", planIds)
                .eq("status", "active")
                .eq("show_in_marketplace", true)
                .or("moderation_status.eq.approved,moderation_status.is.null")
            : Promise.resolve({ data: [], error: null }),
    ])

    if (productsRes.error || servicesRes.error || plansRes.error) {
        console.warn("[MarketplaceSearch] Could not refresh live catalog fields; bypassing RAM cache", {
            productError: productsRes.error?.message,
            serviceError: servicesRes.error?.message,
            planError: plansRes.error?.message,
        })
        return null
    }

    const products = new Map<string, any>(((productsRes.data || []) as any[]).map((row: any) => [String(row.id), row]))
    const services = new Map<string, any>(((servicesRes.data || []) as any[]).map((row: any) => [String(row.id), row]))
    const plans = new Map<string, any>(((plansRes.data || []) as any[]).map((row: any) => [String(row.id), row]))
    const results = cachedResults.flatMap((item) => {
        if (item?.itemType === "produto") {
            const row = products.get(String(item.id))
            if (!row) return []
            const activeVariants = (row.product_variants || []).filter((variant: any) => variant.is_active !== false)
            const variantPrices = activeVariants.map((variant: any) => getVariantFinalPrice(row.price, variant.price_adjustment))
            return [{
                ...item,
                price: row.price,
                promotional_price: row.promotional_price,
                stock_available: row.stock_available,
                stock_quantity: row.stock_quantity,
                _stock: Number(row.stock_available ?? row.stock_quantity ?? 0) || 0,
                is_active: row.is_active,
                status: row.status,
                deleted_at: row.deleted_at,
                show_in_marketplace: row.show_in_marketplace,
                moderation_status: row.moderation_status,
                allow_sell_without_stock: row.allow_sell_without_stock,
                is_on_promotion: row.is_on_promotion,
                fallback_variant_price: variantPrices.length ? Math.min(...variantPrices) : null,
            }]
        }
        if (item?.itemType === "servico") {
            const row = services.get(String(item.id))
            return row ? [{ ...item, price: row.price, promotional_price: row.promotional_price, is_active: row.is_active, deleted_at: row.deleted_at, show_in_marketplace: row.show_in_marketplace, moderation_status: row.moderation_status }] : []
        }
        if (item?.itemType === "plano") {
            const row = plans.get(String(item.id))
            if (!row) return []
            const price = (row.recurring_plan_items || []).reduce((sum: number, planItem: any) => {
                let unitPrice = Number(planItem.unit_price || 0)
                if (unitPrice <= 0) {
                    if (planItem.item_type === "product" && planItem.products) unitPrice = Number(planItem.products.price || 0)
                    if (planItem.item_type === "service" && planItem.services) unitPrice = Number(planItem.services.price || 0)
                }
                return sum + Number(planItem.quantity || 1) * unitPrice
            }, 0)
            return [{ ...item, price, status: row.status, show_in_marketplace: row.show_in_marketplace, moderation_status: row.moderation_status }]
        }
        return [item]
    })

    return { results, filteredIds: results.map((item) => `${item.itemType}:${item.id}`) }
}

async function refreshCachedSearchEntry(
    cacheKey: string,
    cachedResults: any[]
): Promise<{ results: any[]; filteredIds: string[] } | null> {
    let refresh = inFlightCatalogRefreshes.get(cacheKey)
    if (!refresh) {
        refresh = refreshCachedMarketplaceFields(cachedResults)
        inFlightCatalogRefreshes.set(cacheKey, refresh)
    }
    try {
        return await refresh
    } catch (error) {
        console.warn("[MarketplaceSearch] Live catalog refresh failed; bypassing cached search results", error)
        return null
    } finally {
        if (inFlightCatalogRefreshes.get(cacheKey) === refresh) {
            inFlightCatalogRefreshes.delete(cacheKey)
        }
    }
}

function setSearchMemoryCache(key: string, value: { results: any[]; filteredIds: string[]; expiresAt: number }) {
    if (searchMemoryCache.size >= MAX_SEARCH_MEMORY_ENTRIES) {
        const now = Date.now()
        for (const [k, entry] of searchMemoryCache.entries()) {
            if (entry.expiresAt <= now) searchMemoryCache.delete(k)
        }
        while (searchMemoryCache.size >= MAX_SEARCH_MEMORY_ENTRIES) {
            const oldestKey = searchMemoryCache.keys().next().value
            if (!oldestKey) break
            searchMemoryCache.delete(oldestKey)
        }
    }
    searchMemoryCache.set(key, value)
}

export async function invalidateInMemoryVersionCache(): Promise<void> {
    globalVersionGeneration++
    localGlobalVersion++
    cachedGlobalVersionDistributed = false
    cachedGlobalVersionExpiresAt = 0
    globalVersionRefresh = null
    searchMemoryCache.clear()
    inFlightSearches.clear()

    if (!SEARCH_REDIS_CONFIGURED) return
    try {
        const sharedVersion = Number(await withSearchRedisTimeout(
            redis.incr(SEARCH_REDIS_VERSION_KEY),
            "version increment"
        ))
        if (Number.isFinite(sharedVersion)) {
            localGlobalVersion = sharedVersion
            cachedGlobalVersion = sharedVersion
            cachedGlobalVersionDistributed = true
            cachedGlobalVersionExpiresAt = Date.now() + SEARCH_REDIS_VERSION_TTL_MS
        }
    } catch (error) {
        cachedGlobalVersionDistributed = false
        cachedGlobalVersionExpiresAt = Date.now() + SEARCH_REDIS_VERSION_TTL_MS
        console.warn("[MarketplaceSearch] Could not invalidate shared search cache", error)
    }
}

const SEARCH_MEMORY_TTL_MS = 60_000 // 60s in-memory SWR cache

const serializeSearchKey = (query: string, type: string, limits: any) => {
    return [
        query || '',
        type || 'tudo',
        limits.vitrines || '',
        limits.produtos || '',
        limits.servicos || '',
        limits.planos || '',
        limits.geral || '',
        limits.cursor || '',
        limits.lastId || '',
        limits.cidade || 'all',
        limits.section || 'all',
        limits.radius || '',
        limits.latitude || '',
        limits.longitude || '',
        Array.isArray(limits.extraStoreTerms) ? limits.extraStoreTerms.join(',') : '',
    ].map(String).join(":")
}

async function _searchMarketplaceCore(
    query: string,
    type: 'produtos' | 'servicos' | 'vitrines' | 'tudo' | 'planos' = 'tudo',
    limits: {
        vitrines?: number;
        produtos?: number;
        servicos?: number;
        planos?: number;
        geral?: number;
        cursor?: number;
        lastId?: string;
        cursorRank?: number;
        cidade?: string;
        radius?: number;
        latitude?: number;
        longitude?: number;
        centerCoords?: { lat: number; lng: number } | null;
        section?: string;
        extraStoreTerms?: string[];
    } = {}
): Promise<{ results: any[], filteredIds: string[] }> {
    const isPagination = limits.cursor !== undefined || limits.lastId !== undefined

    // Shared and process-local caches contain ranking/static fields only. Stock,
    // price, active state, and visibility are re-read from Postgres on every hit.
    const versionInfo = isPagination
        ? { version: localGlobalVersion, distributed: false }
        : await getCachedGlobalVersion()
    const version = versionInfo.version

    const queryHash = serializeSearchKey(query, type, limits)
    const safeHash = Buffer.from(queryHash).toString('base64').replace(/=/g, '')
    const cacheKey = `mp:cache:v${version}:${SEARCH_REDIS_NAMESPACE}:ids:${safeHash}`

    // 0. IN-MEMORY CACHE (0ms latency, ZERO Redis network roundtrips)
    if (!isPagination) {
        const memHit = searchMemoryCache.get(cacheKey)
        if (memHit) {
            if (memHit.expiresAt > Date.now()) {
                const fresh = await refreshCachedSearchEntry(cacheKey, memHit.results)
                if (fresh) return fresh
                searchMemoryCache.delete(cacheKey)
            } else {
                searchMemoryCache.delete(cacheKey)
            }
        }

        const inFlightHit = inFlightSearches.get(cacheKey)
        if (inFlightHit) return inFlightHit

        if (versionInfo.distributed) {
            const sharedCacheStartedAt = performance.now()
            try {
                const sharedHit = await withSearchRedisCacheSlot(
                    () => redis.get<{ results: any[]; filteredIds: string[] }>(cacheKey),
                    "result read"
                )
                if (sharedHit && Array.isArray(sharedHit.results) && Array.isArray(sharedHit.filteredIds)) {
                    setSearchMemoryCache(cacheKey, {
                        results: sharedHit.results,
                        filteredIds: sharedHit.filteredIds,
                        expiresAt: Date.now() + SEARCH_MEMORY_TTL_MS,
                    })
                    const fresh = await refreshCachedSearchEntry(cacheKey, sharedHit.results)
                    await traceRequestPhase("search.distributed_cache", sharedCacheStartedAt, {
                        status: fresh ? "hit" : "stale",
                        resultCount: fresh?.results.length || 0,
                    })
                    if (fresh) return fresh
                    searchMemoryCache.delete(cacheKey)
                } else {
                    await traceRequestPhase("search.distributed_cache", sharedCacheStartedAt, { status: "miss" })
                }
            } catch (error) {
                const queueSaturated = error instanceof SearchRedisBusyError
                await traceRequestPhase("search.distributed_cache", sharedCacheStartedAt, {
                    status: queueSaturated ? "skipped_busy" : "error",
                })
                if (!queueSaturated) {
                    console.warn("[MarketplaceSearch] Shared cache read failed; querying Postgres", error)
                }
            }
        }
    }

    // A concurrent request may have passed the first in-flight check while its
    // Redis read was pending. Re-check before starting another Postgres search.
    if (!isPagination) {
        const pendingSearch = inFlightSearches.get(cacheKey)
        if (pendingSearch) return pendingSearch
    }

    const searchPromise = (async () => {
        // 1. Indexed Postgres FTS search; distributed cache misses use this path.
        let { results, filteredIds } = await _searchMarketplaceInternal(query, type, limits)

        // 2. Apply showcase penalty for items from inactive vitrines
        results = applyShowcasePenalty(results)
        filteredIds = results.map(r => `${r.itemType}:${r.id}`)

        // 3. Save locally for fast repeat hits and in Redis for other instances.
        if (!isPagination && filteredIds && filteredIds.length > 0) {
            const cacheEntry = {
                results: results.map(stripFreshCatalogFields),
                filteredIds,
            }
            setSearchMemoryCache(cacheKey, {
                ...cacheEntry,
                expiresAt: Date.now() + SEARCH_MEMORY_TTL_MS,
            })
            if (versionInfo.distributed) {
                try {
                    const entryBytes = Buffer.byteLength(JSON.stringify(cacheEntry))
                    if (entryBytes <= SEARCH_REDIS_MAX_ENTRY_BYTES) {
                        void withSearchRedisCacheSlot(
                            () => redis.set(cacheKey, cacheEntry, { ex: SEARCH_REDIS_ENTRY_TTL_SECONDS }),
                            "result write"
                        ).catch((error) => {
                            if (!(error instanceof SearchRedisBusyError)) {
                                console.warn("[MarketplaceSearch] Shared cache write failed", error)
                            }
                        })
                    }
                } catch (error) {
                    console.warn("[MarketplaceSearch] Could not serialize shared search cache entry", error)
                }
            }
        }

        return { results, filteredIds }
    })()

    if (isPagination) return searchPromise

    inFlightSearches.set(cacheKey, searchPromise)
    try {
        return await searchPromise
    } finally {
        if (inFlightSearches.get(cacheKey) === searchPromise) {
            inFlightSearches.delete(cacheKey)
        }
    }
}


/**
 * CORE interno - lógica pura de busca original. Sem rate limiting.
 */
async function _searchMarketplaceInternal(
    query: string,
    type: 'produtos' | 'servicos' | 'vitrines' | 'tudo' | 'planos' = 'tudo',
    limits: {
        vitrines?: number;
        produtos?: number;
        servicos?: number;
        planos?: number;
        geral?: number;
        cursor?: number;
        lastId?: string;
        cursorRank?: number;
        cidade?: string;
        radius?: number;
        latitude?: number;
        longitude?: number;
        centerCoords?: { lat: number; lng: number } | null;
        section?: string;
        extraStoreTerms?: string[];
    } = {}
): Promise<{ results: any[], filteredIds: string[] }> {
    const { vitrines: vitLimit = 4, produtos: prodLimit = 20, servicos: servLimit = 20, planos: planosLimit = 20, geral = 40, cursor, lastId, cursorRank } = limits

    // ANTI-SCRAPING / DEPTH RESTRICTION
    if (cursor && Date.now() - cursor > 1000 * 60 * 60 * 24 * 365 * 10) {
        console.warn(`[Security] Scraping attempt or invalid cursor depth: ${cursor}`)
        return { results: [], filteredIds: [] }
    }

    // Se tem filtro de cidade e não é "brasil"
    if (limits.cidade && limits.cidade !== "brasil") {
        return searchMarketplaceByCity(query, type, limits.cidade, limits)
    }

    // Se tem query de busca em texto puro, fazemos fallback pro Postgres FTS (busca aproximada)
    if (query) {
        return searchMarketplacePostgresFTS(query, type, limits)
    }

    // Navegação geral sem texto: usa Postgres direto ordenado por score (com cache SWR em RAM de 60s em _searchMarketplaceCore)
    // Elimina milhares de leituras diárias de zrange e mget no Upstash Redis
    return await browseMarketplaceByScore(type, limits)
}



// Lógica de FTS (Full-Text Search) - PostgreSQL ts_rank_cd via RPC
type MarketplaceSearchHit = { item_type: string; id: string; partner_id?: string; rank: number; created_at: string }

async function hydrateMarketplaceSearchHits(
    hits: MarketplaceSearchHit[],
    supabase: ReturnType<typeof getAdminClient>
): Promise<any[]> {
    const hydrationStartedAt = performance.now()
    if (!hits.length) {
        await traceRequestPhase("search.hydration", hydrationStartedAt, { hitCount: 0, resultCount: 0 })
        return []
    }

    // Hidratação direta via Postgres com chaves primárias (3-5ms, ZERO comandos no Redis)
    const hitRankMap = new Map(hits.map(h => [`${h.item_type}:${h.id}`, h.rank]))
    const produtosIds = hits.filter(h => h.item_type === "produto").map(h => h.id)
    const servicosIds = hits.filter(h => h.item_type === "servico").map(h => h.id)
    const lojasIds = hits.filter(h => h.item_type === "loja").map(h => h.id)
    const planosIds = hits.filter(h => h.item_type === "plano").map(h => h.id)

    const promises = []

    let _hydrateProdIdx = -1, _hydrateServIdx = -1

    if (produtosIds.length > 0) {
        _hydrateProdIdx = promises.length
        promises.push(
            supabase.from("products").select(`
                id, short_id, status, moderation_status, moderation_reason, name, price, promotional_price, stock_available, stock_quantity, images, video_thumbnail, rating,
                condition, fulfillment_modes,
                sales_last_30_days, sales_last_7_days, total_sales, views_last_30_days, favorites_count, marketplace_score,
                category_id, category:product_categories!category_id(name), created_at,
                marketplace_category_id, marketplace_category:marketplace_product_categories!marketplace_category_id(name, parent:marketplace_product_categories!parent_id(name)),
                subcategory_id, subcategory:product_categories!subcategory_id(name),
                partners(id, is_showcase_active),
                stores!left(id, short_id, name, slug, logo_url, banner_url, marketplace_reputation, addresses!store_id!left(city, state, neighborhood, latitude, longitude), delivery_settings!store_id!left(base_fee, included_km, extra_km_price, max_delivery_km, is_delivery_enabled, delivery_payer)),
                product_variants(variant_options, price_adjustment, is_active),
                show_price_in_store
            `)
                .in("id", produtosIds)
                .eq("status", "ativo")
                .eq("show_in_marketplace", true)
        )
    }
    if (servicosIds.length > 0) {
        _hydrateServIdx = promises.length
        promises.push(
            supabase.from("services").select(`
                id, short_id, status, moderation_status, moderation_reason, name, price, promotional_price, images, video_thumbnail, rating, category_id, duration_minutes, billing_unit, price_type, created_at,
                fulfillment_modes, service_max_km, service_travel_fee_mode, service_free_travel_km, service_travel_flat_fee, service_travel_per_km, service_enforce_area,
                marketplace_score, views_count, bookings_last_30_days, bookings_last_7_days, total_bookings, favorites_count,
                marketplace_category_id, marketplace_category:marketplace_service_categories!marketplace_category_id(name, parent:marketplace_service_categories!parent_id(name)),
                partners(id),
                stores!left(id, short_id, name, slug, logo_url, banner_url, marketplace_reputation, addresses!store_id!left(city, state, neighborhood, latitude, longitude), delivery_settings!store_id!left(base_fee, included_km, extra_km_price, max_delivery_km, is_delivery_enabled, delivery_payer)),
                show_price_in_store
            `)
                .in("id", servicosIds)
                .in("status", ["ativo", "active"])
                .is("deleted_at", null)
                .eq("show_in_marketplace", true)
        )
    }
    if (lojasIds.length > 0) {
        promises.push(
            supabase.from("stores").select(`
                id, short_id, name, slug, description, logo_url, banner_url, rating, created_at, is_showcase_active, partner_id, marketplace_reputation, addresses!store_id!left(city, state, neighborhood, latitude, longitude), delivery_settings!store_id!left(base_fee, included_km, extra_km_price, max_delivery_km, is_delivery_enabled, delivery_payer),
                partners!inner(id, created_at, category_id, category:marketplace_partner_categories!category_id(name, slug, parent:marketplace_partner_categories!parent_id(name)), reviews(count))
            `).in("id", lojasIds)
        )
    }
    if (planosIds.length > 0) {
        promises.push(
            supabase.from("recurring_plans").select(`
                id, short_id, name, description, status, moderation_status, moderation_reason, images, show_in_marketplace, partner_id, frequency_type, frequency_interval, created_at,
                marketplace_score, views_count, signups_last_30_days, signups_last_7_days, total_signups, favorites_count,
                partners(id, is_showcase_active),
                stores!left(id, short_id, name, slug, logo_url, banner_url, marketplace_reputation, addresses!store_id!left(city, state, neighborhood, latitude, longitude)),
                recurring_plan_items(
                    id, item_type, product_id, variant_id, service_id, quantity, unit_price,
                    products:product_id(id, name, price, images, video_thumbnail),
                    services:service_id(id, name, price, duration_minutes, images, video_thumbnail)
                )
            `)
                .in("id", planosIds)
                .eq("status", "active")
                .eq("show_in_marketplace", true)
                .or("moderation_status.eq.approved,moderation_status.is.null")
        )
    }

    const queryResults = await Promise.all(promises)
    const recordMap = new Map<string, any>()

    queryResults.forEach((res) => {
        if (res.data) {
            for (const row of res.data) {
                recordMap.set(String(row.id), row)
            }
        }
    })

    const results: any[] = []

    for (let idx = 0; idx < hits.length; idx++) {
        const hit = hits[idx]
        const item = recordMap.get(hit.id)
        if (!item) continue

        if (hit.item_type === "loja") {
            const storeId = item.id
            const storeName = item.name || "Vendedor"
            const storeImage = item.logo_url
            const rawDelivery = Array.isArray(item.delivery_settings) ? item.delivery_settings[0] : item.delivery_settings
            const storeAddr = Array.isArray(item.addresses) ? item.addresses[0] : item.addresses
            const storeRep = Number(item.marketplace_reputation ?? 0)
            results.push({
                id: storeId,
                short_id: item.short_id,
                name: storeName,
                slug: item.slug,
                description: item.description,
                logo_url: storeImage,
                banner_url: item.banner_url,
                images: [item.banner_url || storeImage || "/images/Placeholder.png"],
                rating: item.rating,
                itemType: "loja",
                category: item.partners?.category?.parent?.name || item.partners?.category?.name || "Loja Parceira",
                is_showcase_active: item.is_showcase_active !== false,
                delivery_settings: rawDelivery || null,
                marketplace_score: storeRep,
                marketplace_reputation: storeRep,
                seller_reputation: storeRep,
                partners: {
                    id: storeId,
                    short_id: item.short_id,
                    store_id: storeId,
                    store_name: storeName,
                    slug: item.slug,
                    store_image_url: storeImage,
                    store_avatar: storeImage || "/images/Placeholder.png",
                    banner_url: item.banner_url || null,
                    latitude: storeAddr?.latitude || null,
                    longitude: storeAddr?.longitude || null,
                    city: storeAddr?.city || null,
                    state: storeAddr?.state || null,
                    neighborhood: storeAddr?.neighborhood || null,
                    reviewsCount: item.reviews?.[0]?.count || 0,
                    delivery_settings: rawDelivery || null,
                    marketplace_reputation: storeRep,
                    seller_reputation: storeRep,
                },
                created_at: item.created_at,
                _searchRank: hit.rank,
            })
            continue
        }

        if (hit.item_type === "plano") {
            results.push({ ...normalizePlan(item), _searchRank: hit.rank })
            continue
        }

        const rawPartner = Array.isArray(item.partners) ? item.partners[0] : item.partners
        const rawStore = Array.isArray(item.stores) ? item.stores[0] : item.stores
        const storeId = rawStore?.id || rawPartner?.id
        const storeName = rawStore?.name || "Vendedor"
        const storeImage = rawStore?.logo_url
        const storeAddr = Array.isArray(rawStore?.addresses) ? rawStore.addresses[0] : rawStore?.addresses
        const rawDelivery = Array.isArray(rawStore?.delivery_settings) ? rawStore.delivery_settings[0] : rawStore?.delivery_settings
        const storeCity = storeAddr?.city || null
        const storeState = storeAddr?.state || null
        const storeNeighborhood = storeAddr?.neighborhood || null
        const storeLat = storeAddr?.latitude || null
        const storeLng = storeAddr?.longitude || null
        const sellerRep = Number(rawStore?.marketplace_reputation ?? rawPartner?.marketplace_reputation ?? 0)
        const partner = rawPartner || rawStore ? {
            ...rawPartner,
            id: rawPartner?.id || rawStore?.partner_id,
            store_id: storeId,
            short_id: rawStore?.short_id || rawPartner?.short_id,
            store_name: storeName,
            slug: rawStore?.slug,
            store_image_url: storeImage,
            store_avatar: storeImage || "/images/Placeholder.png",
            latitude: storeLat,
            longitude: storeLng,
            city: storeCity,
            state: storeState,
            neighborhood: storeNeighborhood,
            delivery_settings: rawDelivery || null,
            marketplace_reputation: sellerRep,
            seller_reputation: sellerRep,
        } : null


        if (hit.item_type === "produto") {
            const variantFallback = extractFirstVariantFallback(item.product_variants, Number(item.price))
            const { product_variants, ...rest } = item
            results.push({
                ...rest,
                marketplace_score: Number(item.marketplace_score || 0),
                sales_last_30_days: Number(item.sales_last_30_days || 0),
                sales_last_7_days: Number(item.sales_last_7_days || 0),
                total_sales: Number(item.total_sales || 0),
                views_last_30_days: Number(item.views_last_30_days || 0),
                favorites_count: Number(item.favorites_count || 0),
                seller_reputation: sellerRep,
                marketplace_reputation: sellerRep,
                category: item.marketplace_category?.parent?.name || item.marketplace_category?.name || item.category?.name || null,
                subcategoryName: item.marketplace_category?.parent ? item.marketplace_category.name : (item.subcategory?.name || null),
                itemType: "produto",
                partners: partner,
                delivery_settings: rawDelivery || null,
                ...variantFallback,
                _searchRank: hit.rank,
            })
            continue
        }

        const categoryName = (item.marketplace_category?.parent?.name || item.marketplace_category?.name || null) as string | null
        const sanitizedCategoryName = categoryName && typeof categoryName === 'string' ? categoryName : null
        results.push({
            ...item,
            marketplace_score: Number(item.marketplace_score || 0),
            views_count: Number(item.views_count || 0),
            bookings_last_30_days: Number(item.bookings_last_30_days || 0),
            bookings_last_7_days: Number(item.bookings_last_7_days || 0),
            total_bookings: Number(item.total_bookings || 0),
            favorites_count: Number(item.favorites_count || 0),
            seller_reputation: sellerRep,
            marketplace_reputation: sellerRep,
            category: sanitizedCategoryName,
            itemType: "servico",
            partners: partner,
            delivery_settings: rawDelivery || null,
            duration_minutes: item.duration_minutes ?? null,
            price_type: item.price_type ?? null,
            billing_unit: item.billing_unit ?? null,
            subcategoryName: item.marketplace_category?.parent ? item.marketplace_category.name : null,
            _searchRank: hit.rank,
        })
    }

    await traceRequestPhase("search.hydration", hydrationStartedAt, {
        hitCount: hits.length,
        resultCount: results.length,
        productCount: produtosIds.length,
        serviceCount: servicosIds.length,
        storeCount: lojasIds.length,
        planCount: planosIds.length,
    })
    return results
}

async function searchMarketplacePostgresFTS(
    query: string,
    type: 'produtos' | 'servicos' | 'vitrines' | 'tudo' | 'planos' = 'tudo',
    limits: { vitrines?: number; produtos?: number; servicos?: number; planos?: number; geral?: number; cursor?: number; lastId?: string; cursorRank?: number; partnerIds?: string[]; storeIds?: string[]; extraStoreTerms?: string[] } = {}
) {
    const { vitrines: vitLimit = 4, produtos: prodLimit = 20, servicos: servLimit = 20, planos: planosLimit = 20, geral = 40, lastId, cursorRank, partnerIds, storeIds, extraStoreTerms } = limits
    const supabase = getAdminClient()

    if (!normalizeSearchQuery(query)) {
        return { results: [], filteredIds: [] }
    }

    const limitCount = type === 'tudo'
        ? geral
        : type === 'vitrines'
            ? vitLimit
            : type === 'produtos'
                ? prodLimit
                : type === 'planos'
                    ? planosLimit
                    : servLimit

    try {
        const baseParams: Record<string, any> = {
            p_query: query,
            p_type: type,
            p_limit: limitCount,
            p_cursor_rank: cursorRank ?? null,
            p_cursor_id: lastId ?? null,
            p_partner_ids: partnerIds?.length ? partnerIds : null,
            p_store_ids: storeIds?.length ? storeIds : null,
        }
        const productOnlyParams: Record<string, any> = {
            p_query: query,
            p_limit: limitCount,
            p_cursor_rank: cursorRank ?? null,
            p_cursor_id: lastId ?? null,
            p_partner_ids: partnerIds?.length ? partnerIds : null,
            p_store_ids: storeIds?.length ? storeIds : null,
        }

        const hasExtraTerms = Boolean(extraStoreTerms?.length)
        const productOnlyRpc = type === "produtos"
        let rpcName = productOnlyRpc ? "search_marketplace_products_fts_with_partner" : "search_marketplace_fts"
        const rpcParams = productOnlyRpc
            ? productOnlyParams
            : hasExtraTerms
                ? { ...baseParams, p_extra_store_terms: extraStoreTerms }
                : baseParams
        const rpcStartedAt = performance.now()
        const ftsCacheKey = `${rpcName}:${JSON.stringify(rpcParams)}`
        let usedRpcFallback = false
        let hits: any = null
        let error: any = null

        const cachedFts = ftsRpcCache.get(ftsCacheKey)
        if (cachedFts && Date.now() < cachedFts.expiresAt) {
            hits = cachedFts.data
        } else {
            let pendingFts = inFlightFtsRpc.get(ftsCacheKey)
            if (!pendingFts) {
                pendingFts = (async () => {
                    let localUsedFallback = false
                    let res = await supabase.rpc(rpcName, rpcParams)

                    // Fallback while the PostgREST schema cache catches up after the new RPC migration.
                    if (productOnlyRpc && res.error?.code === "PGRST202") {
                        rpcName = "search_marketplace_products_fts"
                        localUsedFallback = true
                        res = await supabase.rpc(rpcName, productOnlyParams)
                    }

                    // Fallback seguro caso o app seja deployado antes da migration 20261126_search_scale_and_quality_upgrade.sql
                    if (!productOnlyRpc && res.error && hasExtraTerms && (res.error.code === "PGRST202" || /p_extra_store_terms/i.test(res.error.message || ""))) {
                        localUsedFallback = true
                        res = await supabase.rpc("search_marketplace_fts", baseParams)
                    }

                    if (!res.error && Array.isArray(res.data)) {
                        if (ftsRpcCache.size >= FTS_RPC_CACHE_MAX) {
                            ftsRpcCache.clear()
                        }
                        ftsRpcCache.set(ftsCacheKey, {
                            data: res.data,
                            expiresAt: Date.now() + FTS_RPC_CACHE_TTL_MS,
                        })
                    }

                    return { data: res.data, error: res.error, usedFallback: localUsedFallback }
                })().finally(() => {
                    if (inFlightFtsRpc.get(ftsCacheKey) === pendingFts) {
                        inFlightFtsRpc.delete(ftsCacheKey)
                    }
                })
                inFlightFtsRpc.set(ftsCacheKey, pendingFts)
            }

            const resolved = await pendingFts
            hits = resolved.data
            error = resolved.error
            usedRpcFallback = resolved.usedFallback
        }

        if (error) {
            await traceRequestPhase("search.fts_rpc", rpcStartedAt, { status: "error", usedRpcFallback })
            console.error("Search FTS RPC Error:", error)
            return { results: [], filteredIds: [] }
        }

        const rankedHits = (hits || []) as MarketplaceSearchHit[]
        await traceRequestPhase("search.fts_rpc", rpcStartedAt, {
            status: "ok",
            rpcName,
            hitCount: rankedHits.length,
            usedRpcFallback,
        })
        const shouldResolvePromotions = productOnlyRpc && limits.cursor == null && !lastId && cursorRank == null
        const promoPartnerIds = shouldResolvePromotions
            ? Array.from(new Set(rankedHits.map(hit => hit.partner_id).filter((id): id is string => Boolean(id))))
            : []
        const promotionsPromise = promoPartnerIds.length > 0
            ? import("@/app/actions/shared/promotions")
                .then(({ listActivePromotionsForPartnersAction }) => listActivePromotionsForPartnersAction(promoPartnerIds))
                .catch(() => null)
            : Promise.resolve(null)
        const [results, promoMap] = await Promise.all([
            hydrateMarketplaceSearchHits(rankedHits, supabase),
            promotionsPromise,
        ])
        if (promoMap) {
            const partnerByProductId = new Map(rankedHits.map(hit => [hit.id, hit.partner_id]))
            for (const item of results) {
                if (!item || item.itemType !== "produto") continue
                const partnerId = partnerByProductId.get(String(item.id))
                const promos = partnerId ? promoMap.get(partnerId) : undefined
                if (promos?.length) item._promotions = promos
                item._campaignPromotionsResolved = true
            }
        }
        const diversified = applySellerDiversity(results)
        const finalIds = diversified.map(r => `${r.itemType}:${r.id}`)
        return { results: diversified, filteredIds: finalIds }
    } catch (error) {
        console.error("Search FTS Postgres Error:", error)
        return { results: [], filteredIds: [] }
    }
}

async function searchMarketplaceByCity(
    query: string,
    type: 'produtos' | 'servicos' | 'vitrines' | 'tudo' | 'planos',
    cidadeSlug: string,
    limits: {
        vitrines?: number;
        produtos?: number;
        servicos?: number;
        planos?: number;
        geral?: number;
        cursor?: number;
        lastId?: string;
        cursorRank?: number;
        radius?: number;
        latitude?: number;
        longitude?: number;
        centerCoords?: { lat: number; lng: number } | null;
        extraStoreTerms?: string[];
    }
) {
    const supabase = getAdminClient()
    const parts = cidadeSlug.split("-")
    const state = parts.pop()?.toUpperCase() || ""
    const targetCitySlug = parts.join("-")

    const resolved = await resolveCityAndStateFromSlug(cidadeSlug)
    const dbCity = resolved?.city
    // Use case-insensitive state matching since DB may store lowercase (sp) vs uppercase (SP)
    const dbState = (resolved?.state || state).toLowerCase()

    const targetCityNorm = normalizePlaceValue(dbCity || targetCitySlug.replace(/-/g, " "))
    const targetStateNorm = normalizePlaceValue(dbState)
    const isStateOnlySearch = cidadeSlug.startsWith("estado-")

    const matchesTargetLocation = (addr: any): boolean => {
        if (!addr) return false
        const addrState = normalizePlaceValue(addr.state)
        if (targetStateNorm && addrState && addrState !== targetStateNorm) return false
        if (isStateOnlySearch) {
            return Boolean(targetStateNorm && addrState === targetStateNorm)
        }
        const addrCity = normalizePlaceValue(addr.city)
        if (!addrCity) return false
        return addrCity === targetCityNorm || normalizeSlug(addr.city) === targetCitySlug
    }

    if (query.trim()) {
        const partnersRes = await supabase
            .from("stores")
            .select("id, partner_id, showcase_suspended_at, showcase_suspended_until, partners!inner(showcase_suspended_at, showcase_suspended_until, addresses!partner_id!left(city, state, neighborhood, latitude, longitude, is_default)), addresses!store_id!left(city, state, neighborhood, latitude, longitude, is_default)")
            .eq("is_active", true)

        if (partnersRes.error) {
            console.error("[searchMarketplaceByCity] Partner fetch error:", partnersRes.error)
        }
        const { isShowcaseAdminSuspended } = await import("@/lib/commerce/store-showcase")
        const allPartners = (partnersRes.data || []).filter((s: any) => {
            const p = Array.isArray(s.partners) ? s.partners[0] : s.partners
            if (isShowcaseAdminSuspended(s) || isShowcaseAdminSuspended(p)) return false
            const addr = pickBestAddress(s.addresses, p?.addresses)
            return matchesTargetLocation(addr)
        })
        let scopedStores = allPartners

        // Filtro por Raio
        let centerCoords = limits.centerCoords || null
        if (!centerCoords && limits.latitude && limits.longitude) {
            centerCoords = { lat: limits.latitude, lng: limits.longitude }
        }
        // Só resolve coordenadas da cidade quando o filtro de raio realmente vai usá-las.
        if (!centerCoords && limits.radius && !isStateOnlySearch) {
            centerCoords = await resolveCityCoordsFromSlug(cidadeSlug)
        }

        if (centerCoords && limits.radius && scopedStores.length > 0) {
            scopedStores = scopedStores.filter((s: any) => {
                const p = Array.isArray(s.partners) ? s.partners[0] : s.partners
                const addr = pickBestAddress(s.addresses, p?.addresses)
                if (addr?.latitude != null && addr?.longitude != null && Number.isFinite(Number(addr.latitude)) && Number.isFinite(Number(addr.longitude))) {
                    const dist = calculateDistance(centerCoords!, { lat: Number(addr.latitude), lng: Number(addr.longitude) })
                    return dist <= limits.radius!
                }
                return true
            })
        }

        const partnerIds: string[] = [...new Set(scopedStores.map((p: any) => p.partner_id).filter(Boolean))] as string[]
        const storeIds: string[] = [...new Set(scopedStores.map((p: any) => p.id).filter(Boolean))] as string[]

        if (!partnerIds.length || !storeIds.length) {
            return { results: [], filteredIds: [] }
        }

        return searchMarketplacePostgresFTS(query, type, {
            ...limits,
            partnerIds,
            storeIds,
            lastId: limits.lastId,
            cursorRank: limits.cursorRank,
        })
    }

    // Browse mode within city: fetch marketplace items for local partners (no text query)
    const limitCount = type === 'tudo'
        ? (limits.geral ?? 60)
        : type === 'vitrines'
            ? (limits.vitrines ?? 40)
            : type === 'produtos'
                ? (limits.produtos ?? 20)
                : type === 'planos'
                    ? (limits.planos ?? 20)
                    : (limits.servicos ?? 20)

    let rawProducts: any[] = []
    let rawServices: any[] = []
    let rawPlans: any[] = []
    let filteredPartners: any[] = []

    let partnerDetailsQuery = supabase
        .from("stores")
        .select(`
            id, short_id, partner_id, name, slug, description, logo_url, banner_url,
            rating, created_at, is_showcase_active, showcase_suspended_at, showcase_suspended_until, marketplace_reputation,
            addresses!store_id!left(city, state, neighborhood, latitude, longitude, is_default),
            partners!inner(
                id, is_active, showcase_suspended_at, showcase_suspended_until, category_id,
                addresses!partner_id!left(city, state, neighborhood, latitude, longitude, is_default),
                category:marketplace_partner_categories!category_id(name, slug, parent:marketplace_partner_categories!parent_id(name))
            )
        `)
        .eq("is_active", true)
        .order("marketplace_reputation", { ascending: false, nullsFirst: false })
        .order("rating", { ascending: false, nullsFirst: false })

    if (limits.cursor) {
        partnerDetailsQuery = partnerDetailsQuery.lt("created_at", new Date(limits.cursor).toISOString())
    }

    const partnerDetailsRes = await partnerDetailsQuery

    if (partnerDetailsRes.error) {
        console.error("[searchMarketplaceByCity] Partner details query error:", partnerDetailsRes.error)
    }
    const { isShowcaseAdminSuspended } = await import("@/lib/commerce/store-showcase")
    const allPartners = (partnerDetailsRes.data || []).filter((s: any) => {
        const p = Array.isArray(s.partners) ? s.partners[0] : s.partners
        if (isShowcaseAdminSuspended(s) || isShowcaseAdminSuspended(p)) return false
        const addr = pickBestAddress(s.addresses, p?.addresses)
        return matchesTargetLocation(addr)
    })
    let storeIds = [...new Set(allPartners.map((s: any) => s.id).filter(Boolean))] as string[]
    let partnerIds = [...new Set(allPartners.map((s: any) => s.partner_id).filter(Boolean))] as string[]

    // Filtro por Raio
    let centerCoords = limits.centerCoords || null
    if (!centerCoords && limits.latitude && limits.longitude) {
        centerCoords = { lat: limits.latitude, lng: limits.longitude }
    }
    if (!centerCoords && !isStateOnlySearch) {
        centerCoords = await resolveCityCoordsFromSlug(cidadeSlug)
    }

    if (centerCoords && limits.radius && storeIds.length > 0) {
        const partnersInRadius = allPartners.filter((s: any) => {
            const p = Array.isArray(s.partners) ? s.partners[0] : s.partners
            const addr = pickBestAddress(s.addresses, p?.addresses)
            if (addr?.latitude != null && addr?.longitude != null && Number.isFinite(Number(addr.latitude)) && Number.isFinite(Number(addr.longitude))) {
                const dist = calculateDistance(centerCoords!, { lat: Number(addr.latitude), lng: Number(addr.longitude) })
                return dist <= limits.radius!
            }
            return true
        })
        storeIds = [...new Set(partnersInRadius.map((p: any) => p.id).filter(Boolean))] as string[]
        partnerIds = [...new Set(partnersInRadius.map((p: any) => p.partner_id).filter(Boolean))] as string[]
        filteredPartners = partnersInRadius
    } else {
        filteredPartners = allPartners
    }

    if (type === 'vitrines' || type === 'tudo') {
        filteredPartners = filteredPartners.slice(0, limitCount)
    } else {
        filteredPartners = []
    }

    const browseFetchLimit = Math.max(limitCount, 60)

    if (storeIds.length > 0) {
        const promises = []
        if (type === 'tudo' || type === 'produtos') {
            let pq = supabase
                .from("products")
                .select(`
                    id, short_id, status, moderation_status, moderation_reason, name, price, promotional_price, stock_available, stock_quantity, images, video_thumbnail, rating,
                    condition, fulfillment_modes,
                    sales_last_30_days, sales_last_7_days, total_sales, views_last_30_days, favorites_count, marketplace_score,
                    category_id, category:product_categories!category_id(name), created_at,
                    marketplace_category_id, marketplace_category:marketplace_product_categories!marketplace_category_id(name, parent:marketplace_product_categories!parent_id(name)),
                    subcategory_id, subcategory:product_categories!subcategory_id(name),
                    partners!inner(id, is_showcase_active, addresses!partner_id!left(city, state, neighborhood, latitude, longitude, is_default)),
                    stores!left(id, short_id, name, slug, logo_url, banner_url, marketplace_reputation, addresses!store_id!left(city, state, neighborhood, latitude, longitude, is_default), delivery_settings!store_id!left(base_fee, included_km, extra_km_price, max_delivery_km, is_delivery_enabled, delivery_payer)),
                    product_variants(variant_options, price_adjustment, is_active),
                    show_price_in_store
                `)
                .in("status", ["ativo", "active"])
                .is("deleted_at", null)
                .eq("show_in_marketplace", true)
                .in("store_id", storeIds)
                .order("marketplace_score", { ascending: false, nullsFirst: false })
                .order("created_at", { ascending: false })
                .limit(type === 'produtos' || type === 'tudo' ? browseFetchLimit : 0)

            if (limits.cursor) {
                pq = pq.lt("created_at", new Date(limits.cursor).toISOString())
            }
            promises.push(pq)
        }
        if (type === 'tudo' || type === 'servicos') {
            let sq = supabase
                .from("services")
                .select(`
                    id, short_id, status, moderation_status, moderation_reason, name, price, promotional_price, images, video_thumbnail, rating, category_id, duration_minutes, billing_unit, price_type, created_at,
                    marketplace_score, views_count, bookings_last_30_days, bookings_last_7_days, total_bookings, favorites_count,
                    marketplace_category_id, marketplace_category:marketplace_service_categories!marketplace_category_id(name, parent:marketplace_service_categories!parent_id(name)),
                    partners!inner(id, addresses!partner_id!left(city, state, neighborhood, latitude, longitude, is_default)),
                    stores!left(id, short_id, name, slug, logo_url, banner_url, marketplace_reputation, addresses!store_id!left(city, state, neighborhood, latitude, longitude, is_default), delivery_settings!store_id!left(base_fee, included_km, extra_km_price, max_delivery_km, is_delivery_enabled, delivery_payer)),
                    show_price_in_store
                `)
                .in("status", ["ativo", "active"])
                .is("deleted_at", null)
                .eq("show_in_marketplace", true)
                .in("store_id", storeIds)
                .order("marketplace_score", { ascending: false, nullsFirst: false })
                .order("created_at", { ascending: false })
                .limit(type === 'servicos' || type === 'tudo' ? browseFetchLimit : 0)

            if (limits.cursor) {
                sq = sq.lt("created_at", new Date(limits.cursor).toISOString())
            }
            promises.push(sq)
        }
        if (type === 'tudo' || type === 'planos') {
            let rq = supabase
                .from("recurring_plans")
                .select(`
                    id, short_id, name, description, status, moderation_status, moderation_reason, images, show_in_marketplace, partner_id, frequency_type, frequency_interval, created_at,
                    marketplace_score, views_count, signups_last_30_days, signups_last_7_days, total_signups, favorites_count,
                    partners!inner(id, is_showcase_active, addresses!partner_id!left(city, state, neighborhood, latitude, longitude, is_default)),
                    stores!left(id, short_id, name, slug, logo_url, banner_url, marketplace_reputation, addresses!store_id!left(city, state, neighborhood, latitude, longitude, is_default)),
                    recurring_plan_items(
                        id, item_type, product_id, variant_id, service_id, quantity, unit_price,
                        products:product_id(id, name, price, images, video_thumbnail),
                        services:service_id(id, name, price, duration_minutes, images, video_thumbnail)
                    )
                `)
                .eq("status", "active")
                .eq("show_in_marketplace", true)
                .or("moderation_status.eq.approved,moderation_status.is.null")
                .in("store_id", storeIds)
                .order("marketplace_score", { ascending: false, nullsFirst: false })
                .order("created_at", { ascending: false })
                .limit(type === 'planos' || type === 'tudo' ? browseFetchLimit : 0)


            if (limits.cursor) {
                rq = rq.lt("created_at", new Date(limits.cursor).toISOString())
            }
            promises.push(rq)
        }

        const resList = await Promise.all(promises)
        let idx = 0
        if (type === 'tudo' || type === 'produtos') {
            const res = resList[idx++]
            if (res?.error) console.error("[searchMarketplaceByCity] Products query error:", res.error)
            rawProducts = res?.data || []
        }
        if (type === 'tudo' || type === 'servicos') {
            const res = resList[idx++]
            if (res?.error) console.error("[searchMarketplaceByCity] Services query error:", res.error)
            rawServices = res?.data || []
        }
        if (type === 'tudo' || type === 'planos') {
            const res = resList[idx++]
            if (res?.error) console.error("[searchMarketplaceByCity] Plans query error:", res.error)
            rawPlans = res?.data || []
        }
    }

    const normalizedPartners = filteredPartners.map((item: any) => {
        const storeName = item.name || "Vendedor"
        const storeImage = item.logo_url
        const rawPartner = Array.isArray(item.partners) ? item.partners[0] : item.partners
        const addr = pickBestAddress(item.addresses, rawPartner?.addresses)
        const rawDelivery = Array.isArray(item.delivery_settings) ? item.delivery_settings[0] : item.delivery_settings
        const storeCity = addr?.city || null
        const storeState = addr?.state || null
        const storeLat = addr?.latitude ?? null
        const storeLng = addr?.longitude ?? null
        const storeId = item.id
        const categoryName = item.partners?.category?.parent?.name || item.partners?.category?.name || 'Loja Parceira'
        const rep = Number(item.marketplace_reputation ?? item.partners?.marketplace_reputation ?? 0)
        return {
            id: storeId,
            short_id: item.short_id || null,
            name: storeName,
            slug: item.slug,
            description: item.description,
            logo_url: storeImage,
            banner_url: item.banner_url,
            images: [item.banner_url || storeImage || "/images/Placeholder.png"],
            rating: item.rating || 0,
            itemType: 'loja',
            category: categoryName,
            is_showcase_active: item.is_showcase_active !== false,
            delivery_settings: rawDelivery || null,
            marketplace_score: rep,
            marketplace_reputation: rep,
            seller_reputation: rep,
            partners: {
                id: item.partner_id || storeId,
                short_id: item.short_id || null,
                store_id: storeId,
                store_name: storeName,
                slug: item.slug,
                store_image_url: storeImage,
                store_avatar: storeImage || "/images/Placeholder.png",
                banner_url: item.banner_url || null,
                latitude: storeLat,
                longitude: storeLng,
                city: storeCity,
                state: storeState,
                reviewsCount: 0,
                delivery_settings: rawDelivery || null,
                marketplace_reputation: rep,
                seller_reputation: rep,
            },
            created_at: item.created_at
        }
    })

    const normalizedProducts = rawProducts.map((item: any) => {
        const rawPartner = Array.isArray(item.partners) ? item.partners[0] : item.partners
        const rawStore = Array.isArray(item.stores) ? item.stores[0] : item.stores
        const storeId = rawStore?.id || rawPartner?.id
        const storeName = rawStore?.name || "Vendedor"
        const storeImage = rawStore?.logo_url
        const storeAddr = pickBestAddress(rawStore?.addresses, rawPartner?.addresses)
        const rawDelivery = Array.isArray(rawStore?.delivery_settings) ? rawStore.delivery_settings[0] : rawStore?.delivery_settings
        const storeCity = storeAddr?.city || null
        const storeState = storeAddr?.state || null
        const storeLat = storeAddr?.latitude ?? null
        const storeLng = storeAddr?.longitude ?? null
        const rep = Number(rawStore?.marketplace_reputation ?? rawPartner?.marketplace_reputation ?? 0)
        const partner = rawPartner || rawStore ? {
            ...rawPartner,
            id: rawPartner?.id || rawStore?.partner_id,
            store_id: storeId,
            store_name: storeName,
            slug: rawStore?.slug,
            store_image_url: storeImage,
            store_avatar: storeImage || "/images/Placeholder.png",
            latitude: storeLat,
            longitude: storeLng,
            city: storeCity,
            state: storeState,
            delivery_settings: rawDelivery || null,
            marketplace_reputation: rep,
            seller_reputation: rep,
        } : null
        const variantFallback = extractFirstVariantFallback(item.product_variants, Number(item.price))
        const { product_variants, ...rest } = item
        return {
            ...rest,
            marketplace_score: Number(item.marketplace_score || 0),
            sales_last_30_days: Number(item.sales_last_30_days || 0),
            sales_last_7_days: Number(item.sales_last_7_days || 0),
            total_sales: Number(item.total_sales || 0),
            views_last_30_days: Number(item.views_last_30_days || 0),
            favorites_count: Number(item.favorites_count || 0),
            seller_reputation: rep,
            marketplace_reputation: rep,
            category: item.marketplace_category?.parent?.name || item.marketplace_category?.name || item.category?.name || null,
            subcategoryName: item.marketplace_category?.parent ? item.marketplace_category.name : (item.subcategory?.name || null),
            itemType: 'produto',
            partners: partner,
            delivery_settings: rawDelivery || null,
            ...variantFallback
        }
    })

    const normalizedServices = rawServices.map((item: any) => {
        const rawPartner = Array.isArray(item.partners) ? item.partners[0] : item.partners
        const rawStore = Array.isArray(item.stores) ? item.stores[0] : item.stores
        const storeId = rawStore?.id || rawPartner?.id
        const storeName = rawStore?.name || "Vendedor"
        const storeImage = rawStore?.logo_url
        const storeAddr = pickBestAddress(rawStore?.addresses, rawPartner?.addresses)
        const rawDelivery = Array.isArray(rawStore?.delivery_settings) ? rawStore.delivery_settings[0] : rawStore?.delivery_settings
        const storeCity = storeAddr?.city || null
        const storeState = storeAddr?.state || null
        const storeLat = storeAddr?.latitude ?? null
        const storeLng = storeAddr?.longitude ?? null
        const rep = Number(rawStore?.marketplace_reputation ?? rawPartner?.marketplace_reputation ?? 0)
        const partner = rawPartner || rawStore ? {
            ...rawPartner,
            id: rawPartner?.id || rawStore?.partner_id,
            store_id: storeId,
            store_name: storeName,
            slug: rawStore?.slug,
            store_image_url: storeImage,
            store_avatar: storeImage || "/images/Placeholder.png",
            latitude: storeLat,
            longitude: storeLng,
            city: storeCity,
            state: storeState,
            delivery_settings: rawDelivery || null,
            marketplace_reputation: rep,
            seller_reputation: rep,
        } : null
        const categoryName = (item.marketplace_category?.parent?.name || item.marketplace_category?.name || null) as string | null
        const sanitizedCategoryName = categoryName && typeof categoryName === 'string' ? categoryName : null
        const basePrice = Number(item.promotional_price || item.price || 0)
        const originalPrice = item.promotional_price && Number(item.price) > Number(item.promotional_price)
            ? Number(item.price)
            : undefined
        return {
            ...item,
            marketplace_score: Number(item.marketplace_score || 0),
            views_count: Number(item.views_count || 0),
            bookings_last_30_days: Number(item.bookings_last_30_days || 0),
            bookings_last_7_days: Number(item.bookings_last_7_days || 0),
            total_bookings: Number(item.total_bookings || 0),
            favorites_count: Number(item.favorites_count || 0),
            seller_reputation: rep,
            marketplace_reputation: rep,
            price: basePrice,
            originalPrice,
            category: sanitizedCategoryName,
            itemType: 'servico',
            partners: partner,
            delivery_settings: rawDelivery || null,
            duration_minutes: item.duration_minutes ?? null,
            price_type: item.price_type ?? null,
            billing_unit: item.billing_unit ?? null,
            subcategoryName: item.marketplace_category?.parent ? item.marketplace_category.name : null
        }
    })

    const normalizedPlans = rawPlans.map((item: any) => normalizePlan(item))

    let results: any[] = []
    if (type === 'tudo') {
        results = [...normalizedPartners, ...normalizedProducts, ...normalizedServices, ...normalizedPlans]
    } else if (type === 'vitrines') {
        results = normalizedPartners
    } else if (type === 'produtos') {
        results = normalizedProducts
    } else if (type === 'servicos') {
        results = normalizedServices
    } else if (type === 'planos') {
        results = normalizedPlans
    }

    results.sort((a, b) => calcCategoryBrowseScore(b) - calcCategoryBrowseScore(a))
    results = applySellerDiversity(results)

    const finalIds = results.map(r => `${r.itemType}:${r.id}`)
    return { results, filteredIds: finalIds }
}

type BrowseScoreHit = {
    item_type: string
    id: string
    score: number
    created_at: string
    partner_id?: string
}

async function browseMarketplaceByScore(
    type: 'produtos' | 'servicos' | 'vitrines' | 'tudo' | 'planos',
    limits: { vitrines?: number; produtos?: number; servicos?: number; planos?: number; geral?: number; cursor?: number; cursorRank?: number; lastId?: string; partnerIds?: string[] } = {},
): Promise<{ results: any[]; filteredIds: string[] }> {
    const supabase = getAdminClient()
    const limitCount = type === 'tudo'
        ? (limits.geral ?? 60)
        : type === 'vitrines'
            ? (limits.vitrines ?? 40)
            : type === 'produtos'
                ? (limits.produtos ?? 20)
                : type === 'planos'
                    ? (limits.planos ?? 20)
                    : (limits.servicos ?? 20)

    const rpcType = type
    const cursorScore = typeof limits.cursorRank === "number" && Number.isFinite(limits.cursorRank)
        ? limits.cursorRank
        : null
    const { data: hits, error } = await supabase.rpc("browse_marketplace_by_score", {
        p_type: rpcType,
        p_limit: limitCount,
        p_cursor_score: cursorScore,
        p_cursor_id: limits.lastId ? String(limits.lastId) : null,
        p_partner_ids: limits.partnerIds?.length ? limits.partnerIds : null,
        p_store_ids: null,
    })

    if (error || !hits?.length) {
        if (error) {
            console.error("[browseMarketplaceByScore] RPC error, falling back to direct table query:", error.message)
            try {
                const fallbackHits: MarketplaceSearchHit[] = []
                const fetchProducts = type === 'tudo' || type === 'produtos'
                const fetchServices = type === 'tudo' || type === 'servicos'
                const fetchStores = type === 'tudo' || type === 'vitrines'
                const fetchPlans = type === 'tudo' || type === 'planos'

                const promises: Promise<any>[] = []

                if (fetchProducts) {
                    let pq = supabase
                        .from("products")
                        .select("id, marketplace_score, created_at")
                        .eq("is_active", true)
                        .eq("show_in_marketplace", true)
                        .order("marketplace_score", { ascending: false, nullsFirst: false })
                        .limit(type === 'produtos' ? limitCount : Math.min(limitCount, 20))
                    if (limits.partnerIds?.length) {
                        pq = pq.in("partner_id", limits.partnerIds)
                    }
                    promises.push(pq.then((r: any) => (r.data || []).map((p: any) => ({ item_type: "produto", id: p.id, rank: p.marketplace_score || 0, created_at: p.created_at }))))
                }

                if (fetchServices) {
                    let sq = supabase
                        .from("services")
                        .select("id, marketplace_score, created_at")
                        .eq("is_active", true)
                        .is("deleted_at", null)
                        .eq("show_in_marketplace", true)
                        .order("marketplace_score", { ascending: false, nullsFirst: false })
                        .limit(type === 'servicos' ? limitCount : Math.min(limitCount, 20))
                    if (limits.partnerIds?.length) {
                        sq = sq.in("partner_id", limits.partnerIds)
                    }
                    promises.push(sq.then((r: any) => (r.data || []).map((s: any) => ({ item_type: "servico", id: s.id, rank: s.marketplace_score || 0, created_at: s.created_at }))))
                }

                if (fetchStores) {
                    let stq = supabase
                        .from("stores")
                        .select("id, marketplace_reputation, created_at")
                        .eq("is_active", true)
                        .order("marketplace_reputation", { ascending: false, nullsFirst: false })
                        .limit(type === 'vitrines' ? limitCount : Math.min(limitCount, 10))
                    if (limits.partnerIds?.length) {
                        stq = stq.in("partner_id", limits.partnerIds)
                    }
                    promises.push(stq.then((r: any) => (r.data || []).map((st: any) => ({ item_type: "loja", id: st.id, rank: st.marketplace_reputation || 0, created_at: st.created_at }))))
                }

                if (fetchPlans) {
                    let plq = supabase
                        .from("recurring_plans")
                        .select("id, marketplace_score, created_at")
                        .eq("status", "active")
                        .eq("show_in_marketplace", true)
                        .or("moderation_status.eq.approved,moderation_status.is.null")
                        .order("marketplace_score", { ascending: false, nullsFirst: false })
                        .limit(type === 'planos' ? limitCount : Math.min(limitCount, 10))
                    if (limits.partnerIds?.length) {
                        plq = plq.in("partner_id", limits.partnerIds)
                    }
                    promises.push(plq.then((r: any) => (r.data || []).map((pl: any) => ({ item_type: "plano", id: pl.id, rank: pl.marketplace_score || 0, created_at: pl.created_at }))))
                }

                const resolvedArrays = await Promise.all(promises)
                resolvedArrays.forEach(arr => fallbackHits.push(...arr))
                fallbackHits.sort((a, b) => (Number(b.rank) || 0) - (Number(a.rank) || 0))

                if (fallbackHits.length > 0) {
                    const sliced = fallbackHits.slice(0, limitCount)
                    const results = await hydrateMarketplaceSearchHits(sliced, supabase)
                    const diversified = applySellerDiversity(results)
                    const finalIds = diversified.map((r) => `${r.itemType}:${r.id}`)
                    return { results: diversified, filteredIds: finalIds }
                }
            } catch (fallbackErr) {
                console.error("[browseMarketplaceByScore] Table fallback error:", fallbackErr)
            }
        }
        return { results: [], filteredIds: [] }
    }

    const rankedHits = (hits as BrowseScoreHit[]).map((h) => ({
        item_type: h.item_type,
        id: h.id,
        rank: h.score,
        created_at: h.created_at,
    }))

    const results = await hydrateMarketplaceSearchHits(rankedHits as MarketplaceSearchHit[], supabase)
    const diversified = applySellerDiversity(results)
    const finalIds = diversified.map((r) => `${r.itemType}:${r.id}`)
    return { results: diversified, filteredIds: finalIds }
}

// ─── City name resolution for accent-correct display ────────────────────────

const normalizeSlug = (name: string): string =>
    name
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "")

/**
 * Returns a map of ASCII slug → accented city name for all cities with addresses in the DB.
 * Cached for 1 hour to avoid repeated DB queries.
 */
const getCachedCityAccentMap = unstable_cache(
    async (): Promise<Record<string, string>> => {
        const supabase = getAdminClient()
        const { data: addresses, error } = await supabase
            .from("addresses")
            .select("city, state")
            .not("city", "is", null)
            .not("state", "is", null)

        if (error || !addresses) return {}

        const map: Record<string, string> = {}
        for (const addr of addresses) {
            const city = (addr as any).city as string
            const state = (addr as any).state as string
            if (!city || !state) continue
            const slug = `${normalizeSlug(city)}-${state.toLowerCase()}`
            if (!map[slug]) {
                map[slug] = city
            }
        }
        return map
    },
    ["city-accent-map"],
    { revalidate: 3600, tags: ["addresses"] }
)

/**
 * Server action: resolve a batch of city slugs to their accented names.
 * Returns a Record<slug, accentedName> for all resolved slugs.
 */
export async function resolveCityAccentBatch(slugs: string[]): Promise<Record<string, string>> {
    if (!slugs || slugs.length === 0) return {}
    const accentMap = await getCachedCityAccentMap()
    const result: Record<string, string> = {}
    for (const slug of slugs) {
        if (accentMap[slug]) {
            result[slug] = accentMap[slug]
        }
    }
    return result
}

