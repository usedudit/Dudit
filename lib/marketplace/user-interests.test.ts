import { describe, it, expect, beforeEach, vi } from "vitest"
import {
  buildInterestSummary,
  rankCommunityVideosForUser,
  recordUserInterest,
  getStoredInterestEvents,
  USER_INTERESTS_STORAGE_KEY,
  type UserInterestEvent,
} from "./user-interests"

describe("user-interests personalization", () => {
  const now = new Date("2026-12-02T14:00:00Z").getTime()
  const dayMs = 24 * 60 * 60 * 1000

  describe("buildInterestSummary", () => {
    it("returns empty summary when there are no valid events", () => {
      const summary = buildInterestSummary([], now)
      expect(summary.hasSignals).toBe(false)
      expect(summary.topProductCategories).toEqual([])
      expect(summary.topKeywords).toEqual([])
      expect(summary.avgProductPrice).toBeNull()
    })

    it("ranks categories with time decay and weights favorites/searches higher than views", () => {
      const events: UserInterestEvent[] = [
        // Old favorite in category A (14 days ago -> decay 0.25 -> 4 * 0.25 = 1.0)
        {
          ts: now - 14 * dayMs,
          action: "favorite",
          entityType: "produto",
          entityId: "p1",
          categoryId: "cat-a",
          categoryName: "Eletrônicos",
          price: 1000,
        },
        // Recent views in category B (today -> 1 + 1 = 2.0)
        {
          ts: now - 1000,
          action: "view",
          entityType: "produto",
          entityId: "p2",
          categoryId: "cat-b",
          categoryName: "Carros e Utilitários",
          brand: "Porsche",
          price: 400000,
          query: "Porsche 911 Carrera",
        },
        {
          ts: now - 2000,
          action: "view",
          entityType: "produto",
          entityId: "p3",
          categoryId: "cat-b",
          categoryName: "Carros e Utilitários",
          brand: "Porsche",
          price: 500000,
          query: "Porsche Cayenne",
        },
        // Expired event (>30 days ago) should be ignored
        {
          ts: now - 35 * dayMs,
          action: "favorite",
          entityType: "produto",
          entityId: "p-old",
          categoryId: "cat-old",
          categoryName: "Antigos",
          price: 50,
        },
      ]

      const summary = buildInterestSummary(events, now)
      expect(summary.hasSignals).toBe(true)
      expect(summary.topProductCategories[0].id).toBe("cat-b")
      expect(summary.topProductCategories[0].name).toBe("Carros e Utilitários")
      expect(summary.topProductCategories.some((c) => c.id === "cat-old")).toBe(false)
      expect(summary.topKeywords[0].term).toBe("porsche")
      expect(summary.recentViewedIds).toContain("p2")
      expect(summary.recentViewedIds).not.toContain("p-old")
      expect(summary.avgProductPrice).toBeGreaterThan(300000)
    })

    it("tracks service categories and plan interest separately", () => {
      const events: UserInterestEvent[] = [
        {
          ts: now - 1000,
          action: "view",
          entityType: "servico",
          entityId: "s1",
          categoryId: "srv-cat-1",
          categoryName: "Estética Automotiva",
          partnerId: "partner-1",
          query: "Polimento Cristalizado",
        },
        {
          ts: now - 500,
          action: "view",
          entityType: "plano",
          entityId: "plan-1",
          partnerId: "partner-2",
          query: "Clube Lava Rápido",
        },
      ]

      const summary = buildInterestSummary(events, now)
      expect(summary.topServiceCategories).toHaveLength(1)
      expect(summary.topServiceCategories[0].id).toBe("srv-cat-1")
      expect(summary.hasPlanInterest).toBe(true)
      expect(summary.topPartnerIds).toEqual(["partner-2", "partner-1"])
    })
  })

  describe("rankCommunityVideosForUser", () => {
    it("returns original order when user has no signals", () => {
      const empty = buildInterestSummary([], now)
      const videos = [
        { id: "v1", title: "Video 1", partner_id: "p1" },
        { id: "v2", title: "Video 2", partner_id: "p2" },
      ]
      expect(rankCommunityVideosForUser(videos, empty, now)).toEqual(videos)
    })

    it("boosts videos matching user interests/partner and penalizes already watched videos", () => {
      const summary = buildInterestSummary(
        [
          {
            ts: now - 1000,
            action: "search",
            query: "Porsche",
          },
          {
            ts: now - 2000,
            action: "view",
            entityType: "produto",
            entityId: "prod-porsche",
            partnerId: "partner-vip",
            brand: "Porsche",
          },
          {
            ts: now - 3000,
            action: "view",
            entityType: "video",
            entityId: "v-watched",
            partnerId: "partner-vip",
          },
        ],
        now,
      )

      const videos = [
        {
          id: "v-generic",
          title: "Receita de bolo",
          partner_id: "partner-other",
          views_last_30_days: 50,
          published_at: new Date(now - dayMs).toISOString(),
        },
        {
          id: "v-watched",
          title: "Porsche 911 tour",
          partner_id: "partner-vip",
          linked_item_id: "prod-porsche",
          views_last_30_days: 100,
          published_at: new Date(now - dayMs).toISOString(),
        },
        {
          id: "v-match",
          title: "Detalhes do novo Porsche Taycan",
          partner_id: "partner-vip",
          linked_item_id: "prod-porsche",
          views_last_30_days: 10,
          published_at: new Date(now - 2 * dayMs).toISOString(),
        },
      ]

      const ranked = rankCommunityVideosForUser(videos, summary, now)
      expect(ranked.map((v) => v.id)).toEqual(["v-match", "v-watched", "v-generic"])
    })
  })

  describe("recordUserInterest deduplication in localStorage", () => {
    beforeEach(() => {
      const store = new Map<string, string>()
      vi.stubGlobal("window", {
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => store.set(k, v),
          removeItem: (k: string) => store.delete(k),
        },
        dispatchEvent: vi.fn(),
      })
    })

    it("deduplicates identical actions within 2 minutes", () => {
      recordUserInterest({ action: "search", query: "Porsche" })
      recordUserInterest({ action: "search", query: "porsche" })
      recordUserInterest({ action: "view", entityType: "produto", entityId: "p1", query: "Porsche 911" })

      const stored = getStoredInterestEvents()
      expect(stored).toHaveLength(2)
      expect(stored[0].action).toBe("search")
      expect(stored[1].action).toBe("view")
    })
  })
})
