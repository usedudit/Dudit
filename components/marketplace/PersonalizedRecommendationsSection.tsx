"use client"

import { useEffect, useState } from "react"
import { HorizontalCarousel, ItemCard } from "./shared-components"
import type { LocationContext } from "@/lib/utils/location-label"
import { enrichMarketplaceDistance } from "@/lib/services/location.service"
import {
  getUserInterestSummary,
  USER_INTERESTS_UPDATED_EVENT,
} from "@/lib/marketplace/user-interests"

interface RecommendationSection {
  id: string
  title: string
  subtitle: string
  items: any[]
  seeMoreLink?: string
}

interface PersonalizedRecommendationsSectionProps {
  citySlug?: string | null
  userCoords?: { lat: number; lng: number } | null
  locationContext?: LocationContext | null
  isLoggedIn?: boolean
  onLoaded?: (hasProductsSection: boolean) => void
}

export function PersonalizedRecommendationsSection({
  citySlug,
  userCoords,
  locationContext,
  isLoggedIn = false,
  onLoaded,
}: PersonalizedRecommendationsSectionProps) {
  const [sections, setSections] = useState<RecommendationSection[]>([])
  const [refreshTick, setRefreshTick] = useState(0)

  useEffect(() => {
    const handleUpdated = () => setRefreshTick((t) => t + 1)
    window.addEventListener(USER_INTERESTS_UPDATED_EVENT, handleUpdated)
    return () => window.removeEventListener(USER_INTERESTS_UPDATED_EVENT, handleUpdated)
  }, [])

  useEffect(() => {
    const summary = getUserInterestSummary()
    if (!summary.hasSignals && !isLoggedIn) {
      setSections([])
      onLoaded?.(false)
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
        const rawSections: RecommendationSection[] = Array.isArray(data?.sections)
          ? data.sections
          : []
        const enriched = userCoords
          ? rawSections.map((sec) => ({
              ...sec,
              items: enrichMarketplaceDistance(sec.items || [], userCoords),
            }))
          : rawSections

        setSections(enriched)
        onLoaded?.(enriched.some((s) => s.id === "rec-products" && s.items?.length > 0))
      })
      .catch((err) => {
        if (err?.name === "AbortError") return
      })

    return () => controller.abort()
  }, [citySlug, isLoggedIn, refreshTick, userCoords])

  if (sections.length === 0) return null

  return (
    <>
      {sections.map((section) => {
        if (!section.items || section.items.length === 0) return null
        return (
          <HorizontalCarousel
            key={section.id}
            title={section.title}
            subtitle={section.subtitle}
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
