import { describe, it, expect } from "vitest"
import {
  calcCategoryBrowseScore,
  calcTrendingScore,
  calcVendorItemScore,
  sortByVendorRelevance,
  applySellerDiversity,
} from "./ranking"

describe("Marketplace Ranking System", () => {
  describe("calcCategoryBrowseScore", () => {
    it("should calculate browse score combining db marketplace_score and seller reputation without inflating freshness", () => {
      const item = {
        id: "p1",
        itemType: "produto",
        marketplace_score: 0.8,
        marketplace_reputation: 0.9,
      }
      const score = calcCategoryBrowseScore(item)
      // 0.92 * 0.8 + 0.08 * 0.9 = 0.736 + 0.072 = 0.808
      expect(score).toBeCloseTo(0.808, 4)
    })

    it("should read reputation from nested partners or stores object", () => {
      const itemWithPartner = {
        id: "p2",
        itemType: "produto",
        marketplace_score: 0.5,
        partners: { marketplace_reputation: 0.8 },
      }
      // 0.92 * 0.5 + 0.08 * 0.8 = 0.46 + 0.064 = 0.524
      expect(calcCategoryBrowseScore(itemWithPartner)).toBeCloseTo(0.524, 4)

      const itemWithStore = {
        id: "p3",
        itemType: "produto",
        marketplace_score: 0.6,
        stores: { marketplace_reputation: 0.7 },
      }
      // 0.92 * 0.6 + 0.08 * 0.7 = 0.552 + 0.056 = 0.608
      expect(calcCategoryBrowseScore(itemWithStore)).toBeCloseTo(0.608, 4)
    })

    it("should rank an established store with real reputation above a brand-new empty store", () => {
      const matureRealStore = {
        id: "s-real",
        itemType: "loja",
        marketplace_reputation: 0.82,
        marketplace_score: 0.82,
        rating: 5.0,
        created_at: "2025-01-01T00:00:00.000Z",
      }
      const brandNewFakeStore = {
        id: "s-fake",
        itemType: "loja",
        marketplace_reputation: 0.1,
        marketplace_score: 0.1,
        rating: 0,
        created_at: new Date().toISOString(),
      }
      expect(calcCategoryBrowseScore(matureRealStore)).toBeGreaterThan(
        calcCategoryBrowseScore(brandNewFakeStore),
      )
    })

    it("should rank a recently sold product above a brand-new product with zero sales", () => {
      const soldProduct = {
        id: "p-sold",
        itemType: "produto",
        sales_last_30_days: 3,
        sales_last_7_days: 3,
        total_sales: 3,
        views_last_30_days: 20,
        rating: 5.0,
        marketplace_reputation: 0.8,
        created_at: "2025-01-01T00:00:00.000Z",
      }
      const brandNewEmptyProduct = {
        id: "p-new-empty",
        itemType: "produto",
        sales_last_30_days: 0,
        views_last_30_days: 0,
        rating: 0,
        marketplace_reputation: 0.1,
        created_at: new Date().toISOString(),
      }
      expect(calcCategoryBrowseScore(soldProduct)).toBeGreaterThan(
        calcCategoryBrowseScore(brandNewEmptyProduct),
      )
    })

    it("should fallback to calcTrendingScore when marketplace_score is 0 or null", () => {
      const item = {
        id: "p4",
        marketplace_score: 0,
        views_last_30_days: 500,
        sales_last_30_days: 50,
        marketplace_reputation: 0.5,
      }
      const score = calcCategoryBrowseScore(item)
      expect(score).toBeGreaterThan(0.4)
    })
  })

  describe("calcVendorItemScore & sortByVendorRelevance", () => {
    it("should give promotional boost to items on promotion", () => {
      const itemNormal = { marketplace_score: 0.5 }
      const itemPromo = { marketplace_score: 0.5, promotional_price: 19.9 }
      const itemCampaign = { marketplace_score: 0.5, _promotions: [{ id: "promo-1" }] }

      expect(calcVendorItemScore(itemPromo)).toBeGreaterThan(calcVendorItemScore(itemNormal))
      expect(calcVendorItemScore(itemCampaign)).toBeGreaterThan(calcVendorItemScore(itemNormal))
    })

    it("should correctly sort vendor items by score and tie-break by date", () => {
      const olderHigh = { id: "1", marketplace_score: 0.9, created_at: "2026-01-01" }
      const newerLow = { id: "2", marketplace_score: 0.2, created_at: "2026-06-01" }
      const newerTie = { id: "3", marketplace_score: 0.9, created_at: "2026-05-01" }

      const sorted = sortByVendorRelevance([olderHigh, newerLow, newerTie])
      expect(sorted[0].id).toBe("3") // tie-break: newer date
      expect(sorted[1].id).toBe("1")
      expect(sorted[2].id).toBe("2")
    })
  })

  describe("applySellerDiversity", () => {
    it("should prevent more than maxConsecutive items from the same store consecutively", () => {
      const items = [
        { id: "1", store_id: "storeA" },
        { id: "2", store_id: "storeA" },
        { id: "3", store_id: "storeA" },
        { id: "4", store_id: "storeB" },
        { id: "5", store_id: "storeA" },
      ]

      const diversified = applySellerDiversity(items, 2)
      // With maxConsecutive = 2:
      // [1] (storeA, consec=1)
      // [2] (storeA, consec=2)
      // [3] (storeA, consec=3 -> deferred)
      // [4] (storeB, consec=1) -> immediately drains [3] from deferred!
      // [3] (storeA, consec=1)
      // [5] (storeA, consec=2)
      expect(diversified.map(i => i.id)).toEqual(["1", "2", "4", "3", "5"])
    })
  })
})
