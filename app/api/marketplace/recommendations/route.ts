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
  stock_quantity, stock_available, condition, fulfillment_modes, created_at, marketplace_score,
  views_last_30_days, sales_last_7_days, sales_last_30_days, total_sales, favorites_count,
  marketplace_category_id,
  marketplace_category:marketplace_product_categories!marketplace_category_id(name, parent:marketplace_product_categories!parent_id(name)),
  product_variants(variant_options, price_adjustment, is_active),
  show_price_in_store
`

const SERVICE_BASE_FIELDS = `
  id, short_id, store_id, partner_id, name, description, price, promotional_price, duration_minutes, price_type, billing_unit,
  fulfillment_modes, show_price_in_store, images, video_thumbnail, rating, created_at, marketplace_score,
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
    store_avatar: storeImage || "/images/Placeholder.png",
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
    condition: item.condition ?? null,
    fulfillment_modes: item.fulfillment_modes ?? null,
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
    fulfillment_modes: item.fulfillment_modes ?? null,
    created_at: item.created_at,
    show_price_in_store: item.show_price_in_store !== false,
    marketplace_score: Number(item.marketplace_score ?? 0),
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
    const onlyType =
      body?.onlyType === "produtos" || body?.onlyType === "servicos"
        ? (body.onlyType as "produtos" | "servicos")
        : undefined
    const rawLimit = Number(body?.limit)
    const requestedLimit =
      Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(60, Math.max(1, Math.floor(rawLimit))) : null
    const allowFallback = Boolean(body?.allowFallback)
    const focusCategory =
      typeof body?.focusCategory === "string" && body.focusCategory.trim().length > 0
        ? body.focusCategory.trim().slice(0, 80)
        : null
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

    if (!summary.hasSignals && !allowFallback && !focusCategory) {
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

    const [productsSection, servicesSection] = await Promise.all([
      onlyType === "servicos"
        ? Promise.resolve(null)
        : buildProductRecommendations(
            supabase,
            summary,
            excludeIds,
            scopes,
            cityPartnerSet,
            statePartnerSet,
            exploreBase,
            requestedLimit ?? 16,
            allowFallback,
            focusCategory,
          ),
      onlyType === "produtos"
        ? Promise.resolve(null)
        : buildServiceRecommendations(
            supabase,
            summary,
            excludeIds,
            scopes,
            cityPartnerSet,
            statePartnerSet,
            exploreBase,
            requestedLimit ?? 14,
            allowFallback,
            focusCategory,
          ),
    ])

    const rawSections: RecommendationSection[] = [productsSection, servicesSection].filter(
      (s): s is RecommendationSection => Boolean(s),
    )

    // Guarantee cross-section uniqueness across returned recommendation sections
    const seenKeys = new Set<string>()
    const sections: RecommendationSection[] = []
    for (const sec of rawSections) {
      const uniqueItems = sec.items.filter((item: any) => {
        const key = `${item.itemType || "item"}-${item.id}`
        if (seenKeys.has(key)) return false
        seenKeys.add(key)
        return true
      })
      if (uniqueItems.length > 0) {
        sections.push({ ...sec, items: uniqueItems })
      }
    }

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

type CategoryNode = { id: string; name: string; parent_id: string | null }

const getCachedCategoryTree = (
  table: "marketplace_product_categories" | "marketplace_service_categories",
) =>
  unstable_cache(
    async (): Promise<CategoryNode[]> => {
      const supabase = getAdminClient()
      const { data } = await supabase.from(table).select("id, name, parent_id")
      return (data || []) as CategoryNode[]
    },
    [`marketplace-recs-cat-tree-v1-${table}`],
    { revalidate: 300, tags: ["categories"] },
  )()

function expandCategoryIdsWithSiblings(catIds: string[], tree: CategoryNode[]): string[] {
  if (catIds.length === 0 || tree.length === 0) return catIds
  const byId = new Map(tree.map((c) => [c.id, c]))
  const rootIds = new Set<string>()
  for (const id of catIds) {
    const node = byId.get(id)
    if (!node) continue
    rootIds.add(node.parent_id || node.id)
  }
  if (rootIds.size === 0) return catIds
  const expanded = new Set<string>(catIds)
  for (const node of tree) {
    const rootId = node.parent_id || node.id
    if (rootIds.has(rootId)) {
      expanded.add(node.id)
    }
  }
  return Array.from(expanded)
}

function findCategoryIdsByMacroName(targetName: string, tree: CategoryNode[]): string[] {
  const targetNorm = normalizeInterestText(targetName)
  if (!targetNorm || tree.length === 0) return []
  const byId = new Map(tree.map((c) => [c.id, c]))
  const matchedRootIds = new Set<string>()
  for (const node of tree) {
    if (normalizeInterestText(node.name) === targetNorm) {
      matchedRootIds.add(node.parent_id || node.id)
    }
  }
  const result = new Set<string>()
  for (const node of tree) {
    const rootId = node.parent_id || node.id
    const rootNode = byId.get(rootId)
    if (
      matchedRootIds.has(rootId) ||
      normalizeInterestText(node.name) === targetNorm ||
      (rootNode && normalizeInterestText(rootNode.name) === targetNorm)
    ) {
      result.add(node.id)
    }
  }
  return Array.from(result)
}

function finalizeCategorySection<T extends { category?: string | null }>(
  mappedItems: T[],
  preferredCategories: { id: string; name: string; score: number }[],
  limit: number,
  isService: boolean,
  focusCategory?: string | null,
): { title: string; items: T[]; focusedCategoryName: string | null } {
  const genericTitle = isService
    ? "Serviços recomendados para você"
    : "Recomendados para você"
  const prefix = isService
    ? "Serviços recomendados em "
    : "Recomendados para você em "
  const minPureCount = isService ? 2 : 3

  // When a specific category was requested (e.g. "Ver tudo" on "Recomendados para você em Alimentação"),
  // strictly keep only items belonging to that category.
  if (focusCategory) {
    const targetNorm = normalizeInterestText(focusCategory)
    const matching = mappedItems.filter(
      (item) => normalizeInterestText(item.category || "") === targetNorm,
    )
    if (matching.length > 0) {
      return {
        title: `${prefix}${focusCategory}`,
        items: matching.slice(0, limit),
        focusedCategoryName: focusCategory,
      }
    }
  }

  const preferredByNorm = new Map<string, string>()
  for (const cat of preferredCategories) {
    const norm = normalizeInterestText(cat.name)
    if (norm && norm !== "categoria" && !preferredByNorm.has(norm)) {
      preferredByNorm.set(norm, cat.name)
    }
  }

  // Prefer a pure category section matching the user's top interest that actually has enough items.
  for (const cat of preferredCategories) {
    const targetNorm = normalizeInterestText(cat.name)
    if (!targetNorm || targetNorm === "categoria") continue
    const matching = mappedItems.filter(
      (item) => normalizeInterestText(item.category || "") === targetNorm,
    )
    if (matching.length >= minPureCount) {
      return {
        title: `${prefix}${cat.name}`,
        items: matching.slice(0, limit),
        focusedCategoryName: cat.name,
      }
    }
  }

  const finalItems = mappedItems.slice(0, limit)
  if (finalItems.length === 0) {
    return { title: genericTitle, items: [], focusedCategoryName: null }
  }

  // Only show "em {Categoria}" if >= 80% of the ACTUAL returned items belong to that category
  // AND that category is one of the user's tracked interests.
  const counts = new Map<string, { name: string; count: number }>()
  for (const item of finalItems) {
    const norm = normalizeInterestText(item.category || "")
    if (!norm) continue
    const prev = counts.get(norm)
    if (prev) {
      prev.count++
    } else {
      counts.set(norm, { name: item.category as string, count: 1 })
    }
  }

  let dominant: { norm: string; name: string; count: number } | null = null
  for (const [norm, entry] of counts.entries()) {
    if (!dominant || entry.count > dominant.count) {
      dominant = { norm, name: entry.name, count: entry.count }
    }
  }

  if (
    dominant &&
    dominant.count / finalItems.length >= 0.8 &&
    preferredByNorm.has(dominant.norm)
  ) {
    const resolvedName = preferredByNorm.get(dominant.norm) || dominant.name
    return {
      title: `${prefix}${resolvedName}`,
      items: finalItems,
      focusedCategoryName: resolvedName,
    }
  }

  return { title: genericTitle, items: finalItems, focusedCategoryName: null }
}

async function buildProductRecommendations(
  supabase: ReturnType<typeof getAdminClient>,
  summary: UserInterestSummary,
  excludeIds: Set<string>,
  scopes: (string[] | null)[],
  cityPartnerSet: Set<string>,
  statePartnerSet: Set<string>,
  exploreBase: string,
  limit = 16,
  allowFallback = false,
  focusCategory: string | null = null,
): Promise<RecommendationSection | null> {
  const rawCatIds = summary.topProductCategories.map((c) => c.id)
  const topKw = summary.topKeywords[0]?.term || ""
  if (rawCatIds.length === 0 && !topKw && !allowFallback && !focusCategory) return null

  const needsTree = rawCatIds.length > 0 || Boolean(focusCategory)
  const tree = needsTree
    ? await getCachedCategoryTree("marketplace_product_categories")
    : []

  const focusCatIds = focusCategory ? findCategoryIdsByMacroName(focusCategory, tree) : []
  const catIds =
    focusCatIds.length > 0
      ? focusCatIds
      : rawCatIds.length > 0
        ? expandCategoryIdsWithSiblings(rawCatIds, tree)
        : []

  const queryCap = limit > 16 ? Math.min(100, limit * 2) : 35
  const kwCap = limit > 16 ? Math.min(80, limit) : 25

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
        .limit(partnerScope ? Math.min(queryCap, 40) : queryCap)
      if (partnerScope) q = q.in("partner_id", partnerScope)
      queries.push(q)
    }

    if (!focusCategory && topKw.length >= 2) {
      const pattern = `%${topKw}%`
      let q = supabase
        .from("products")
        .select(`${PRODUCT_BASE_FIELDS}, ${PARTNER_JOIN}`)
        .in("status", ["ativo", "active"])
        .is("deleted_at", null)
        .eq("show_in_marketplace", true)
        .or(`name.ilike.${pattern},brand.ilike.${pattern}`)
        .order("marketplace_score", { ascending: false, nullsFirst: false })
        .limit(partnerScope ? Math.min(kwCap, 30) : kwCap)
      if (partnerScope) q = q.in("partner_id", partnerScope)
      queries.push(q)
    }

    if (allowFallback && catIds.length === 0 && !topKw && !focusCategory) {
      let q = supabase
        .from("products")
        .select(`${PRODUCT_BASE_FIELDS}, ${PARTNER_JOIN}`)
        .in("status", ["ativo", "active"])
        .is("deleted_at", null)
        .eq("show_in_marketplace", true)
        .order("marketplace_score", { ascending: false, nullsFirst: false })
        .limit(partnerScope ? 30 : Math.min(80, limit))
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
  const expandedCatSet = new Set(catIds)

  const scored = candidates.map((row) => {
    let score = Number(row.marketplace_score || 0)
    score += regionalTierBonus(row.partner_id, cityPartnerSet, statePartnerSet)

    const catIdx = catRankMap.get(row.marketplace_category_id)
    if (catIdx !== undefined) {
      score += 0.25 - catIdx * 0.04
    } else if (expandedCatSet.has(row.marketplace_category_id)) {
      score += 0.16
    }

    const hay = normalizeInterestText(`${row.name || ""} ${row.brand || ""}`)
    for (const kw of summary.topKeywords.slice(0, 3)) {
      if (hay.includes(kw.term)) {
        score += 0.25
        break
      }
    }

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
  const mappedAll = diversified.map(mapProductItem)
  const { title, items, focusedCategoryName } = finalizeCategorySection(
    mappedAll,
    summary.topProductCategories,
    limit,
    false,
    focusCategory,
  )
  if (items.length === 0) return null

  const recCatParam = focusedCategoryName
    ? `&recCat=${encodeURIComponent(focusedCategoryName)}`
    : ""

  return {
    id: "rec-products",
    title,
    subtitle: "",
    items,
    seeMoreLink: `${exploreBase}?section=for-you&type=produtos${recCatParam}`,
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
  limit = 14,
  allowFallback = false,
  focusCategory: string | null = null,
): Promise<RecommendationSection | null> {
  const rawCatIds = summary.topServiceCategories.map((c) => c.id)
  const topKw = summary.topKeywords[0]?.term || ""
  if (rawCatIds.length === 0 && !topKw && !allowFallback && !focusCategory) return null

  const needsTree = rawCatIds.length > 0 || Boolean(focusCategory)
  const tree = needsTree
    ? await getCachedCategoryTree("marketplace_service_categories")
    : []

  const focusCatIds = focusCategory ? findCategoryIdsByMacroName(focusCategory, tree) : []
  const catIds =
    focusCatIds.length > 0
      ? focusCatIds
      : rawCatIds.length > 0
        ? expandCategoryIdsWithSiblings(rawCatIds, tree)
        : []

  const queryCap = limit > 14 ? Math.min(100, limit * 2) : 24
  const kwCap = limit > 14 ? Math.min(80, limit) : 20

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
        .limit(partnerScope ? Math.min(queryCap, 35) : queryCap)
      if (partnerScope) q = q.in("partner_id", partnerScope)
      queries.push(q)
    }

    if (!focusCategory && topKw.length >= 2) {
      const pattern = `%${topKw}%`
      let q = supabase
        .from("services")
        .select(`${SERVICE_BASE_FIELDS}, ${PARTNER_JOIN}`)
        .in("status", ["ativo", "active"])
        .is("deleted_at", null)
        .eq("show_in_marketplace", true)
        .ilike("name", pattern)
        .order("marketplace_score", { ascending: false, nullsFirst: false })
        .limit(partnerScope ? Math.min(kwCap, 25) : kwCap)
      if (partnerScope) q = q.in("partner_id", partnerScope)
      queries.push(q)
    }

    if (allowFallback && catIds.length === 0 && !topKw && !focusCategory) {
      let q = supabase
        .from("services")
        .select(`${SERVICE_BASE_FIELDS}, ${PARTNER_JOIN}`)
        .in("status", ["ativo", "active"])
        .is("deleted_at", null)
        .eq("show_in_marketplace", true)
        .order("marketplace_score", { ascending: false, nullsFirst: false })
        .limit(partnerScope ? 25 : Math.min(80, limit))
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

  const exactCatSet = new Set(rawCatIds)
  const expandedCatSet = new Set(catIds)

  const scored = candidates.map((row) => {
    let score = Number(row.marketplace_score || 0)
    score += regionalTierBonus(row.partner_id, cityPartnerSet, statePartnerSet)
    if (exactCatSet.has(row.marketplace_category_id)) score += 0.3
    else if (expandedCatSet.has(row.marketplace_category_id)) score += 0.18
    const hay = normalizeInterestText(`${row.name || ""} ${row.description || ""}`)
    if (topKw && hay.includes(topKw)) score += 0.2
    return { row, score }
  })
  scored.sort((a, b) => b.score - a.score)

  const diversified = applySellerDiversity(scored.map((s) => s.row))
  const mappedAll = diversified.map(mapServiceItem)
  const { title, items, focusedCategoryName } = finalizeCategorySection(
    mappedAll,
    summary.topServiceCategories,
    limit,
    true,
    focusCategory,
  )
  if (items.length < 2) return null

  const recCatParam = focusedCategoryName
    ? `&recCat=${encodeURIComponent(focusedCategoryName)}`
    : ""

  return {
    id: "rec-services",
    title,
    subtitle: "",
    items,
    seeMoreLink: `${exploreBase}?section=for-you&type=servicos${recCatParam}`,
  }
}
