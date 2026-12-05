/**
 * product_variants.price_adjustment is the stored selling price for that
 * variant (integrations and the ERP variation editor both write absolute
 * prices). A missing/zero value keeps the parent product price.
 */
export function getVariantFinalPrice(basePrice: unknown, variantPrice: unknown): number {
  const base = Number(basePrice)
  const variant = Number(variantPrice)
  const safeBase = Number.isFinite(base) && base > 0 ? base : 0
  return Number.isFinite(variant) && variant > 0 ? variant : safeBase
}

/** Apply the product's fixed-price discount to the variant by preserving the
 * variant's difference from the base product price. */
export function getVariantPromotionalPrice(
  basePrice: unknown,
  promotionalPrice: unknown,
  variantPrice: unknown,
): number | null {
  const base = Number(basePrice)
  const promo = Number(promotionalPrice)
  const variant = getVariantFinalPrice(basePrice, variantPrice)
  if (!Number.isFinite(base) || base <= 0 || !Number.isFinite(promo) || promo <= 0 || promo >= base) {
    return null
  }
  return Math.max(0, Math.round((promo + variant - base) * 100) / 100)
}
