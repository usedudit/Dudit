/**
 * Older auto-generated promotion names duplicated the campaign name plus the
 * rule summary (for example, "Leve 3 pague 2 - Leve 3 Pague 2"). That prefix is
 * redundant wherever the promotion is shown on its own, so we strip it for
 * display without depending on a data backfill.
 */

function stripAccents(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
}

function normalizeForKey(value: string): string {
  return stripAccents(value).toLowerCase().replace(/\s+/g, " ").trim()
}

function collapseWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim()
}

const NAME_SEPARATOR = /\s+[-–—]\s+/

function isAutoRuleDescriptor(value: string): boolean {
  const normalized = normalizeForKey(value)
  return (
    /^leve\s+\d+\s*,?\s*pague\s+\d+$/.test(normalized) ||
    normalized === "brinde" ||
    normalized === "frete gratis" ||
    /^desconto\s+de\s+/.test(normalized)
  )
}

/**
 * Returns a promotion name without the campaign-name prefix and without
 * repeated segments (case/accent insensitive).
 */
export function getPromotionDisplayName(
  name?: string | null,
  campaignName?: string | null,
): string {
  const raw = collapseWhitespace(String(name || ""))
  if (!raw) return ""

  const parts = raw.split(NAME_SEPARATOR).map(collapseWhitespace).filter(Boolean)
  if (parts.length < 2) return raw

  const normalizedCampaign = normalizeForKey(String(campaignName || ""))

  while (
    parts.length > 1 &&
    normalizedCampaign &&
    normalizeForKey(parts[0]) === normalizedCampaign
  ) {
    parts.shift()
  }

  while (
    parts.length > 1 &&
    parts.slice(1).some((part) => normalizeForKey(part) === normalizeForKey(parts[0]))
  ) {
    parts.shift()
  }

  if (parts.length === 2 && isAutoRuleDescriptor(parts[1])) {
    parts.shift()
  }

  return parts.join(" - ")
}
