import { describe, expect, it } from "vitest"
import { getVariantFinalPrice, getVariantPromotionalPrice } from "./variant-pricing"

describe("variant pricing", () => {
  it("uses the stored variant selling price instead of adding it to the product price", () => {
    expect(getVariantFinalPrice(100, 125)).toBe(125)
  })

  it("falls back to the product price when no variant price is configured", () => {
    expect(getVariantFinalPrice(100, 0)).toBe(100)
  })

  it("preserves the product discount amount for the variant", () => {
    expect(getVariantPromotionalPrice(100, 90, 125)).toBe(115)
  })

  it("does not create a variant promotion when the product has no valid promotion", () => {
    expect(getVariantPromotionalPrice(100, 120, 125)).toBeNull()
  })
})
