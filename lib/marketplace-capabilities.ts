import "server-only"

import { cache } from "react"
import { getAdminClient } from "@/lib/supabase/admin"
import { getUsageCounters, getPartnerPlan, getPartnerPlansBatch, type Plan, type UsageCounters } from "@/lib/services/subscription.service"
import { hasMinimumPlan } from "@/lib/subscription/plan-tier"
import { normalizeBusinessInfo } from "@/lib/business-info"
import { resolveActiveResources, type SystemResourceId } from "@/lib/system-resources"

export type MarketplaceOrderFlow = "whatsapp" | "dudit"

export interface MarketplaceCapabilities {
  partnerId: string
  planSlug: string
  /** Fluxo configurado pelo vendedor, antes de considerar os recursos. */
  baseOrderFlow: MarketplaceOrderFlow
  /** Checkout de pedidos pode ser concluído pela Dudit? */
  checkoutViaDudit: boolean
  /** Checkout liberado AGORA (fluxo + recurso + cota mensal do plano). */
  checkoutOpen: boolean
  /** Orçamentos podem ser pedidos pela Dudit? */
  quotesViaDudit: boolean
  /** Orçamento liberado AGORA (fluxo + recurso + cota mensal do plano). */
  quotesOpen: boolean
  returnsViaDudit: boolean
  appointmentsViaDudit: boolean
  /** Agendamento liberado AGORA (fluxo + recurso + cota mensal do plano). */
  appointmentsOpen: boolean
  /** Mercado Pago pode ser oferecido no checkout? (feature do plano) */
  mercadoPagoEnabled: boolean
  /** Cota mensal de pedidos esgotada — a loja atende pelo WhatsApp. */
  ordersLimitReached: boolean
  /** Cota mensal de orçamentos esgotada. */
  quotesLimitReached: boolean
  /** Cota mensal de agendamentos esgotada. */
  appointmentsLimitReached: boolean
  deliveriesEnabled: boolean
  couponsEnabled: boolean
  campaignsEnabled: boolean
  /** Venda nova de assinatura pode ser concluída pela Dudit? */
  recurringEnabled: boolean
  recurringPlansEnabled: boolean
  recurringSubscriptionsEnabled: boolean
  productsEnabled: boolean
  servicesEnabled: boolean
  whatsappPhone: string | null
  activeResources: SystemResourceId[]
  reasons: string[]
}

export interface MarketplaceCapabilitiesOptions {
  storeId?: string | null
  bypassCache?: boolean
}

interface CacheEntry<T> {
  data: T
  expiresAt: number
}

const CAPABILITIES_CACHE_TTL_MS = 60_000 // 60 seconds (invalidated on plan/settings changes)
const CAPABILITIES_CACHE_MAX = 1000
const capabilitiesCache = new Map<string, CacheEntry<MarketplaceCapabilities>>()
const campaignEligibilityCache = new Map<string, CacheEntry<boolean>>()
const campaignEligibilityInflight = new Map<string, Promise<string[]>>()

export function invalidateMarketplaceCapabilitiesCache(partnerId?: string): void {
  // Ensure new callers after a plan/settings change do not join a lookup that
  // started before the invalidation.
  campaignEligibilityInflight.clear()
  if (partnerId) {
    campaignEligibilityCache.delete(partnerId)
    for (const key of capabilitiesCache.keys()) {
      if (key.startsWith(`${partnerId}:`)) {
        capabilitiesCache.delete(key)
      }
    }
  } else {
    capabilitiesCache.clear()
    campaignEligibilityCache.clear()
  }
}

function resolveBaseOrderFlow(
  explicitFlow: unknown,
  businessInfo: { mode?: unknown },
): MarketplaceOrderFlow {
  if (explicitFlow === "whatsapp" || explicitFlow === "dudit") {
    return explicitFlow
  }
  const mode = String(businessInfo?.mode || "").toLowerCase().trim()
  return mode === "quick" || mode === "showcase" ? "whatsapp" : "dudit"
}

function normalizePhone(value: unknown): string | null {
  const phone = typeof value === "string" ? value.replace(/\D/g, "") : ""
  return phone.length > 0 ? phone : null
}

/**
 * Avalia se a cota mensal do plano já foi consumida a partir de um único
 * snapshot de `plan` + `usage_counters` (evita 3 chamadas separadas a checkLimit).
 *
 * Fail-open de propósito: se a leitura do plano ou das cotas falhar, a vitrine
 * continua aberta e o `checkoutCartAction` (fonte autoritativa) ainda bloqueia
 * no momento de fechar o pedido.
 */
function evaluateMonthlyLimitReached(
  plan: Plan | null,
  counters: UsageCounters | null,
  countersFailed: boolean,
  limitName: "monthly_orders" | "monthly_quotes" | "monthly_appointments",
  counterField: "orders_month_count" | "quotes_month_count" | "appointments_month_count",
): boolean {
  if (!plan || countersFailed) return false
  const rawLimit = plan.limits_json?.[limitName]
  if (rawLimit === "unlimited") return false
  const limit =
    rawLimit === undefined || rawLimit === null
      ? 0
      : typeof rawLimit === "number"
        ? rawLimit
        : parseInt(String(rawLimit), 10) || 0
  const current = counters ? Number(counters[counterField] ?? 0) : 0
  return current >= limit
}

/**
 * Resolves the marketplace capabilities of a partner.
 *
 * This is the single source of truth for "can this partner complete X through
 * Dudit?". It combines:
 *  - the explicit `partners.order_flow` (or the mode-based fallback)
 *  - the partner plan
 *  - `partners.business_info.activeResources`
 *
 * ERP route gating only decides which menus appear. Marketplace actions must
 * always call this resolver on the server, because a client can call actions
 * and payment routes directly.
 */
export const resolveMarketplaceCapabilities = cache(
  async (
    partnerId: string,
    options?: MarketplaceCapabilitiesOptions,
  ): Promise<MarketplaceCapabilities> => {
    const storeId = options?.storeId || null
    const cacheKey = `${partnerId}:${storeId || "default"}`

    if (!options?.bypassCache) {
      const cached = capabilitiesCache.get(cacheKey)
      if (cached && Date.now() <= cached.expiresAt) {
        return cached.data
      }
    }

    const admin = getAdminClient()

    const storeQuery = (storeId
      ? admin.from("stores").select("phone").eq("id", storeId).eq("partner_id", partnerId)
      : admin
          .from("stores")
          .select("phone")
          .eq("partner_id", partnerId)
          .order("is_headquarters", { ascending: false })
          .order("created_at", { ascending: true })
    ).limit(1).maybeSingle()

    let countersFailed = false
    const [{ data: partner }, plan, storePhone, usageCounters] = await Promise.all([
      admin
        .from("partners")
        .select("id, order_flow, business_info")
        .eq("id", partnerId)
        .maybeSingle(),
      getPartnerPlan(partnerId).catch(() => null),
      Promise.resolve(storeQuery)
        .then((res: any) => normalizePhone(res?.data?.phone))
        .catch(() => null),
      getUsageCounters(partnerId).catch((error: any) => {
        countersFailed = true
        console.warn("[MARKETPLACE_CAPS] getUsageCounters failed:", error?.message)
        return null
      }),
    ])

    const businessInfo = normalizeBusinessInfo((partner as any)?.business_info)
    const activeResources = resolveActiveResources(businessInfo)
    const resourceSet = new Set(activeResources)
    const hasResource = (resourceId: SystemResourceId) => resourceSet.has(resourceId)

    const planSlug = plan?.slug || "free"
    const baseOrderFlow = resolveBaseOrderFlow((partner as any)?.order_flow, businessInfo)
    const planFeatures = new Set<string>(
      Array.isArray(plan?.features_json) ? plan!.features_json : [],
    )
    const planHasFeature = (feature: string) => planFeatures.has(feature)

    const whatsappPhone = storePhone || null

    const productsEnabled = hasResource("products")
    const servicesEnabled = hasResource("services")
    const appointmentsEnabled = hasResource("appointments") && servicesEnabled
    const deliveriesEnabled = hasResource("deliveries") && hasMinimumPlan(planSlug, "crescer")
    const couponsEnabled = hasResource("coupons") && hasMinimumPlan(planSlug, "crescer")
    const campaignsEnabled = hasResource("campaigns") && hasMinimumPlan(planSlug, "escalar")
    const recurringPlansEnabled = hasResource("recurringPlans") && hasMinimumPlan(planSlug, "escalar")
    const recurringSubscriptionsEnabled =
      hasResource("recurringSubscriptions") && hasMinimumPlan(planSlug, "escalar")

    const reasons: string[] = []
    if (!hasResource("orders")) reasons.push("orders_disabled")
    if (!hasResource("quotes")) reasons.push("quotes_disabled")
    if (!hasResource("returns")) reasons.push("returns_disabled")
    if (!hasResource("appointments")) reasons.push("appointments_disabled")
    if (!hasResource("deliveries")) reasons.push("deliveries_disabled")
    if (!hasResource("coupons")) reasons.push("coupons_disabled")
    if (!hasResource("campaigns")) reasons.push("campaigns_disabled")
    if (!hasResource("recurringPlans")) reasons.push("recurring_plans_disabled")
    if (!hasResource("recurringSubscriptions")) reasons.push("recurring_subscriptions_disabled")
    if (!hasMinimumPlan(planSlug, "crescer")) reasons.push("plan_crescer_required")
    if (!hasMinimumPlan(planSlug, "escalar")) reasons.push("plan_escalar_required")

    // ── Cotas mensais do plano ────────────────────────────────────────────────
    // A vitrine precisa saber ANTES de o comprador montar o carrinho se a loja
    // ainda aceita pedido/orçamento/agendamento. Sem isso, o limite só aparecia
    // no fim do checkout (ou virava erro seco), depois de tudo preenchido.
    const ordersLimitReached = evaluateMonthlyLimitReached(
      plan,
      usageCounters,
      countersFailed,
      "monthly_orders",
      "orders_month_count",
    )
    const quotesLimitReached = evaluateMonthlyLimitReached(
      plan,
      usageCounters,
      countersFailed,
      "monthly_quotes",
      "quotes_month_count",
    )
    const appointmentsLimitReached = evaluateMonthlyLimitReached(
      plan,
      usageCounters,
      countersFailed,
      "monthly_appointments",
      "appointments_month_count",
    )

    if (ordersLimitReached) reasons.push("orders_limit_reached")
    if (quotesLimitReached) reasons.push("quotes_limit_reached")
    if (appointmentsLimitReached) reasons.push("appointments_limit_reached")

    const checkoutViaDudit = baseOrderFlow === "dudit" && hasResource("orders")
    // Mercado Pago é feature paga: sem ela a loja só oferece os métodos
    // manuais ("a combinar", PIX, dinheiro) dentro do checkout da Dudit.
    const mercadoPagoEnabled = checkoutViaDudit && planHasFeature("mercado_pago_checkout")
    if (!mercadoPagoEnabled) reasons.push("mercado_pago_unavailable")

    const quotesViaDudit =
      baseOrderFlow === "dudit" &&
      hasResource("quotes") &&
      planHasFeature("quotes")

    const returnsViaDudit =
      baseOrderFlow === "dudit" &&
      hasResource("returns") &&
      planHasFeature("returns_and_exchanges")

    const appointmentsViaDudit =
      baseOrderFlow === "dudit" &&
      appointmentsEnabled

    const recurringEnabled =
      baseOrderFlow === "dudit" &&
      recurringPlansEnabled &&
      recurringSubscriptionsEnabled

    const result: MarketplaceCapabilities = {
      partnerId,
      planSlug,
      baseOrderFlow,
      checkoutViaDudit,
      checkoutOpen: checkoutViaDudit && !ordersLimitReached,
      quotesViaDudit,
      quotesOpen: quotesViaDudit && !quotesLimitReached,
      returnsViaDudit,
      appointmentsViaDudit,
      appointmentsOpen: appointmentsViaDudit && !appointmentsLimitReached,
      mercadoPagoEnabled,
      ordersLimitReached,
      quotesLimitReached,
      appointmentsLimitReached,
      deliveriesEnabled,
      couponsEnabled,
      campaignsEnabled,
      recurringEnabled,
      recurringPlansEnabled,
      recurringSubscriptionsEnabled,
      productsEnabled,
      servicesEnabled,
      whatsappPhone,
      activeResources,
      reasons,
    }

    if (!options?.bypassCache) {
      capabilitiesCache.set(cacheKey, {
        data: result,
        expiresAt: Date.now() + CAPABILITIES_CACHE_TTL_MS,
      })
    }

    return result
  },
)

/**
 * Lightweight batch filter for `campaignsEnabled` across many partners at once.
 * Avoids the 4*N query storm caused by calling `resolveMarketplaceCapabilities`
 * per partner on marketplace feeds (which also queries `stores.phone` and
 * `usage_counters` unnecessarily).
 *
 * Uses at most 2 queries total (`partners` + `subscriptions`) for all uncached
 * partners combined.
 */
export function filterCampaignEligiblePartnerIds(partnerIds: string[]): Promise<string[]> {
  const uniqueIds = Array.from(new Set(partnerIds.filter(Boolean)))
  if (uniqueIds.length === 0) return Promise.resolve([])

  // Coalesce identical cold-cache checks during traffic bursts. Each caller
  // still gets the same entitlement result; only the shared DB read is reused.
  const inflightKey = [...uniqueIds].sort().join(":")
  const existing = campaignEligibilityInflight.get(inflightKey)
  if (existing) return existing

  const pending = loadCampaignEligiblePartnerIds(uniqueIds)
  campaignEligibilityInflight.set(inflightKey, pending)
  void pending.finally(() => {
    if (campaignEligibilityInflight.get(inflightKey) === pending) {
      campaignEligibilityInflight.delete(inflightKey)
    }
  }).catch(() => {})
  return pending
}

/**
 * Lets marketplace callers skip the promotions query when every partner is
 * already known to be ineligible. Unknown or expired entries deliberately
 * return false so the normal eligibility check still runs.
 */
export function areCachedPartnersCampaignIneligible(partnerIds: string[]): boolean {
  const uniqueIds = Array.from(new Set(partnerIds.filter(Boolean)))
  if (uniqueIds.length === 0) return false

  const now = Date.now()
  return uniqueIds.every((partnerId) => {
    const cachedCap = capabilitiesCache.get(`${partnerId}:default`)
    if (cachedCap && now <= cachedCap.expiresAt) return !cachedCap.data.campaignsEnabled

    const cachedEligibility = campaignEligibilityCache.get(partnerId)
    return Boolean(cachedEligibility && now <= cachedEligibility.expiresAt && !cachedEligibility.data)
  })
}

async function loadCampaignEligiblePartnerIds(uniqueIds: string[]): Promise<string[]> {

  const eligible: string[] = []
  const uncachedIds: string[] = []
  const now = Date.now()

  for (const partnerId of uniqueIds) {
    const cachedCap = capabilitiesCache.get(`${partnerId}:default`)
    if (cachedCap && now <= cachedCap.expiresAt) {
      if (cachedCap.data.campaignsEnabled) eligible.push(partnerId)
      continue
    }
    const cachedElig = campaignEligibilityCache.get(partnerId)
    if (cachedElig && now <= cachedElig.expiresAt) {
      if (cachedElig.data) eligible.push(partnerId)
      continue
    }
    uncachedIds.push(partnerId)
  }

  if (uncachedIds.length === 0) return eligible

  const admin = getAdminClient()
  const [{ data: partnerRows }, plansMap] = await Promise.all([
    admin
      .from("partners")
      .select("id, business_info")
      .in("id", uncachedIds),
    getPartnerPlansBatch(uncachedIds).catch(() => new Map<string, Plan>()),
  ])

  const businessInfoByPartner = new Map<string, unknown>()
  for (const row of partnerRows || []) {
    if ((row as any)?.id) {
      businessInfoByPartner.set((row as any).id, (row as any).business_info)
    }
  }

  const expiresAt = Date.now() + CAPABILITIES_CACHE_TTL_MS
  if (campaignEligibilityCache.size + uncachedIds.length >= CAPABILITIES_CACHE_MAX) {
    campaignEligibilityCache.clear()
  }

  for (const partnerId of uncachedIds) {
    const businessInfo = normalizeBusinessInfo(businessInfoByPartner.get(partnerId))
    const activeResources = resolveActiveResources(businessInfo)
    const planSlug = plansMap.get(partnerId)?.slug || "free"
    const enabled = activeResources.includes("campaigns") && hasMinimumPlan(planSlug, "escalar")
    campaignEligibilityCache.set(partnerId, { data: enabled, expiresAt })
    if (enabled) {
      eligible.push(partnerId)
    }
  }

  return eligible
}

export {
  resolveRecurringPlanSaleBlock,
  type RecurringPlanItemLike,
  type RecurringSaleBlockReason,
} from "@/lib/marketplace-sale-blocks"
