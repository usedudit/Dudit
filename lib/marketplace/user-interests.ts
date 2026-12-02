/**
 * Client-safe user interest tracking (localStorage) and lightweight personalization helpers.
 * Works for both anonymous visitors and logged-in users with zero DB migrations.
 */

export const USER_INTERESTS_STORAGE_KEY = "dudit_user_interests_v1"
export const USER_INTERESTS_UPDATED_EVENT = "dudit:interests-updated"

const MAX_STORED_EVENTS = 40
const EVENT_TTL_MS = 30 * 24 * 60 * 60 * 1000 // 30 days
const HALF_LIFE_DAYS = 7
const DEDUPE_WINDOW_MS = 2 * 60 * 1000 // 2 minutes

export type InterestAction = "view" | "search" | "video_click" | "favorite"
export type InterestEntityType = "produto" | "servico" | "plano" | "video"

export interface UserInterestEvent {
  ts: number
  action: InterestAction
  entityType?: InterestEntityType
  entityId?: string
  categoryId?: string | null
  categoryName?: string | null
  brand?: string | null
  storeId?: string | null
  partnerId?: string | null
  price?: number | null
  query?: string | null
}

export interface InterestCategoryScore {
  id: string
  name: string
  score: number
}

export interface InterestKeywordScore {
  term: string
  score: number
}

export interface UserInterestSummary {
  topProductCategories: InterestCategoryScore[]
  topServiceCategories: InterestCategoryScore[]
  topKeywords: InterestKeywordScore[]
  topPartnerIds: string[]
  topStoreIds: string[]
  recentViewedIds: string[]
  watchedVideoIds: string[]
  avgProductPrice: number | null
  hasPlanInterest: boolean
  hasSignals: boolean
}

const ACTION_WEIGHTS: Record<InterestAction, number> = {
  view: 1,
  search: 2.5,
  video_click: 3,
  favorite: 4,
}

const PT_STOPWORDS = new Set([
  "para", "com", "sem", "por", "dos", "das", "uma", "uns", "umas", "que",
  "como", "mais", "menos", "muito", "muita", "entre", "sobre", "apos",
  "ate", "pelo", "pela", "pelos", "pelas", "isso", "isto", "esse", "essa",
  "este", "esta", "seu", "sua", "seus", "suas", "nos", "nas", "aos",
  "kit", "novo", "nova", "novos", "novas", "original", "melhor", "oferta",
  "promocao", "barato", "preco", "super", "mega", "ultra", "pro", "plus",
  "servico", "servicos", "produto", "produtos", "plano", "assinatura",
  "unidade", "unidades", "peca", "pecas", "pacote", "combo", "tipo",
])

export function normalizeInterestText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

function extractMeaningfulTokens(text: string, limit = 6): string[] {
  const norm = normalizeInterestText(text)
  if (!norm) return []
  const tokens: string[] = []
  const seen = new Set<string>()
  for (const part of norm.split(" ")) {
    if (part.length < 3 || PT_STOPWORDS.has(part) || /^\d+$/.test(part)) continue
    if (!seen.has(part)) {
      seen.add(part)
      tokens.push(part)
      if (tokens.length >= limit) break
    }
  }
  return tokens
}

function computeTimeDecay(ts: number, now: number): number {
  const ageDays = Math.max(0, (now - ts) / (24 * 60 * 60 * 1000))
  return Math.pow(0.5, ageDays / HALF_LIFE_DAYS)
}

export function getStoredInterestEvents(now = Date.now()): UserInterestEvent[] {
  if (typeof window === "undefined") return []
  try {
    const raw = window.localStorage.getItem(USER_INTERESTS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const cutoff = now - EVENT_TTL_MS
    return parsed
      .filter((e): e is UserInterestEvent => {
        return (
          Boolean(e) &&
          typeof e === "object" &&
          typeof e.ts === "number" &&
          Number.isFinite(e.ts) &&
          e.ts >= cutoff &&
          typeof e.action === "string" &&
          e.action in ACTION_WEIGHTS
        )
      })
      .slice(-MAX_STORED_EVENTS)
  } catch {
    return []
  }
}

export function recordUserInterest(input: Omit<UserInterestEvent, "ts">): void {
  if (typeof window === "undefined") return
  try {
    const now = Date.now()
    const existing = getStoredInterestEvents(now)
    const keyId = (input.entityId || input.query || "").trim().toLowerCase()
    if (!keyId && !input.categoryId && !input.brand && !input.partnerId) return

    const isDuplicate = existing.some((ev) => {
      if (now - ev.ts > DEDUPE_WINDOW_MS) return false
      if (ev.action !== input.action) return false
      const evKey = (ev.entityId || ev.query || "").trim().toLowerCase()
      return evKey === keyId && (ev.entityType || "") === (input.entityType || "")
    })

    if (isDuplicate) return

    const nextEvent: UserInterestEvent = {
      ts: now,
      action: input.action,
      ...(input.entityType ? { entityType: input.entityType } : {}),
      ...(input.entityId ? { entityId: input.entityId } : {}),
      ...(input.categoryId ? { categoryId: input.categoryId } : {}),
      ...(input.categoryName ? { categoryName: input.categoryName } : {}),
      ...(input.brand ? { brand: input.brand } : {}),
      ...(input.storeId ? { storeId: input.storeId } : {}),
      ...(input.partnerId ? { partnerId: input.partnerId } : {}),
      ...(typeof input.price === "number" && Number.isFinite(input.price) && input.price > 0
        ? { price: input.price }
        : {}),
      ...(input.query ? { query: input.query.slice(0, 120) } : {}),
    }

    const updated = [...existing, nextEvent].slice(-MAX_STORED_EVENTS)
    window.localStorage.setItem(USER_INTERESTS_STORAGE_KEY, JSON.stringify(updated))
    window.dispatchEvent(new Event(USER_INTERESTS_UPDATED_EVENT))
  } catch {
    // Ignore storage quota or private mode errors
  }
}

export function buildInterestSummary(
  events: UserInterestEvent[],
  now = Date.now(),
): UserInterestSummary {
  const cutoff = now - EVENT_TTL_MS
  const validEvents = events.filter(
    (ev) => typeof ev.ts === "number" && ev.ts >= cutoff && ev.action in ACTION_WEIGHTS,
  )

  if (validEvents.length === 0) {
    return {
      topProductCategories: [],
      topServiceCategories: [],
      topKeywords: [],
      topPartnerIds: [],
      topStoreIds: [],
      recentViewedIds: [],
      watchedVideoIds: [],
      avgProductPrice: null,
      hasPlanInterest: false,
      hasSignals: false,
    }
  }

  const productCatMap = new Map<string, { id: string; name: string; score: number }>()
  const serviceCatMap = new Map<string, { id: string; name: string; score: number }>()
  const keywordMap = new Map<string, number>()
  const partnerScores = new Map<string, number>()
  const storeScores = new Map<string, number>()
  const recentViewedIds: string[] = []
  const recentViewedSet = new Set<string>()
  const watchedVideoIds: string[] = []
  const watchedVideoSet = new Set<string>()

  let priceWeightedSum = 0
  let priceWeightTotal = 0
  let hasPlanInterest = false

  // Sort newest first for recency lists
  const sortedNewest = [...validEvents].sort((a, b) => b.ts - a.ts)

  for (const ev of sortedNewest) {
    const weight = (ACTION_WEIGHTS[ev.action] || 1) * computeTimeDecay(ev.ts, now)

    if (ev.entityType === "plano") {
      hasPlanInterest = true
    }

    if (ev.entityId) {
      if (ev.entityType === "video") {
        if (!watchedVideoSet.has(ev.entityId)) {
          watchedVideoSet.add(ev.entityId)
          watchedVideoIds.push(ev.entityId)
        }
      } else if (!recentViewedSet.has(ev.entityId)) {
        recentViewedSet.add(ev.entityId)
        recentViewedIds.push(ev.entityId)
      }
    }

    if (ev.categoryId) {
      const catName = (ev.categoryName || "").trim() || "Categoria"
      const targetMap = ev.entityType === "servico" ? serviceCatMap : productCatMap
      const prev = targetMap.get(ev.categoryId)
      if (prev) {
        prev.score += weight
        if (prev.name === "Categoria" && catName !== "Categoria") {
          prev.name = catName
        }
      } else {
        targetMap.set(ev.categoryId, { id: ev.categoryId, name: catName, score: weight })
      }
    }

    if (ev.partnerId) {
      partnerScores.set(ev.partnerId, (partnerScores.get(ev.partnerId) || 0) + weight)
    }

    if (ev.storeId) {
      storeScores.set(ev.storeId, (storeScores.get(ev.storeId) || 0) + weight)
    }

    if (
      ev.entityType === "produto" &&
      typeof ev.price === "number" &&
      Number.isFinite(ev.price) &&
      ev.price > 0
    ) {
      priceWeightedSum += ev.price * weight
      priceWeightTotal += weight
    }

    // Explicit search term gets full weight; brand gets strong weight; viewed titles get lighter weight on top 2 tokens
    if (ev.action === "search" && ev.query) {
      const normSearch = normalizeInterestText(ev.query)
      if (normSearch.length >= 2) {
        keywordMap.set(normSearch, (keywordMap.get(normSearch) || 0) + weight)
      }
      for (const token of extractMeaningfulTokens(ev.query, 3)) {
        if (token !== normSearch) {
          keywordMap.set(token, (keywordMap.get(token) || 0) + weight * 0.6)
        }
      }
    } else {
      if (ev.brand) {
        const normBrand = normalizeInterestText(ev.brand)
        if (normBrand.length >= 2 && !PT_STOPWORDS.has(normBrand)) {
          keywordMap.set(normBrand, (keywordMap.get(normBrand) || 0) + weight * 1.1)
        }
      }
      if (ev.query) {
        for (const token of extractMeaningfulTokens(ev.query, 2)) {
          keywordMap.set(token, (keywordMap.get(token) || 0) + weight * 0.45)
        }
      }
    }
  }

  const topProductCategories = [...productCatMap.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)

  const topServiceCategories = [...serviceCatMap.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)

  const topKeywords = [...keywordMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([term, score]) => ({ term, score }))

  const topPartnerIds = [...partnerScores.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([id]) => id)

  const topStoreIds = [...storeScores.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([id]) => id)

  const avgProductPrice =
    priceWeightTotal > 0 ? Math.round((priceWeightedSum / priceWeightTotal) * 100) / 100 : null

  const hasSignals =
    topProductCategories.length > 0 ||
    topServiceCategories.length > 0 ||
    topKeywords.length > 0 ||
    topPartnerIds.length > 0 ||
    hasPlanInterest

  return {
    topProductCategories,
    topServiceCategories,
    topKeywords,
    topPartnerIds,
    topStoreIds,
    recentViewedIds: recentViewedIds.slice(0, 30),
    watchedVideoIds: watchedVideoIds.slice(0, 30),
    avgProductPrice,
    hasPlanInterest,
    hasSignals,
  }
}

export function getUserInterestSummary(now = Date.now()): UserInterestSummary {
  const events = getStoredInterestEvents(now)
  return buildInterestSummary(events, now)
}

export interface RankableCommunityVideo {
  id: string
  partner_id?: string | null
  store_id?: string | null
  title?: string | null
  description?: string | null
  linked_item_id?: string | null
  views_last_30_days?: number | null
  clicks_last_30_days?: number | null
  published_at?: string | null
}

export function rankCommunityVideosForUser<T extends RankableCommunityVideo>(
  videos: T[],
  summary: UserInterestSummary,
  now = Date.now(),
): T[] {
  if (!summary.hasSignals || videos.length <= 1) return videos

  const partnerSet = new Set(summary.topPartnerIds)
  const storeSet = new Set(summary.topStoreIds)
  const viewedSet = new Set(summary.recentViewedIds)
  const watchedSet = new Set(summary.watchedVideoIds)
  const topKeywordScore = summary.topKeywords[0]?.score || 1

  const scored = videos.map((video, index) => {
    let score = 0

    if (
      (video.partner_id && partnerSet.has(video.partner_id)) ||
      (video.store_id && storeSet.has(video.store_id))
    ) {
      score += 40
    }

    if (video.linked_item_id && viewedSet.has(video.linked_item_id)) {
      score += 25
    }

    const haystack = normalizeInterestText(`${video.title || ""} ${video.description || ""}`)
    if (haystack && summary.topKeywords.length > 0) {
      let kwPoints = 0
      for (const kw of summary.topKeywords) {
        if (haystack.includes(kw.term)) {
          kwPoints += 35 * Math.min(1, kw.score / topKeywordScore)
        }
      }
      score += Math.min(35, kwPoints)
    }

    // Mild popularity + recency tie-breaker (0..15 pts)
    const views = Math.max(0, Number(video.views_last_30_days || 0))
    const clicks = Math.max(0, Number(video.clicks_last_30_days || 0))
    const popNorm = Math.min(1, Math.log(1 + views + clicks * 3) / Math.log(1 + 200))
    let recencyNorm = 0
    if (video.published_at) {
      const ageDays = Math.max(0, (now - new Date(video.published_at).getTime()) / 86_400_000)
      if (Number.isFinite(ageDays)) {
        recencyNorm = Math.max(0, 1 - ageDays / 30)
      }
    }
    score += popNorm * 8 + recencyNorm * 7

    if (watchedSet.has(video.id)) {
      score -= 50
    }

    return { video, score, index }
  })

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    return a.index - b.index
  })

  return scored.map((entry) => entry.video)
}
