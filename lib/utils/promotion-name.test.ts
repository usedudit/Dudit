import { describe, expect, it } from "vitest"
import { getPromotionDisplayName } from "./promotion-name"

describe("getPromotionDisplayName", () => {
  it("keeps an already clean promotion name", () => {
    expect(getPromotionDisplayName("Leve 3 Pague 2")).toBe("Leve 3 Pague 2")
  })

  it("removes a repeated segment regardless of casing", () => {
    expect(getPromotionDisplayName("Leve 3 pague 2 - Leve 3 Pague 2")).toBe("Leve 3 Pague 2")
  })

  it("removes the campaign-name prefix", () => {
    expect(
      getPromotionDisplayName(
        "Toda a loja com 20% de desconto - Desconto de 15%",
        "Toda a loja com 20% de desconto",
      ),
    ).toBe("Desconto de 15%")
  })

  it("keeps only the rule summary when the first segment is a campaign name", () => {
    expect(
      getPromotionDisplayName("Toda a loja com 20% de desconto - Desconto de 15%"),
    ).toBe("Desconto de 15%")
  })

  it("handles en dash separators", () => {
    expect(getPromotionDisplayName("Frete grátis – Frete Grátis")).toBe("Frete Grátis")
  })

  it("removes the campaign prefix before collapsing duplicates", () => {
    expect(
      getPromotionDisplayName(
        "Leve 3 pague 2 - Leve 3 Pague 2 - Leve 3 Pague 2",
        "Leve 3 pague 2",
      ),
    ).toBe("Leve 3 Pague 2")
  })

  it("returns an empty string for an empty name", () => {
    expect(getPromotionDisplayName(null)).toBe("")
  })
})
