"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { HorizontalCarousel, ItemCard } from "./shared-components"
import type { LocationContext } from "@/lib/utils/location-label"
import { enrichMarketplaceDistance } from "@/lib/services/location.service"
import {
  getUserInterestSummary,
  USER_INTERESTS_UPDATED_EVENT,
  type UserInterestSummary,
} from "@/lib/marketplace/user-interests"

const RECS_CACHE_KEY = "dudit_recs_cache_v3"
const RECS_CACHE_TTL_MS = 2 * 60 * 1000 // 2 minutes

interface RecommendationSection {
  id: string
  title: string
  subtitle?: string
  items: any[]
  seeMoreLink?: string
}

export interface PersonalizedLoadedPayload {
  hasProductsSection: boolean
  itemKeys: string[]
}

interface PersonalizedRecommendationsSectionProps {
  citySlug?: string | null
  userCoords?: { lat: number; lng: number } | null
  locationContext?: LocationContext | null
  isLoggedIn?: boolean
  onLoaded?: (payload: PersonalizedLoadedPayload) => void
}

function buildLoadedPayload(sections: RecommendationSection[]): PersonalizedLoadedPayload {
  const keys = new Set<string>()
  let hasProductsSection = false
  for (const sec of sections) {
    if (sec.id === "rec-products" && sec.items?.length > 0) {
      hasProductsSection = true
    }
    for (const item of sec.items || []) {
      if (item?.id != null) {
        keys.add(`${item.itemType || "produto"}-${item.id}`)
      }
    }
  }
  return { hasProductsSection, itemKeys: Array.from(keys) }
}

function buildCacheFingerprint(
  citySlug: string | null | undefined,
  summary: UserInterestSummary,
  isLoggedIn: boolean,
): string {
  const prodCats = summary.topProductCategories.map((c) => c.id).join(",")
  const servCats = summary.topServiceCategories.map((c) => c.id).join(",")
  const topKw = summary.topKeywords[0]?.term || ""
  const partners = summary.topPartnerIds.slice(0, 3).join(",")
  return `${citySlug || "brasil"}|${isLoggedIn ? 1 : 0}|${prodCats}|${servCats}|${topKw}|${partners}`
}

function readCachedRecommendations(cacheKey: string): RecommendationSection[] | null {
  if (typeof window === "undefined") return null
  try {
    const raw = window.sessionStorage.getItem(RECS_CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (
      parsed &&
      parsed.key === cacheKey &&
      typeof parsed.ts === "number" &&
      Date.now() - parsed.ts < RECS_CACHE_TTL_MS &&
      Array.isArray(parsed.sections)
    ) {
      return parsed.sections
    }
    return null
  } catch {
    return null
  }
}

function writeCachedRecommendations(cacheKey: string, sections: RecommendationSection[]): void {
  if (typeof window === "undefined") return
  try {
    window.sessionStorage.setItem(
      RECS_CACHE_KEY,
      JSON.stringify({ ts: Date.now(), key: cacheKey, sections }),
    )
  } catch {
    // Ignore storage errors
  }
}

export function PersonalizedRecommendationsSection({
  citySlug,
  userCoords,
  locationContext,
  isLoggedIn = false,
  onLoaded,
}: PersonalizedRecommendationsSectionProps) {
  const [rawSections, setRawSections] = useState<RecommendationSection[]>([])
  const [refreshTick, setRefreshTick] = useState(0)

  const onLoadedRef = useRef(onLoaded)
  useEffect(() => {
    onLoadedRef.current = onLoaded
  }, [onLoaded])

  useEffect(() => {
    const handleUpdated = () => setRefreshTick((t) => t + 1)
    window.addEventListener(USER_INTERESTS_UPDATED_EVENT, handleUpdated)
    return () => window.removeEventListener(USER_INTERESTS_UPDATED_EVENT, handleUpdated)
  }, [])

  useEffect(() => {
    const summary = getUserInterestSummary()
    if (!summary.hasSignals && !isLoggedIn) {
      setRawSections([])
      onLoadedRef.current?.({ hasProductsSection: false, itemKeys: [] })
      return
    }

    const cacheKey = buildCacheFingerprint(citySlug, summary, isLoggedIn)
    const cached = readCachedRecommendations(cacheKey)
    if (cached) {
      setRawSections(cached)
      onLoadedRef.current?.(buildLoadedPayload(cached))
      return
    }

    const controller = new AbortController()

    fetch("/api/marketplace/recommendations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        citySlug: citySlug || undefined,
        summary,
      }),
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : { sections: [] }))
      .then((data) => {
        const nextSections: RecommendationSection[] = Array.isArray(data?.sections)
          ? data.sections
          : []
        writeCachedRecommendations(cacheKey, nextSections)
        setRawSections(nextSections)
        onLoadedRef.current?.(buildLoadedPayload(nextSections))
      })
      .catch((err) => {
        if (err?.name === "AbortError") return
      })

    return () => controller.abort()
  }, [citySlug, isLoggedIn, refreshTick])

  const sections = useMemo(() => {
    if (!userCoords || rawSections.length === 0) return rawSections
    return rawSections.map((sec) => ({
      ...sec,
      items: enrichMarketplaceDistance(sec.items || [], userCoords),
    }))
  }, [rawSections, userCoords])

  if (sections.length === 0) return null

  return (
    <>
      {sections.map((section) => {
        if (!section.items || section.items.length === 0) return null
        return (
          <HorizontalCarousel
            key={section.id}
            title={section.title}
            items={section.items}
            seeAllHref={section.seeMoreLink || undefined}
            renderItem={(item: any) => (
              <ItemCard
                product={item}
                userCoords={userCoords}
                locationContext={locationContext}
                className="w-full"
              />
            )}
            itemWidthClass="w-[150px] md:w-[230px]"
          />
        )
      })}
    </>
  )
}
