import { formatPaymentMethodLabel } from "@/lib/utils/payment-method-label"

/**
 * Sanitizes and cleans order notes by removing internal tracking markers
 * and cancellation system lines, returning only genuine user/customer notes.
 */
export function cleanOrderNotes(value?: string | null): string {
  if (!value) return ""
  return String(value)
    .replace(/\n*Pedido cancelado por:[\s\S]*$/i, "")
    .replace(/service_order:[0-9a-f-]+:order/gi, "")
    .replace(/^Pedido criado a partir do orçamento\s+[^\n.]*(\.|\n|$)/gim, "")
    .trim()
}

/**
 * Normalizes order source labels for UI display.
 * E.g., maps legacy 'admin_service_order' to 'Ordem de Serviço'.
 */
export function normalizeOrderSource(source?: string | null): string {
  if (!source) return "Manual"
  const trimmed = source.trim()
  if (trimmed === "admin_service_order") return "Ordem de Serviço"
  if (trimmed === "Direct Sales") return "Manual"
  if (trimmed === "Online Store") return "Loja Online"
  return trimmed
}

/**
 * Placeholders used by orders when no real payment method was registered.
 */
export const UNDEFINED_PAYMENT_PLACEHOLDERS = [
  "método não definido",
  "metodo nao definido",
  "não informado",
  "nao informado",
  "",
]

export const ONLINE_ORDER_SOURCES = [
  "marketplace",
  "vitrine online",
  "online store",
  "loja online",
  "online",
]

export function isOnlineMarketplaceOrder(source?: string | null): boolean {
  if (!source) return false
  const normalized = String(source).trim().toLowerCase()
  return ONLINE_ORDER_SOURCES.some((s) => normalized.includes(s))
}

interface PaymentMethodSource {
  payment_method?: string | null
  payment_breakdown?: unknown
  checkout_fulfillment?: Record<string, unknown> | null
  total_amount?: number | null
}

const INACTIVE_PAYMENT_LEG_STATUSES = new Set([
  "rejected",
  "cancelled",
  "canceled",
  "expired",
  "refunded",
  "charged_back",
])

/**
 * Returns the active payment legs from `payment_breakdown`.
 *
 * Unlike legacy callers that mistakenly filtered out `!leg?.checkoutPricing`,
 * marketplace checkout attaches `checkoutPricing` directly onto real payment
 * legs (e.g. Pix or Cartão alongside `store_credit`), so every entry with a
 * `method` is considered.
 *
 * Rules:
 * - Received/settled legs (`amountReceived ?? amount > 0.009`) are always kept.
 * - Unpaid/pending legs (`amountReceived === 0` with `effectiveAmount ?? amount > 0.009`
 *   and status not rejected/cancelled/expired) are also kept when no received leg
 *   exists yet OR when the received legs do not yet cover the order total
 *   (e.g. `store_credit` paid + `Pix` via Mercado Pago awaiting payment).
 */
export function getActivePaymentBreakdownEntries(
  breakdown: unknown,
  options?: { totalAmount?: number | null },
): any[] {
  if (!Array.isArray(breakdown)) return []

  const methodEntries = breakdown.filter(
    (leg: any) => leg && typeof leg === "object" && Boolean(String(leg?.method || "").trim()),
  )
  if (methodEntries.length === 0) return []

  const receivedEntries = methodEntries.filter(
    (leg: any) => Number(leg?.amountReceived ?? leg?.amount ?? 0) > 0.009,
  )

  const pendingEntries = methodEntries.filter((leg: any) => {
    const received = Number(leg?.amountReceived ?? leg?.amount ?? 0)
    if (received > 0.009) return false
    const planned = Number(leg?.effectiveAmount ?? leg?.amount ?? 0)
    if (planned <= 0.009) return false
    const status = String(leg?.mpPaymentStatus ?? leg?.paymentStatus ?? "").trim().toLowerCase()
    if (status && INACTIVE_PAYMENT_LEG_STATUSES.has(status)) return false
    return true
  })

  if (receivedEntries.length > 0) {
    if (pendingEntries.length === 0) return receivedEntries

    const totalAmount = Number(options?.totalAmount ?? 0)
    const receivedSum = receivedEntries.reduce(
      (sum: number, leg: any) => sum + Number(leg?.amountReceived ?? leg?.effectiveAmount ?? leg?.amount ?? 0),
      0,
    )
    if (totalAmount > 0.009 && receivedSum >= totalAmount - 0.009) {
      return receivedEntries
    }

    return [...receivedEntries, ...pendingEntries]
  }

  return pendingEntries.length > 0 ? pendingEntries : methodEntries
}

/**
 * Resolves the raw display label for `PaymentMethodIndicator` (preserving
 * installment suffixes like " - 2x" for single-method orders and returning
 * "Múltiplos meios" whenever 2+ distinct active payment methods exist).
 */
export function resolveOrderPaymentIndicatorLabel(
  order?: PaymentMethodSource | null,
): string | null {
  const activeEntries = getActivePaymentBreakdownEntries(order?.payment_breakdown, {
    totalAmount: order?.total_amount,
  })
  const distinctKeys = new Set(
    activeEntries
      .map((leg: any) => {
        const formatted = formatPaymentMethodLabel(String(leg?.method || ""), null)
        return (formatted || String(leg?.method || "")).toLowerCase().trim()
      })
      .filter(Boolean),
  )

  let pmLabel: string | null = null
  if (distinctKeys.size > 1) {
    return "Múltiplos meios"
  }

  if (activeEntries.length >= 1) {
    pmLabel = activeEntries[0]?.method || order?.payment_method || null
  } else {
    pmLabel = order?.payment_method || null
  }

  if (
    pmLabel &&
    activeEntries.length === 1 &&
    Number(activeEntries[0]?.installmentNumber || 0) > 1 &&
    !/\s+-\s*\d+x\s*$/i.test(pmLabel)
  ) {
    pmLabel = `${pmLabel} - ${activeEntries[0].installmentNumber}x`
  }

  return pmLabel
}

/**
 * Resolves the payment method label used to display/filter an order.
 * Mirrors the breakdown-aware logic used by the order list rows and
 * normalizes it ("credit_card" -> "Cartão de Crédito", drops " - 2x", etc).
 */
export function resolveOrderPaymentMethodLabel(order?: PaymentMethodSource | null): string {
  const activeEntries = getActivePaymentBreakdownEntries(order?.payment_breakdown, {
    totalAmount: order?.total_amount,
  })
  const distinctKeys = new Set(
    activeEntries
      .map((leg: any) => {
        const formatted = formatPaymentMethodLabel(String(leg?.method || ""), null)
        return (formatted || String(leg?.method || "")).toLowerCase().trim()
      })
      .filter(Boolean),
  )

  if (distinctKeys.size > 1) return "Múltiplos meios"

  const source = activeEntries[0]?.method || order?.payment_method || ""
  const cleaned = String(source)
    .trim()
    .replace(/\s+-\s*\d+x\s*$/i, "")

  if (!UNDEFINED_PAYMENT_PLACEHOLDERS.includes(cleaned.toLowerCase())) {
    return formatPaymentMethodLabel(cleaned, null) || "Não informado"
  }

  const checkout = order?.checkout_fulfillment as any
  const checkoutMethod = String(checkout?.depositCheckout?.paymentMethod || checkout?.paymentMethod || "").trim()
  if (checkoutMethod && !UNDEFINED_PAYMENT_PLACEHOLDERS.includes(checkoutMethod.toLowerCase())) {
    return formatPaymentMethodLabel(checkoutMethod, null) || "Não informado"
  }

  return "Não informado"
}

/**
 * Compares two ISO timestamps or DB date strings for equivalence.
 * Returns true if both represent the same point in time, tolerating timezone offset
 * differences (+00:00 vs Z) and subsecond/microsecond precision truncation (up to 2000ms window).
 */
export function areTimestampsEquivalent(
  t1?: string | null,
  t2?: string | null,
): boolean {
  if (!t1 && !t2) return true;
  if (!t1 || !t2) return false;
  if (t1 === t2) return true;
  const timeA = new Date(t1).getTime();
  const timeB = new Date(t2).getTime();
  if (Number.isNaN(timeA) || Number.isNaN(timeB)) return false;
  return Math.abs(timeA - timeB) <= 2000;
}

