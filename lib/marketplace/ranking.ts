/**
 * Client-safe ranking helpers for marketplace list ordering and seller diversity.
 */

export type RankableItem = {
  id: string
  partner_id?: string
  store_id?: string
  itemType?: string
  partners?: { id?: string; store_id?: string; marketplace_reputation?: number; seller_reputation?: number } | null
  stores?: { id?: string; partner_id?: string; marketplace_reputation?: number } | null
  marketplace_score?: number
  seller_reputation?: number
  marketplace_reputation?: number
  rating?: number
  created_at?: string
  _searchRank?: number
}

function logNorm(value: number, cap: number): number {
  const safeVal = Math.max(0, Number(value) || 0)
  const safeCap = Math.max(1, Number(cap) || 1)
  return Math.min(Math.log(1 + safeVal) / Math.log(1 + safeCap), 1)
}

/**
 * Moderate additive freshness bonus (cold-start without overriding real sales):
 * 0-7d +0.05, 8-30d +0.025, 30+d 0
 */
export function freshnessBonus(createdAt: string | undefined | null): number {
  if (!createdAt) return 0
  const ageMs = Date.now() - new Date(createdAt).getTime()
  if (!Number.isFinite(ageMs) || ageMs < 0) return 0
  const days = ageMs / (1000 * 60 * 60 * 24)
  if (days <= 7) return 0.05
  if (days <= 30) return 0.025
  return 0
}

/** Legacy helper kept for compatibility (mild factor: 0-7d 1.05, 8-30d 1.025, 30+d 1.0) */
export function freshnessFactor(createdAt: string | undefined | null): number {
  return 1 + freshnessBonus(createdAt)
}

/**
 * Unified meritocratic item score [0..1] mirroring SQL `calc_marketplace_item_score`:
 * - 42% recent 30d sales/bookings/signups (logarithmic)
 * - 10% recent 7d momentum (logarithmic)
 * - 10% lifetime sales/bookings/signups (logarithmic)
 * - 15% real rating (0..5)
 * - 10% engagement (6% views + 4% favorites, logarithmic)
 * - 8% store reputation
 * - 5% moderate additive freshness (never overrides real sales)
 */
export function calcTrendingScore(item: {
  sales_last_30_days?: number
  sales_last_7_days?: number
  total_sales?: number
  bookings_last_30_days?: number
  bookings_last_7_days?: number
  total_bookings?: number
  signups_last_30_days?: number
  signups_last_7_days?: number
  total_signups?: number
  views_count?: number
  views_last_30_days?: number
  favorites_count?: number
  rating?: number
  seller_reputation?: number
  marketplace_reputation?: number
  partners?: { marketplace_reputation?: number; seller_reputation?: number } | null
  stores?: { marketplace_reputation?: number } | null
  created_at?: string
  itemType?: string
}): number {
  const isPlan = item.itemType === "plano"
  const recent30d =
    Number(item.sales_last_30_days || 0) ||
    Number(item.bookings_last_30_days || 0) ||
    Number(item.signups_last_30_days || 0)
  const recent7d =
    Number(item.sales_last_7_days || 0) ||
    Number(item.bookings_last_7_days || 0) ||
    Number(item.signups_last_7_days || 0)
  const totalSales =
    Number(item.total_sales || 0) ||
    Number(item.total_bookings || 0) ||
    Number(item.total_signups || 0)

  const views = Number(item.views_last_30_days ?? item.views_count ?? 0)
  const favorites = Number(item.favorites_count ?? 0)
  const rating = Math.min(Math.max(Number(item.rating ?? 0), 0), 5)
  const sellerRep = Math.min(
    Math.max(
      Number(
        item.seller_reputation ??
        item.marketplace_reputation ??
        item.partners?.marketplace_reputation ??
        item.partners?.seller_reputation ??
        item.stores?.marketplace_reputation ??
        0
      ),
      0
    ),
    1
  )

  const storeRepWeight =
    recent30d > 0 || totalSales > 0 || rating > 0
      ? 0.08
      : views > 0 || favorites > 0
        ? 0.04
        : 0.016

  const score =
    0.42 * logNorm(recent30d, isPlan ? 20 : 30) +
    0.10 * logNorm(recent7d, 10) +
    0.10 * logNorm(totalSales, isPlan ? 50 : 100) +
    0.15 * (rating / 5) +
    0.06 * logNorm(views, 300) +
    0.04 * logNorm(favorites, 20) +
    storeRepWeight * sellerRep +
    freshnessBonus(item.created_at)

  return Math.min(Math.max(score, 0), 1)
}

/**
 * Marketplace browse score [0..1] for products, services, plans, and stores.
 * - Stores/vitrines: 75% store reputation + 25% real rating (no freshness penalty on mature stores).
 * - Products/services/plans: trusts DB `marketplace_score` (or falls back to `calcTrendingScore`)
 *   with a light seller-reputation tie-in and NO double/triple freshness multiplication.
 */
export function calcCategoryBrowseScore(
  item: RankableItem & {
    marketplace_score?: number
    seller_reputation?: number
    marketplace_reputation?: number
    sales_last_30_days?: number
    sales_last_7_days?: number
    total_sales?: number
    bookings_last_30_days?: number
    bookings_last_7_days?: number
    total_bookings?: number
    signups_last_30_days?: number
    signups_last_7_days?: number
    total_signups?: number
    views_last_30_days?: number
    views_count?: number
    favorites_count?: number
    itemType?: string
  },
): number {
  const sellerRep = Math.min(
    Math.max(
      Number(
        item.seller_reputation ??
        item.marketplace_reputation ??
        (item.partners as any)?.marketplace_reputation ??
        (item.stores as any)?.marketplace_reputation ??
        0
      ),
      0
    ),
    1
  )
  const ratingNorm = Math.min(Math.max(Number(item.rating ?? 0), 0), 5) / 5

  // Stores/vitrines rank strictly by store reputation + real rating (never penalized for being established)
  if (item.itemType === "loja" || item.itemType === "vitrine") {
    const rep = Math.max(sellerRep, Math.min(Math.max(Number(item.marketplace_score ?? 0), 0), 1))
    return Math.min(Math.max(rep > 0 ? rep * 0.8 + ratingNorm * 0.2 : ratingNorm * 0.2, 0), 1)
  }

  const dbScore = Math.min(Math.max(Number(item.marketplace_score ?? 0), 0), 1)
  const computed = calcTrendingScore(item)
  const baseScore = dbScore > 0 ? Math.max(dbScore, computed) : computed

  // Only give full store-reputation tie-in when the item itself has activity (avoids zero-activity items overtaking active ones)
  const hasOwnActivity =
    Number(item.sales_last_30_days || 0) > 0 ||
    Number(item.total_sales || 0) > 0 ||
    Number(item.bookings_last_30_days || 0) > 0 ||
    Number(item.total_bookings || 0) > 0 ||
    Number(item.signups_last_30_days || 0) > 0 ||
    Number(item.total_signups || 0) > 0 ||
    Number(item.views_last_30_days ?? item.views_count ?? 0) > 0 ||
    Number(item.favorites_count ?? 0) > 0 ||
    ratingNorm > 0

  const repWeight = hasOwnActivity ? 0.08 : 0.02
  return Math.min(Math.max((1 - repWeight) * baseScore + repWeight * sellerRep, 0), 1)
}

function getPartnerId(item: RankableItem): string | null {
  if (item.partner_id) return item.partner_id
  const p = item.partners
  if (p && typeof p === "object" && "id" in p) return p.id || null
  return null
}

/**
 * Resolve the store identity for diversity deduplication.
 * Uses store_id when available (store-aware), falls back to partner_id for legacy items.
 */
function getStoreId(item: RankableItem): string | null {
  if (item.store_id) return item.store_id
  const p = item.partners
  if (p && typeof p === "object" && "store_id" in p) return (p as any).store_id || null
  return getPartnerId(item)
}

/**
 * Lightweight seller diversity: avoid more than 2 consecutive items from same seller.
 * Deduplicates by store_id when available, falls back to partner_id for legacy items.
 * O(n) single pass - swaps in a different-seller item when needed.
 */
export function applySellerDiversity<T extends RankableItem>(items: T[], maxConsecutive = 2): T[] {
  if (items.length <= maxConsecutive) return items

  const result: T[] = []
  const deferred: T[] = []

  const countTailConsecutive = (sid: string | null): number => {
    if (!sid) return 0
    let count = 0
    for (let i = result.length - 1; i >= 0; i--) {
      if (getStoreId(result[i]) === sid) count++
      else break
    }
    return count
  }

  // Drain highest-ranked deferred items as soon as the consecutive cap allows
  const drainDeferred = () => {
    let placed = true
    while (placed && deferred.length > 0) {
      placed = false
      for (let i = 0; i < deferred.length; i++) {
        const sid = getStoreId(deferred[i])
        if (countTailConsecutive(sid) < maxConsecutive) {
          result.push(deferred.splice(i, 1)[0])
          placed = true
          break
        }
      }
    }
  }

  for (const item of items) {
    drainDeferred()

    const sid = getStoreId(item)
    if (!sid || countTailConsecutive(sid) < maxConsecutive) {
      result.push(item)
      drainDeferred()
    } else {
      deferred.push(item)
    }
  }

  drainDeferred()
  return [...result, ...deferred]
}

export function sortByTrendingScore<T extends Parameters<typeof calcTrendingScore>[0]>(items: T[]): T[] {
  return [...items].sort((a, b) => calcTrendingScore(b) - calcTrendingScore(a))
}

/**
 * Ranqueamento unificado do marketplace para listagens do /explorar
 * (produtos, serviços, planos e vitrines, tanto locais quanto em anéis distantes).
 * Combina o score do marketplace (`calcCategoryBrowseScore`) com a relevância textual
 * (`_searchRank`) quando há busca, seguido de diversidade de vendedores.
 */
export function rankMarketplaceItems<T extends Record<string, any>>(
  items: T[],
  options: { applyDiversity?: boolean; maxConsecutive?: number } = {},
): T[] {
  if (!Array.isArray(items) || items.length <= 1) return items

  const scored = items.map((item) => {
    const browseScore = calcCategoryBrowseScore(item as unknown as RankableItem)
    const rawRank =
      typeof item._searchRank === "number" && Number.isFinite(item._searchRank)
        ? item._searchRank
        : null
    return { item, browseScore, rawRank }
  })

  const finiteRanks = scored.map((s) => s.rawRank).filter((v): v is number => v !== null)
  const hasSearchRank = finiteRanks.length > 0
  const minRank = hasSearchRank ? Math.min(...finiteRanks) : 0
  const spanRank = hasSearchRank ? Math.max(...finiteRanks) - minRank : 0

  scored.sort((a, b) => {
    const normRankA = a.rawRank === null ? 0 : (spanRank > 0 ? (a.rawRank - minRank) / spanRank : 0.5)
    const normRankB = b.rawRank === null ? 0 : (spanRank > 0 ? (b.rawRank - minRank) / spanRank : 0.5)
    const totalA = hasSearchRank ? 0.6 * a.browseScore + 0.4 * normRankA : a.browseScore
    const totalB = hasSearchRank ? 0.6 * b.browseScore + 0.4 * normRankB : b.browseScore
    if (Math.abs(totalB - totalA) > 0.0001) return totalB - totalA
    return new Date(b.item.created_at || 0).getTime() - new Date(a.item.created_at || 0).getTime()
  })

  const sorted = scored.map((s) => s.item)
  return options.applyDiversity === false
    ? sorted
    : (applySellerDiversity(sorted as unknown as RankableItem[], options.maxConsecutive ?? 2) as unknown as T[])
}

/**
 * Score calculation for items inside a vendor's storefront.
 * Combines database marketplace_score with client-side trending signals,
 * featured/highlighted boost, and promotional boost.
 */
export function calcVendorItemScore(item: any): number {
  if (!item) return 0
  const dbScore = Number(item.marketplace_score || 0)
  const trending = calcTrendingScore(item)
  const hasPromo = (item.promotional_price || item.is_on_promotion || (Array.isArray(item._promotions) && item._promotions.length > 0)) ? 0.1 : 0

  return Math.max(dbScore, trending) + hasPromo
}

/**
 * Sorts products or services for a vendor storefront according to marketplace criteria:
 * 1. Marketplace / Trending Score + Featured/Promo boost
 * 2. Tie-break by creation date (newest first)
 */
export function sortByVendorRelevance<T extends { created_at?: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const scoreA = calcVendorItemScore(a)
    const scoreB = calcVendorItemScore(b)
    const diff = scoreB - scoreA
    if (Math.abs(diff) > 0.0001) return diff
    return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
  })
}

