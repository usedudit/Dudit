import { NextRequest, NextResponse } from "next/server"
import { unstable_cache } from "next/cache"
import { getAdminClient } from "@/lib/supabase/admin"
import { getCurrentUser } from "@/lib/auth/authorization"
import { checkRateLimitForAPI } from "@/lib/security/require-rate-limit"
import { RateLimitCategory } from "@/lib/rate-limiter"
import { resolveCityAndStateFromSlug } from "@/app/actions/marketplace/products"
import { applySellerDiversity } from "@/lib/marketplace/ranking"
import { isShowcaseAdminSuspended } from "@/lib/commerce/store-showcase"
import { normalizeInterestText, type UserInterestSummary } from "@/lib/marketplace/user-interests"

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const PRODUCT_BASE_FIELDS = `
  id, short_id, store_id, partner_id, name, brand, price, promotional_price, images, video_thumbnail, rating,
  stock_quantity, stock_available, created_at, marketplace_score,
  views_last_30_days, sales_last_7_days, sales_last_30_days, total_sales, favorites_count,
  marketplace_category_id,
  marketplace_category:marketplace_product_categories!marketplace_category_id(name, parent:marketplace_product_categories!parent_id(name)),
  product_variants(variant_options, price_adjustment, is_active),
  show_price_in_store
`

const SERVICE_BASE_FIELDS = `
  id, short_id, store_id, partner_id, name, description, price, promotional_price, duration_minutes, price_type, billing_unit,
  show_price_in_store, images, video_thumbnail, rating, created_at, marketplace_score,
  views_count, bookings_last_30_days, favorites_count,
  marketplace_category_id,
  marketplace_category:marketplace_service_categories!marketplace_category_id(name, parent:marketplace_service_categories!parent_id(name))
`

const PARTNER_JOIN = `
  partners!inner(
    id, is_showcase_active, showcase_suspended_at, showcase_suspended_until,
    addresses!partner_id!left(city, state, neighborhood, latitude, longitude, is_default)
  ),
  stores!left(
    id, short_id, name, slug, description, logo_url, banner_url,
    phone, is_showcase_active, showcase_suspended_at, showcase_suspended_until, marketplace_reputation,
    addresses!store_id!left(city, state, neighborhood, latitude, longitude, is_default),
    delivery_settings!store_id!left(base_fee, included_km, extra_km_price, max_delivery_km, is_delivery_enabled, delivery_payer)
  )
`

const PLAN_FIELDS = `
  id, short_id, name, description, status, moderation_status, moderation_reason, images, show_in_marketplace,
  partner_id, frequency_type, frequency_interval, created_at,
  marketplace_score, views_count, signups_last_30_days, signups_last_7_days, total_signups, favorites_count,
  partners(id, is_showcase_active, showcase_suspended_at, showcase_suspended_until),
  stores!left(
    id, short_id, name, slug, logo_url, banner_url,
    is_showcase_active, showcase_suspended_at, showcase_suspended_until, marketplace_reputation,
    addresses!store_id!left(city, state, neighborhood, latitude, longitude, is_default)
  ),
  recurring_plan_items(
    id, item_type, product_id, variant_id, service_id, quantity, unit_price,
    products:product_id(id, name, price, images, video_thumbnail),
    services:service_id(id, name, price, duration_minutes, images, video_thumbnail)
  )
`

export interface RecommendationSection {
  id: string
  title: string
  subtitle: string
  items: any[]
  seeMoreLink: string
}

function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID_REGEX.test(v)
}

function sanitizePostgrestPattern(raw: string): string {
  return raw
    .replace(/[%_\\(),."']/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60)
}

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

function isRowShowcaseSuspended(row: any): boolean {
  const rawPartner = Array.isArray(row?.partners) ? row.partners[0] : row?.partners
  const rawStore = Array.isArray(row?.stores) ? row.stores[0] : row?.stores
  return isShowcaseAdminSuspended(rawStore) || isShowcaseAdminSuspended(rawPartner)
}

function buildPartnerPayload(row: any) {
  const rawPartner = Array.isArray(row?.partners) ? row.partners[0] : row?.partners
  const rawStore = Array.isArray(row?.stores) ? row.stores[0] : row?.stores
  if (!rawPartner && !rawStore) return null
  const addr = pickBestAddress(rawStore?.addresses, rawPartner?.addresses)
  const rawDelivery = Array.isArray(rawStore?.delivery_settings)
    ? rawStore.delivery_settings[0]
    : rawStore?.delivery_settings
  const storeName = rawStore?.name || "Vendedor"
  const storeImage = rawStore?.logo_url || null
  return {
    id: rawPartner?.id || rawStore?.partner_id,
    store_id: rawStore?.id || rawPartner?.id,
    short_id: rawStore?.short_id || null,
    slug: rawStore?.slug || null,
    store_name: storeName,
    store_image_url: storeImage,
    store_avatar: storeImage || "https://img.dudit.com.br/static/Placeholder.png",
    latitude: addr?.latitude ?? null,
    longitude: addr?.longitude ?? null,
    city: addr?.city || rawStore?.city || null,
    state: addr?.state || rawStore?.state || null,
    neighborhood: addr?.neighborhood ?? null,
    delivery_settings: rawDelivery || null,
    marketplace_reputation: Number(rawStore?.marketplace_reputation ?? 0),
  }
}

function extractFirstVariantFallback(variants: any[] | null | undefined) {
  if (!variants || variants.length === 0) {
    return { fallback_variant_image: null, fallback_variant_price: null }
  }
  const activeVariants = variants.filter((v: any) => v.is_active !== false)
  const withImage =
    activeVariants.find((v: any) => v.variant_options?.image) ||
    variants.find((v: any) => v.variant_options?.image)
  const prices = (activeVariants.length > 0 ? activeVariants : variants)
    .map((v: any) => Number(v.price_adjustment || 0))
    .filter((p: number) => p > 0)
  return {
    fallback_variant_image: withImage?.variant_options?.image || null,
    fallback_variant_price: prices.length > 0 ? Math.min(...prices) : null,
  }
}

function mapProductItem(item: any) {
  const partner = buildPartnerPayload(item)
  const rawStore = Array.isArray(item.stores) ? item.stores[0] : item.stores
  const rawCategory = Array.isArray(item.marketplace_category)
    ? item.marketplace_category[0]
    : item.marketplace_category
  const categoryName = rawCategory?.parent?.name || rawCategory?.name || null
  const subcategoryName = rawCategory?.parent ? rawCategory?.name : null

  const variantFallback = extractFirstVariantFallback(item.product_variants)
  const basePrice = Number(item.promotional_price || item.price || 0)
  const effectivePrice =
    !item.promotional_price && variantFallback.fallback_variant_price
      ? Number(variantFallback.fallback_variant_price)
      : basePrice > 0
        ? basePrice
        : Number(variantFallback.fallback_variant_price || 0)
  const originalPrice = item.promotional_price
    ? Number(item.price) > 0
      ? Number(item.price)
      : variantFallback.fallback_variant_price
        ? Number(variantFallback.fallback_variant_price)
        : undefined
    : undefined

  return {
    id: item.id,
    short_id: item.short_id || null,
    store_id: item.store_id || rawStore?.id || null,
    name: item.name,
    price: effectivePrice,
    originalPrice,
    images: item.images || [],
    video_thumbnail: item.video_thumbnail || null,
    rating: item.rating,
    category: categoryName,
    subcategoryName,
    partners: partner,
    itemType: "produto" as const,
    created_at: item.created_at,
    fallback_variant_price: variantFallback.fallback_variant_price,
    fallback_variant_image: variantFallback.fallback_variant_image,
    product_variants: item.product_variants,
    marketplace_score: Number(item.marketplace_score ?? 0),
    show_price_in_store: item.show_price_in_store !== false,
  }
}

function mapServiceItem(item: any) {
  const partner = buildPartnerPayload(item)
  const rawCategory = Array.isArray(item.marketplace_category)
    ? item.marketplace_category[0]
    : item.marketplace_category
  const categoryName = rawCategory?.parent?.name || rawCategory?.name || null
  const subcategoryName = rawCategory?.parent ? rawCategory?.name : null
  const basePrice = Number(item.promotional_price || item.price || 0)
  const originalPrice =
    item.promotional_price && Number(item.price) > Number(item.promotional_price)
      ? Number(item.price)
      : undefined

  return {
    id: item.id,
    short_id: item.short_id || null,
    name: item.name,
    price: basePrice,
    originalPrice,
    images: item.images || [],
    video_thumbnail: item.video_thumbnail || null,
    rating: item.rating,
    category: categoryName,
    subcategoryName,
    partners: partner,
    itemType: "servico" as const,
    duration_minutes: item.duration_minutes ?? null,
    price_type: item.price_type ?? null,
    billing_unit: item.billing_unit ?? null,
    created_at: item.created_at,
    show_price_in_store: item.show_price_in_store !== false,
    marketplace_score: Number(item.marketplace_score ?? 0),
  }
}

function mapPlanItem(item: any) {
  const partner = buildPartnerPayload(item)
  const rawStore = Array.isArray(item.stores) ? item.stores[0] : item.stores

  let computedPrice = 0
  let firstImage: string | null = null

  if (Array.isArray(item.recurring_plan_items)) {
    for (const planItem of item.recurring_plan_items) {
      const qty = Number(planItem.quantity || 1)
      let itemPrice = Number(planItem.unit_price || 0)
      if (itemPrice <= 0) {
        if (planItem.item_type === "product" && planItem.products) {
          itemPrice = Number(planItem.products.price || 0)
        } else if (planItem.item_type === "service" && planItem.services) {
          itemPrice = Number(planItem.services.price || 0)
        }
      }
      computedPrice += qty * itemPrice

      if (!firstImage) {
        if (planItem.item_type === "product" && planItem.products) {
          const imgs = planItem.products.images
          firstImage = (Array.isArray(imgs) && imgs[0]) || planItem.products.video_thumbnail || null
        } else if (planItem.item_type === "service" && planItem.services) {
          const imgs = planItem.services.images
          firstImage = (Array.isArray(imgs) && imgs[0]) || planItem.services.video_thumbnail || null
        }
      }
    }
  }

  const ownImages = (Array.isArray(item.images) ? item.images : []).filter(
    (img: any): img is string => typeof img === "string" && img.trim().length > 0,
  )
  const fallbackImage =
    firstImage || rawStore?.logo_url || "https://img.dudit.com.br/static/Placeholder.png"
  const finalImages = ownImages.length > 0 ? ownImages : [fallbackImage]

  return {
    id: item.id,
    short_id: item.short_id || null,
    name: item.name,
    description: item.description,
    price: computedPrice,
    images: finalImages,
    itemType: "plano" as const,
    partners: partner,
    frequency_type: item.frequency_type,
    frequency_interval: item.frequency_interval,
    created_at: item.created_at,
    subcategoryName: null,
    marketplace_score: Number(item.marketplace_score || 0),
  }
}

function sanitizeClientSummary(raw: any): UserInterestSummary {
  const safeCats = (arr: any): { id: string; name: string; score: number }[] => {
    if (!Array.isArray(arr)) return []
    return arr
      .filter((c) => c && isUuid(c.id))
      .slice(0, 5)
      .map((c) => ({
        id: c.id,
        name: typeof c.name === "string" ? c.name.slice(0, 80) : "Categoria",
        score: typeof c.score === "number" && Number.isFinite(c.score) ? Math.max(0, c.score) : 1,
      }))
  }

  const safeKeywords = Array.isArray(raw?.topKeywords)
    ? raw.topKeywords
        .filter((k: any) => k && typeof k.term === "string" && k.term.trim().length >= 2)
        .slice(0, 8)
        .map((k: any) => ({
          term: sanitizePostgrestPattern(k.term),
          score: typeof k.score === "number" && Number.isFinite(k.score) ? Math.max(0, k.score) : 1,
        }))
        .filter((k: any) => k.term.length >= 2)
    : []

  const safeUuids = (arr: any, max: number): string[] =>
    Array.isArray(arr) ? arr.filter(isUuid).slice(0, max) : []

  const avgProductPrice =
    typeof raw?.avgProductPrice === "number" && Number.isFinite(raw.avgProductPrice) && raw.avgProductPrice > 0
      ? raw.avgProductPrice
      : null

  const topProductCategories = safeCats(raw?.topProductCategories)
  const topServiceCategories = safeCats(raw?.topServiceCategories)
  const topPartnerIds = safeUuids(raw?.topPartnerIds, 10)
  const topStoreIds = safeUuids(raw?.topStoreIds, 10)
  const recentViewedIds = safeUuids(raw?.recentViewedIds, 30)
  const watchedVideoIds = safeUuids(raw?.watchedVideoIds, 30)
  const hasPlanInterest = Boolean(raw?.hasPlanInterest)

  return {
    topProductCategories,
    topServiceCategories,
    topKeywords: safeKeywords,
    topPartnerIds,
    topStoreIds,
    recentViewedIds,
    watchedVideoIds,
    avgProductPrice,
    hasPlanInterest,
    hasSignals:
      topProductCategories.length > 0 ||
      topServiceCategories.length > 0 ||
      safeKeywords.length > 0 ||
      topPartnerIds.length > 0 ||
      hasPlanInterest,
  }
}

const fetchRegionalPartnerIdsUncached = async (
  slugRaw: string,
): Promise<{ cityPartnerIds: string[] | null; statePartnerIds: string[] | null }> => {
  const slug = slugRaw.trim().toLowerCase()
  if (!slug || slug === "brasil") {
    return { cityPartnerIds: null, statePartnerIds: null }
  }

  let targetCity: string | null = null
  let targetState: string | null = null

  if (slug.startsWith("estado-")) {
    targetState = slug.replace("estado-", "").toUpperCase()
  } else {
    const resolved = await resolveCityAndStateFromSlug(slug)
    if (resolved) {
      targetCity = resolved.city
      targetState = resolved.state.toUpperCase()
    }
  }

  if (!targetState) return { cityPartnerIds: null, statePartnerIds: null }

  const supabase = getAdminClient()
  const { data: stores } = await supabase
    .from("stores")
    .select(
      "id, partner_id, showcase_suspended_at, showcase_suspended_until, partners!inner(showcase_suspended_at, showcase_suspended_until, addresses!partner_id!left(city, state, is_default)), addresses!store_id!left(city, state, is_default)",
    )
    .eq("is_active", true)

  if (!stores || stores.length === 0) {
    return { cityPartnerIds: [], statePartnerIds: [] }
  }

  const cityNorm = targetCity ? normalizeInterestText(targetCity) : null
  const citySet = new Set<string>()
  const stateSet = new Set<string>()

  for (const s of stores as any[]) {
    const p = Array.isArray(s.partners) ? s.partners[0] : s.partners
    if (isShowcaseAdminSuspended(s) || isShowcaseAdminSuspended(p)) continue
    const addr = pickBestAddress(s.addresses, p?.addresses)
    const addrState = (addr?.state || "").trim().toUpperCase()
    if (addrState !== targetState) continue
    if (s.partner_id) stateSet.add(s.partner_id)
    if (cityNorm && addr?.city && normalizeInterestText(addr.city) === cityNorm && s.partner_id) {
      citySet.add(s.partner_id)
    }
  }

  return {
    cityPartnerIds: cityNorm ? Array.from(citySet) : null,
    statePartnerIds: Array.from(stateSet),
  }
}

const getCachedRegionalPartnerIds = (citySlug: string | null) => {
  const key = (citySlug || "brasil").trim().toLowerCase()
  return unstable_cache(
    () => fetchRegionalPartnerIdsUncached(key),
    [`marketplace-recs-partners-v1-${key}`],
    { revalidate: 120, tags: ["stores", "partners", "addresses"] },
  )()
}

function getPartnerScopesForSingleRoundtrip(
  cityPartnerIds: string[] | null,
  statePartnerIds: string[] | null,
): (string[] | null)[] {
  const scopes: (string[] | null)[] = []
  if (cityPartnerIds && cityPartnerIds.length > 0) {
    scopes.push(cityPartnerIds)
  } else if (statePartnerIds && statePartnerIds.length > 0) {
    scopes.push(statePartnerIds)
  }
  scopes.push(null)
  return scopes
}

function regionalTierBonus(
  partnerId: string | null | undefined,
  cityPartnerSet: Set<string>,
  statePartnerSet: Set<string>,
): number {
  if (!partnerId) return 0
  if (cityPartnerSet.has(partnerId)) return 0.5
  if (statePartnerSet.has(partnerId)) return 0.2
  return 0
}

export async function POST(request: NextRequest) {
  try {
    const rateLimit = await checkRateLimitForAPI(RateLimitCategory.API_GENERAL)
    if (rateLimit.limited) {
      return NextResponse.json(rateLimit.body || { error: "Too many requests" }, {
        status: rateLimit.status || 429,
      })
    }

    const body = await request.json().catch(() => ({}))
    const citySlug = typeof body?.citySlug === "string" ? body.citySlug.slice(0, 100) : null
    const summary = sanitizeClientSummary(body?.summary || {})

    const supabase = getAdminClient()
    const excludeIds = new Set<string>(summary.recentViewedIds)

    // Run user check and cached regional partner resolution in parallel
    const [user, regional] = await Promise.all([
      getCurrentUser().catch(() => null),
      getCachedRegionalPartnerIds(citySlug),
    ])

    // Merge logged-in user's recent favorites (cross-device signal)
    if (user?.id) {
      const { data: favs } = await supabase
        .from("favorites")
        .select("item_id, item_type")
        .eq("user_id", user.id)
        .in("item_type", ["produto", "servico"])
        .order("created_at", { ascending: false })
        .limit(25)

      const favProdIds: string[] = []
      const favServIds: string[] = []
      for (const f of favs || []) {
        if (f.item_id) excludeIds.add(f.item_id)
        if (f.item_type === "produto") favProdIds.push(f.item_id)
        else if (f.item_type === "servico") favServIds.push(f.item_id)
      }

      const [prodCatsRes, servCatsRes] = await Promise.all([
        favProdIds.length > 0
          ? supabase
              .from("products")
              .select(
                "marketplace_category_id, marketplace_category:marketplace_product_categories!marketplace_category_id(name, parent:marketplace_product_categories!parent_id(name))",
              )
              .in("id", favProdIds)
          : Promise.resolve({ data: [] as any[] }),
        favServIds.length > 0
          ? supabase
              .from("services")
              .select(
                "marketplace_category_id, marketplace_category:marketplace_service_categories!marketplace_category_id(name, parent:marketplace_service_categories!parent_id(name))",
              )
              .in("id", favServIds)
          : Promise.resolve({ data: [] as any[] }),
      ])

      const mergeCats = (
        rows: any[],
        target: { id: string; name: string; score: number }[],
      ) => {
        const byId = new Map(target.map((c) => [c.id, { ...c }]))
        for (const r of rows || []) {
          if (!r.marketplace_category_id) continue
          const rawCat = Array.isArray(r.marketplace_category)
            ? r.marketplace_category[0]
            : r.marketplace_category
          const name = rawCat?.parent?.name || rawCat?.name || "Categoria"
          const prev = byId.get(r.marketplace_category_id)
          if (prev) {
            prev.score += 3
          } else {
            byId.set(r.marketplace_category_id, {
              id: r.marketplace_category_id,
              name,
              score: 3,
            })
          }
        }
        return [...byId.values()].sort((a, b) => b.score - a.score).slice(0, 5)
      }

      summary.topProductCategories = mergeCats(prodCatsRes.data || [], summary.topProductCategories)
      summary.topServiceCategories = mergeCats(servCatsRes.data || [], summary.topServiceCategories)
      summary.hasSignals =
        summary.hasSignals ||
        summary.topProductCategories.length > 0 ||
        summary.topServiceCategories.length > 0
    }

    if (!summary.hasSignals) {
      return NextResponse.json(
        { sections: [] },
        { headers: { "Cache-Control": "private, no-store" } },
      )
    }

    const { cityPartnerIds, statePartnerIds } = regional
    const cityPartnerSet = new Set(cityPartnerIds || [])
    const statePartnerSet = new Set(statePartnerIds || [])
    const scopes = getPartnerScopesForSingleRoundtrip(cityPartnerIds, statePartnerIds)
    const exploreBase = citySlug ? `/explorar/${citySlug}` : "/explorar/brasil"

    const [productsSection, servicesSection, plansSection] = await Promise.all([
      buildProductRecommendations(
        supabase,
        summary,
        excludeIds,
        scopes,
        cityPartnerSet,
        statePartnerSet,
        exploreBase,
      ),
      buildServiceRecommendations(
        supabase,
        summary,
        excludeIds,
        scopes,
        cityPartnerSet,
        statePartnerSet,
        exploreBase,
      ),
      buildPlanRecommendations(
        supabase,
        summary,
        excludeIds,
        scopes,
        cityPartnerSet,
        statePartnerSet,
        exploreBase,
      ),
    ])

    const sections: RecommendationSection[] = [
      productsSection,
      servicesSection,
      plansSection,
    ].filter((s): s is RecommendationSection => Boolean(s))

    return NextResponse.json(
      { sections },
      { headers: { "Cache-Control": "private, no-store" } },
    )
  } catch (err) {
    console.error("[api/marketplace/recommendations] error:", err)
    return NextResponse.json(
      { sections: [] },
      { status: 200, headers: { "Cache-Control": "private, no-store" } },
    )
  }
}

async function buildProductRecommendations(
  supabase: ReturnType<typeof getAdminClient>,
  summary: UserInterestSummary,
  excludeIds: Set<string>,
  scopes: (string[] | null)[],
  cityPartnerSet: Set<string>,
  statePartnerSet: Set<string>,
  exploreBase: string,
): Promise<RecommendationSection | null> {
  const catIds = summary.topProductCategories.map((c) => c.id)
  const topKw = summary.topKeywords[0]?.term || ""
  if (catIds.length === 0 && !topKw) return null

  const queries: PromiseLike<any>[] = []
  for (const partnerScope of scopes) {
    if (catIds.length > 0) {
      let q = supabase
        .from("products")
        .select(`${PRODUCT_BASE_FIELDS}, ${PARTNER_JOIN}`)
        .in("status", ["ativo", "active"])
        .is("deleted_at", null)
        .eq("show_in_marketplace", true)
        .in("marketplace_category_id", catIds)
        .order("marketplace_score", { ascending: false, nullsFirst: false })
        .limit(partnerScope ? 25 : 35)
      if (partnerScope) q = q.in("partner_id", partnerScope)
      queries.push(q)
    }

    if (topKw.length >= 2) {
      const pattern = `%${topKw}%`
      let q = supabase
        .from("products")
        .select(`${PRODUCT_BASE_FIELDS}, ${PARTNER_JOIN}`)
        .in("status", ["ativo", "active"])
        .is("deleted_at", null)
        .eq("show_in_marketplace", true)
        .or(`name.ilike.${pattern},brand.ilike.${pattern}`)
        .order("marketplace_score", { ascending: false, nullsFirst: false })
        .limit(partnerScope ? 20 : 25)
      if (partnerScope) q = q.in("partner_id", partnerScope)
      queries.push(q)
    }
  }

  const results = await Promise.all(queries)
  const rowMap = new Map<string, any>()
  for (const res of results) {
    for (const row of res?.data || []) {
      if (!isRowShowcaseSuspended(row) && !rowMap.has(row.id)) {
        rowMap.set(row.id, row)
      }
    }
  }
  const rows = Array.from(rowMap.values())

  if (rows.length === 0) return null

  const filtered = rows.filter((r) => !excludeIds.has(r.id))
  const candidates = filtered.length >= 4 ? filtered : rows

  const catRankMap = new Map(summary.topProductCategories.map((c, idx) => [c.id, idx]))
  let kwHitCount = 0

  const scored = candidates.map((row) => {
    let score = Number(row.marketplace_score || 0)
    score += regionalTierBonus(row.partner_id, cityPartnerSet, statePartnerSet)

    const catIdx = catRankMap.get(row.marketplace_category_id)
    if (catIdx !== undefined) {
      score += 0.25 - catIdx * 0.04
    }

    const hay = normalizeInterestText(`${row.name || ""} ${row.brand || ""}`)
    let matchedKw = false
    for (const kw of summary.topKeywords.slice(0, 3)) {
      if (hay.includes(kw.term)) {
        score += 0.25
        matchedKw = true
        break
      }
    }
    if (matchedKw) kwHitCount++

    const price = Number(row.promotional_price || row.price || 0)
    if (summary.avgProductPrice && price > 0) {
      const ratio = price / summary.avgProductPrice
      if (ratio >= 0.5 && ratio <= 1.8) {
        score += 0.08
      }
    }

    return { row, score }
  })

  scored.sort((a, b) => b.score - a.score)
  const diversified = applySellerDiversity(scored.map((s) => s.row))
  const items = diversified.slice(0, 16).map(mapProductItem)
  if (items.length === 0) return null

  const topCat = summary.topProductCategories[0]
  const isKeywordDriven = kwHitCount >= 2 && topKw.length >= 2

  const title =
    topCat && (!isKeywordDriven || catIds.length > 0)
      ? `Recomendados para você em ${topCat.name}`
      : "Recomendados para você"

  const subtitle = isKeywordDriven
    ? `Porque você pesquisou ou viu "${topKw}"`
    : "Com base no que você viu recentemente"

  const seeMoreLink = isKeywordDriven
    ? `${exploreBase}?type=produtos&q=${encodeURIComponent(topKw)}`
    : `${exploreBase}?type=produtos`

  return {
    id: "rec-products",
    title,
    subtitle,
    items,
    seeMoreLink,
  }
}

async function buildServiceRecommendations(
  supabase: ReturnType<typeof getAdminClient>,
  summary: UserInterestSummary,
  excludeIds: Set<string>,
  scopes: (string[] | null)[],
  cityPartnerSet: Set<string>,
  statePartnerSet: Set<string>,
  exploreBase: string,
): Promise<RecommendationSection | null> {
  const catIds = summary.topServiceCategories.map((c) => c.id)
  const topKw = summary.topKeywords[0]?.term || ""
  if (catIds.length === 0 && !topKw) return null

  const queries: PromiseLike<any>[] = []
  for (const partnerScope of scopes) {
    if (catIds.length > 0) {
      let q = supabase
        .from("services")
        .select(`${SERVICE_BASE_FIELDS}, ${PARTNER_JOIN}`)
        .in("status", ["ativo", "active"])
        .is("deleted_at", null)
        .eq("show_in_marketplace", true)
        .in("marketplace_category_id", catIds)
        .order("marketplace_score", { ascending: false, nullsFirst: false })
        .limit(partnerScope ? 20 : 24)
      if (partnerScope) q = q.in("partner_id", partnerScope)
      queries.push(q)
    }

    if (topKw.length >= 2) {
      const pattern = `%${topKw}%`
      let q = supabase
        .from("services")
        .select(`${SERVICE_BASE_FIELDS}, ${PARTNER_JOIN}`)
        .in("status", ["ativo", "active"])
        .is("deleted_at", null)
        .eq("show_in_marketplace", true)
        .ilike("name", pattern)
        .order("marketplace_score", { ascending: false, nullsFirst: false })
        .limit(partnerScope ? 15 : 20)
      if (partnerScope) q = q.in("partner_id", partnerScope)
      queries.push(q)
    }
  }

  const results = await Promise.all(queries)
  const rowMap = new Map<string, any>()
  for (const res of results) {
    for (const row of res?.data || []) {
      if (!isRowShowcaseSuspended(row) && !rowMap.has(row.id)) {
        rowMap.set(row.id, row)
      }
    }
  }
  const rows = Array.from(rowMap.values())

  const filtered = rows.filter((r) => !excludeIds.has(r.id))
  const candidates = filtered.length >= 2 ? filtered : rows
  if (candidates.length < 2) return null

  const scored = candidates.map((row) => {
    let score = Number(row.marketplace_score || 0)
    score += regionalTierBonus(row.partner_id, cityPartnerSet, statePartnerSet)
    if (catIds.includes(row.marketplace_category_id)) score += 0.3
    const hay = normalizeInterestText(`${row.name || ""} ${row.description || ""}`)
    if (topKw && hay.includes(topKw)) score += 0.2
    return { row, score }
  })
  scored.sort((a, b) => b.score - a.score)

  const diversified = applySellerDiversity(scored.map((s) => s.row))
  const items = diversified.slice(0, 14).map(mapServiceItem)
  if (items.length < 2) return null

  const topCat = summary.topServiceCategories[0]
  return {
    id: "rec-services",
    title: topCat ? `Serviços recomendados em ${topCat.name}` : "Serviços que você pode gostar",
    subtitle: "Selecionados de acordo com o seu interesse",
    items,
    seeMoreLink: `${exploreBase}?type=servicos`,
  }
}

async function buildPlanRecommendations(
  supabase: ReturnType<typeof getAdminClient>,
  summary: UserInterestSummary,
  excludeIds: Set<string>,
  scopes: (string[] | null)[],
  cityPartnerSet: Set<string>,
  statePartnerSet: Set<string>,
  exploreBase: string,
): Promise<RecommendationSection | null> {
  if (!summary.hasPlanInterest && summary.topPartnerIds.length === 0 && summary.topKeywords.length === 0) {
    return null
  }

  const queries: PromiseLike<any>[] = scopes.map((partnerScope) => {
    let q = supabase
      .from("recurring_plans")
      .select(PLAN_FIELDS)
      .eq("status", "active")
      .eq("show_in_marketplace", true)
      .or("moderation_status.eq.approved,moderation_status.is.null")
      .order("marketplace_score", { ascending: false, nullsFirst: false })
      .limit(partnerScope ? 20 : 30)
    if (partnerScope) q = q.in("partner_id", partnerScope)
    return q
  })

  const results = await Promise.all(queries)
  const rowMap = new Map<string, any>()
  for (const res of results) {
    for (const row of res?.data || []) {
      if (!isRowShowcaseSuspended(row) && !rowMap.has(row.id)) {
        rowMap.set(row.id, row)
      }
    }
  }
  const rows = Array.from(rowMap.values())

  const filtered = rows.filter((r: any) => !excludeIds.has(r.id))
  const candidates = filtered.length >= 2 ? filtered : rows
  if (candidates.length < 2) return null

  const partnerSet = new Set(summary.topPartnerIds)
  let hasAffinityMatch = summary.hasPlanInterest

  const scored: { row: any; score: number }[] = candidates.map((row: any) => {
    let score = Number(row.marketplace_score || 0)
    score += regionalTierBonus(row.partner_id, cityPartnerSet, statePartnerSet)
    if (row.partner_id && partnerSet.has(row.partner_id)) {
      score += 0.4
      hasAffinityMatch = true
    }
    const hay = normalizeInterestText(`${row.name || ""} ${row.description || ""}`)
    for (const kw of summary.topKeywords.slice(0, 4)) {
      if (hay.includes(kw.term)) {
        score += 0.3
        hasAffinityMatch = true
        break
      }
    }
    return { row, score }
  })

  if (!hasAffinityMatch) return null

  scored.sort((a, b) => b.score - a.score)
  const items = applySellerDiversity(scored.map((s) => s.row)).slice(0, 12).map(mapPlanItem)
  if (items.length < 2) return null

  return {
    id: "rec-plans",
    title: "Assinaturas recomendadas para você",
    subtitle: "Planos que combinam com o que você viu",
    items,
    seeMoreLink: `${exploreBase}?type=assinaturas`,
  }
}
