import { getAdminClient } from "@/lib/supabase/admin"
import { doesOrderRequireDeliveryOtp, type DeliveryModality } from "@/lib/services/delivery-otp.service"
import { isOnlineMarketplaceOrder } from "@/lib/orders/order-utils"
import { logAuditEvent } from "@/lib/services/timeline.service"

export const AUTO_CONFIRM_DELIVERY_HOURS = 48
export const AUTO_CONFIRM_DELIVERY_MS = AUTO_CONFIRM_DELIVERY_HOURS * 60 * 60 * 1000

export type DeliveryConfirmationMode = "otp" | "mutual" | "single_party"
export type DeliveryConfirmationSource =
  | "mutual"
  | "otp"
  | "auto_48h"
  | "admin_bypass"
  | "single_party"

export interface DeliveryConfirmationEvaluation {
  mode: DeliveryConfirmationMode
  modality: DeliveryModality
  requiresOtp: boolean
  hasBuyerAccount: boolean
  buyerConfirmedAt: string | null
  driverConfirmedAt: string | null
  deliveryStatus: string | null
  autoConfirmAt: string | null
}

/**
 * Checks whether the order has a linked Dudit user account capable of viewing
 * "Meus Pedidos" and clicking "Confirmar Recebimento".
 * Marketplace orders always have a buyer account; ERP/manual orders only do
 * when linked to a customer with user_id/marketplace_user_id or a user_profile.
 */
export async function orderHasBuyerDuditAccount(
  order: {
    order_source?: string | null
    buyer_id?: string | null
    customer_id?: string | null
  },
  adminClient?: any,
): Promise<boolean> {
  if (!order) return false
  if (!order.order_source || isOnlineMarketplaceOrder(order.order_source)) {
    return Boolean(order.buyer_id)
  }

  const admin = adminClient || getAdminClient()
  const candidateIds = Array.from(
    new Set([order.customer_id, order.buyer_id].filter(Boolean).map(String)),
  )
  if (candidateIds.length === 0) return false

  const [customerResults, profileRes] = await Promise.all([
    Promise.all(
      candidateIds.map((cid) =>
        admin
          .from("customers")
          .select("id, user_id, marketplace_user_id")
          .eq("id", cid)
          .maybeSingle(),
      ),
    ),
    order.buyer_id
      ? admin
          .from("user_profiles")
          .select("user_id")
          .eq("user_id", order.buyer_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ])

  let matchedCustomerRow = false
  for (const res of customerResults) {
    const cust = res?.data
    if (cust) {
      matchedCustomerRow = true
      if (cust.user_id || cust.marketplace_user_id) {
        return true
      }
    }
  }

  if (!matchedCustomerRow && profileRes?.data?.user_id) {
    return true
  }

  return false
}

export function computeAutoConfirmAt(driverConfirmedAt?: string | null): string | null {
  if (!driverConfirmedAt) return null
  const ts = Date.parse(driverConfirmedAt)
  if (Number.isNaN(ts)) return null
  return new Date(ts + AUTO_CONFIRM_DELIVERY_MS).toISOString()
}

/**
 * Evaluates which delivery confirmation workflow applies to an order:
 * - "otp": Rede Dudit or store internal above OTP threshold (existing 6-digit code flow)
 * - "single_party": Pickup OR ERP/manual orders whose customer has no Dudit account
 * - "mutual": Store internal without OTP, carrier (SuperFrete), or other delivery with Dudit buyer
 */
export async function evaluateDeliveryConfirmationMode(
  orderId: string,
  options?: {
    adminClient?: any
    orderData?: any
    deliveryId?: string | null
    deliveryData?: { id?: string; delivery_person_id?: string | null; partner_id?: string | null } | null
    hasDeliveryGroupAssignment?: boolean
    deliveryGroupAssignmentDriverId?: string | null
    deliverySettingsThreshold?: number | null
  },
): Promise<DeliveryConfirmationEvaluation> {
  const admin = options?.adminClient || getAdminClient()

  let order = options?.orderData
  if (
    !order ||
    order.buyer_confirmed_delivery_at === undefined ||
    order.driver_confirmed_delivery_at === undefined
  ) {
    const { data: fetchedOrder } = await admin
      .from("orders")
      .select(
        "id, total_amount, situation, delivery_status, delivery_type, delivery_breakdown, partner_id, buyer_id, customer_id, order_source, buyer_confirmed_delivery_at, driver_confirmed_delivery_at",
      )
      .eq("id", orderId)
      .maybeSingle()

    if (fetchedOrder) {
      order = { ...(order || {}), ...fetchedOrder }
    }
  }

  if (!order) {
    return {
      mode: "single_party",
      modality: "other",
      requiresOtp: false,
      hasBuyerAccount: false,
      buyerConfirmedAt: null,
      driverConfirmedAt: null,
      deliveryStatus: null,
      autoConfirmAt: null,
    }
  }

  const [otpRequirement, hasBuyerAccount] = await Promise.all([
    doesOrderRequireDeliveryOtp(orderId, {
      ...options,
      adminClient: admin,
      orderData: order,
    }),
    orderHasBuyerDuditAccount(order, admin),
  ])

  const buyerConfirmedAt = order.buyer_confirmed_delivery_at ?? null
  const driverConfirmedAt = order.driver_confirmed_delivery_at ?? null
  const autoConfirmAt = computeAutoConfirmAt(driverConfirmedAt)

  if (otpRequirement.requiresOtp) {
    return {
      mode: "otp",
      modality: otpRequirement.modality,
      requiresOtp: true,
      hasBuyerAccount,
      buyerConfirmedAt,
      driverConfirmedAt,
      deliveryStatus: order.delivery_status ?? null,
      autoConfirmAt,
    }
  }

  if (otpRequirement.modality === "pickup" || !hasBuyerAccount) {
    return {
      mode: "single_party",
      modality: otpRequirement.modality,
      requiresOtp: false,
      hasBuyerAccount,
      buyerConfirmedAt,
      driverConfirmedAt,
      deliveryStatus: order.delivery_status ?? null,
      autoConfirmAt,
    }
  }

  return {
    mode: "mutual",
    modality: otpRequirement.modality,
    requiresOtp: false,
    hasBuyerAccount: true,
    buyerConfirmedAt,
    driverConfirmedAt,
    deliveryStatus: order.delivery_status ?? null,
    autoConfirmAt,
  }
}

/**
 * Syncs linked delivery_orders and deliveries rows when an order reaches final "delivered" status.
 */
export async function syncLinkedDeliveriesOnOrderDelivered(params: {
  orderId: string
  partnerId: string
  deliveredAt: string
  adminClient?: any
}) {
  const admin = params.adminClient || getAdminClient()

  const { data: deliveryLinks } = await admin
    .from("delivery_orders")
    .select("delivery_id")
    .eq("order_id", params.orderId)

  if (!deliveryLinks || deliveryLinks.length === 0) return

  const deliveryIds = Array.from(
    new Set(deliveryLinks.map((row: any) => row.delivery_id).filter(Boolean)),
  ) as string[]

  await admin
    .from("delivery_orders")
    .update({ status: "delivered", delivered_at: params.deliveredAt })
    .eq("order_id", params.orderId)

  for (const deliveryId of deliveryIds) {
    const { data: pendingOrders } = await admin
      .from("delivery_orders")
      .select("order_id")
      .eq("delivery_id", deliveryId)
      .neq("status", "delivered")
      .limit(1)

    if (!pendingOrders || pendingOrders.length === 0) {
      await admin
        .from("deliveries")
        .update({
          status: "delivered",
          delivered_at: params.deliveredAt,
          completed_at: params.deliveredAt,
        })
        .eq("id", deliveryId)
        .eq("partner_id", params.partnerId)
    }
  }
}

export interface BuyerConfirmationResult {
  success: boolean
  status?: "delivered" | "awaiting_counterparty"
  alreadyConfirmed?: boolean
  modality?: DeliveryModality
  error?: string
}

/**
 * Records the buyer's confirmation of receipt.
 * - For "mutual" mode: if counterparty (driver/store/carrier) already confirmed,
 *   marks order as delivered immediately; otherwise records buyer_confirmed_delivery_at
 *   and waits for counterparty confirmation.
 * - For "single_party" mode: marks order as delivered immediately.
 * - For "otp" mode: rejects (buyer must share 6-digit OTP with driver).
 */
export async function recordBuyerDeliveryConfirmation(params: {
  orderId: string
  buyerUserId: string
  orderData?: any
  hasProducts: boolean
  hasServices: boolean
  adminClient?: any
}): Promise<BuyerConfirmationResult> {
  const admin = params.adminClient || getAdminClient()
  const nowIso = new Date().toISOString()

  // Services-only orders don't have physical delivery mutual confirmation
  if (!params.hasProducts) {
    const { error } = await admin
      .from("orders")
      .update({
        delivery_status: "delivered",
        buyer_confirmed_delivery_at: nowIso,
        delivery_completed_at: nowIso,
        delivery_confirmation_source: "single_party",
        updated_at: nowIso,
      })
      .eq("id", params.orderId)

    if (error) return { success: false, error: error.message }
    return { success: true, status: "delivered", modality: "other" }
  }

  const evaluation = await evaluateDeliveryConfirmationMode(params.orderId, {
    adminClient: admin,
    orderData: params.orderData,
  })

  if (evaluation.mode === "otp" && evaluation.deliveryStatus !== "delivered") {
    return {
      success: false,
      error:
        "Este pedido exige validação pelo entregador através do código de confirmação de entrega. Forneça o código de 6 dígitos diretamente ao entregador.",
    }
  }

  if (evaluation.deliveryStatus === "delivered") {
    if (!evaluation.buyerConfirmedAt) {
      await admin
        .from("orders")
        .update({ buyer_confirmed_delivery_at: nowIso, updated_at: nowIso })
        .eq("id", params.orderId)
    }
    return {
      success: true,
      status: "delivered",
      alreadyConfirmed: true,
      modality: evaluation.modality,
    }
  }

  if (evaluation.mode === "single_party") {
    const { error } = await admin
      .from("orders")
      .update({
        delivery_status: "delivered",
        buyer_confirmed_delivery_at: nowIso,
        delivery_arrived_at: nowIso,
        delivery_completed_at: nowIso,
        delivery_confirmation_source: "single_party",
        updated_at: nowIso,
      })
      .eq("id", params.orderId)

    if (error) return { success: false, error: error.message }

    if (params.orderData?.partner_id) {
      await syncLinkedDeliveriesOnOrderDelivered({
        orderId: params.orderId,
        partnerId: params.orderData.partner_id,
        deliveredAt: nowIso,
        adminClient: admin,
      })
    }

    return { success: true, status: "delivered", modality: evaluation.modality }
  }

  // Mutual mode
  const counterpartyAlreadyConfirmed = Boolean(evaluation.driverConfirmedAt)

  if (evaluation.buyerConfirmedAt && !counterpartyAlreadyConfirmed) {
    return {
      success: true,
      status: "awaiting_counterparty",
      alreadyConfirmed: true,
      modality: evaluation.modality,
    }
  }

  if (counterpartyAlreadyConfirmed) {
    const { error } = await admin
      .from("orders")
      .update({
        buyer_confirmed_delivery_at: evaluation.buyerConfirmedAt || nowIso,
        delivery_status: "delivered",
        delivery_arrived_at: evaluation.driverConfirmedAt || nowIso,
        delivery_completed_at: nowIso,
        delivery_confirmation_source: "mutual",
        updated_at: nowIso,
      })
      .eq("id", params.orderId)

    if (error) return { success: false, error: error.message }

    if (params.orderData?.partner_id) {
      await syncLinkedDeliveriesOnOrderDelivered({
        orderId: params.orderId,
        partnerId: params.orderData.partner_id,
        deliveredAt: nowIso,
        adminClient: admin,
      })

      import("@/lib/services/integrations/erp-sync")
        .then(({ updateOrderStatusOnConnectedErps }) =>
          updateOrderStatusOnConnectedErps({
            orderId: params.orderId,
            situacao: "entregue",
          }),
        )
        .catch(() => {})
    }

    return { success: true, status: "delivered", modality: evaluation.modality }
  }

  // Only buyer confirmed so far — await counterparty (driver/store/carrier)
  const { error } = await admin
    .from("orders")
    .update({
      buyer_confirmed_delivery_at: nowIso,
      updated_at: nowIso,
    })
    .eq("id", params.orderId)

  if (error) return { success: false, error: error.message }

  return {
    success: true,
    status: "awaiting_counterparty",
    modality: evaluation.modality,
  }
}

export interface CounterpartyConfirmationResult {
  success: boolean
  status?: "delivered" | "awaiting_buyer"
  source?: DeliveryConfirmationSource
  autoConfirmAt?: string | null
  error?: string
}

/**
 * Records confirmation from the store, internal driver, or carrier (SuperFrete).
 * - If mode is "single_party" or "otp" (caller already validated OTP): completes immediately.
 * - If mode is "mutual":
 *   - If bypassMutual && isOwnerOrAdmin: force-completes immediately with audit trail.
 *   - If buyer already confirmed: completes immediately ("mutual").
 *   - Otherwise: sets driver_confirmed_delivery_at, ensures delivery_status is at least "sent",
 *     and waits for buyer confirmation (or 48h auto-confirm cron).
 */
export async function recordCounterpartyDeliveryConfirmation(params: {
  orderId: string
  partnerId: string
  actorUserId?: string | null
  actorSource: "erp" | "driver" | "carrier"
  bypassMutual?: boolean
  bypassReason?: string | null
  isOwnerOrAdmin?: boolean
  deliveredAt?: string | null
  orderData?: any
  deliveryId?: string | null
  deliveryData?: { id?: string; delivery_person_id?: string | null; partner_id?: string | null } | null
  hasDeliveryGroupAssignment?: boolean
  deliveryGroupAssignmentDriverId?: string | null
  deliverySettingsThreshold?: number | null
  adminClient?: any
}): Promise<CounterpartyConfirmationResult> {
  const admin = params.adminClient || getAdminClient()
  const nowIso = new Date().toISOString()
  const confirmedAt = params.deliveredAt || nowIso

  const evaluation = await evaluateDeliveryConfirmationMode(params.orderId, {
    adminClient: admin,
    orderData: params.orderData,
    deliveryId: params.deliveryId,
    deliveryData: params.deliveryData,
    hasDeliveryGroupAssignment: params.hasDeliveryGroupAssignment,
    deliveryGroupAssignmentDriverId: params.deliveryGroupAssignmentDriverId,
    deliverySettingsThreshold: params.deliverySettingsThreshold,
  })

  if (evaluation.mode !== "mutual") {
    const confirmationSource: DeliveryConfirmationSource =
      evaluation.mode === "otp" ? "otp" : "single_party"

    const { error } = await admin
      .from("orders")
      .update({
        delivery_status: "delivered",
        driver_confirmed_delivery_at: evaluation.driverConfirmedAt || confirmedAt,
        driver_confirmed_delivery_by: params.actorUserId ?? null,
        delivery_arrived_at: confirmedAt,
        delivery_completed_at: confirmedAt,
        delivery_confirmation_source: confirmationSource,
        updated_at: nowIso,
      })
      .eq("id", params.orderId)
      .eq("partner_id", params.partnerId)

    if (error) return { success: false, error: error.message }
    return { success: true, status: "delivered", source: confirmationSource }
  }

  // Mutual mode: check admin/owner force-complete bypass
  if (params.bypassMutual) {
    if (!params.isOwnerOrAdmin) {
      return {
        success: false,
        error: "Apenas administradores e proprietários podem forçar a conclusão da entrega sem a confirmação do cliente.",
      }
    }

    const reason = (params.bypassReason || "").trim() || "Conclusão forçada por administrador no ERP"

    const { error } = await admin
      .from("orders")
      .update({
        delivery_status: "delivered",
        driver_confirmed_delivery_at: evaluation.driverConfirmedAt || confirmedAt,
        driver_confirmed_delivery_by: params.actorUserId ?? null,
        delivery_arrived_at: evaluation.driverConfirmedAt || confirmedAt,
        delivery_completed_at: nowIso,
        delivery_confirmation_source: "admin_bypass",
        delivery_confirmation_bypass_reason: reason,
        delivery_confirmation_bypassed_by: params.actorUserId ?? null,
        updated_at: nowIso,
      })
      .eq("id", params.orderId)
      .eq("partner_id", params.partnerId)

    if (error) return { success: false, error: error.message }

    await logAuditEvent({
      partnerId: params.partnerId,
      actorUserId: params.actorUserId ?? null,
      entityType: "order",
      entityId: params.orderId,
      actionType: "delivery_status_changed",
      changeLines: [
        `Entrega concluída com bypass administrativo (sem confirmação do cliente). Motivo: ${reason}`,
      ],
      source: "erp",
    }).catch(() => {})

    return { success: true, status: "delivered", source: "admin_bypass" }
  }

  // Mutual mode: buyer already confirmed -> complete immediately!
  if (evaluation.buyerConfirmedAt) {
    const { error } = await admin
      .from("orders")
      .update({
        delivery_status: "delivered",
        driver_confirmed_delivery_at: evaluation.driverConfirmedAt || confirmedAt,
        driver_confirmed_delivery_by: params.actorUserId ?? null,
        delivery_arrived_at: confirmedAt,
        delivery_completed_at: nowIso,
        delivery_confirmation_source: "mutual",
        updated_at: nowIso,
      })
      .eq("id", params.orderId)
      .eq("partner_id", params.partnerId)

    if (error) return { success: false, error: error.message }

    await logAuditEvent({
      partnerId: params.partnerId,
      actorUserId: params.actorUserId ?? null,
      entityType: "order",
      entityId: params.orderId,
      actionType: "delivery_status_changed",
      changeLines: [
        params.actorSource === "carrier"
          ? "Transportadora confirmou a entrega. Como o cliente já havia confirmado o recebimento, o pedido foi concluído como Entregue."
          : "Entrega confirmada pela loja/entregador. Como o cliente já havia confirmado o recebimento, o pedido foi concluído como Entregue.",
      ],
      source: params.actorSource === "carrier" ? "webhook" : "erp",
    }).catch(() => {})

    return { success: true, status: "delivered", source: "mutual" }
  }

  // Mutual mode: buyer has NOT confirmed yet -> record counterparty confirmation and await buyer (48h auto-confirm)
  const effectiveConfirmedAt = evaluation.driverConfirmedAt || confirmedAt
  const autoConfirmAt = computeAutoConfirmAt(effectiveConfirmedAt)

  const orderPatch: Record<string, unknown> = {
    driver_confirmed_delivery_at: effectiveConfirmedAt,
    driver_confirmed_delivery_by: params.actorUserId ?? null,
    delivery_arrived_at: effectiveConfirmedAt,
    updated_at: nowIso,
  }

  // Ensure delivery_status is in a sent/shipped state so the buyer sees the "Confirmar Recebimento" button
  if (
    !evaluation.deliveryStatus ||
    ["not_sent", "preparing", "pending", "pickup_available"].includes(evaluation.deliveryStatus)
  ) {
    orderPatch.delivery_status = "sent"
  }

  const { error } = await admin
    .from("orders")
    .update(orderPatch)
    .eq("id", params.orderId)
    .eq("partner_id", params.partnerId)

  if (error) return { success: false, error: error.message }

  // Log only on first counterparty confirmation to avoid duplicate webhook logs
  if (!evaluation.driverConfirmedAt) {
    await logAuditEvent({
      partnerId: params.partnerId,
      actorUserId: params.actorUserId ?? null,
      entityType: "order",
      entityId: params.orderId,
      actionType: "delivery_status_changed",
      changeLines: [
        params.actorSource === "carrier"
          ? "Transportadora registrou a entrega. Aguardando confirmação de recebimento pelo cliente (auto-confirmação em 48h)."
          : "Entrega sinalizada pelo entregador/loja. Aguardando confirmação de recebimento pelo cliente (auto-confirmação em 48h).",
      ],
      source: params.actorSource === "carrier" ? "webhook" : "erp",
    }).catch(() => {})
  }

  return {
    success: true,
    status: "awaiting_buyer",
    autoConfirmAt,
  }
}

export interface AutoConfirmSweepResult {
  checked: number
  confirmed: number
  skippedActiveReturn: number
  failed: number
  confirmedPartnerIds: string[]
}

/**
 * Auto-confirms orders where the driver/store/carrier confirmed delivery >= 48h ago,
 * the buyer has not confirmed yet, and there is no active return/dispute request.
 */
export async function autoConfirmExpiredPendingDeliveries(options?: {
  adminClient?: any
  limit?: number
}): Promise<AutoConfirmSweepResult> {
  const admin = options?.adminClient || getAdminClient()
  const limit = options?.limit ?? 100
  const cutoffIso = new Date(Date.now() - AUTO_CONFIRM_DELIVERY_MS).toISOString()
  const nowIso = new Date().toISOString()

  const { data: candidates, error } = await admin
    .from("orders")
    .select("id, partner_id, delivery_status, driver_confirmed_delivery_at")
    .not("driver_confirmed_delivery_at", "is", null)
    .is("buyer_confirmed_delivery_at", null)
    .lte("driver_confirmed_delivery_at", cutoffIso)
    .in("delivery_status", ["sent", "shipped", "out_for_delivery"])
    .neq("situation", "cancelled")
    .order("driver_confirmed_delivery_at", { ascending: true })
    .limit(limit)

  if (error) {
    throw new Error(`Failed to fetch orders awaiting delivery confirmation: ${error.message}`)
  }

  const rows = candidates || []
  if (rows.length === 0) {
    return { checked: 0, confirmed: 0, skippedActiveReturn: 0, failed: 0, confirmedPartnerIds: [] }
  }

  const orderIds = rows.map((r: any) => r.id)
  const { data: activeReturns } = await admin
    .from("return_requests")
    .select("order_id, status")
    .in("order_id", orderIds)
    .is("deleted_at", null)
    .not("status", "in", '("CANCELLED","REJECTED","COMPLETED")')

  const ordersWithActiveReturn = new Set(
    (activeReturns || []).map((r: any) => String(r.order_id)),
  )

  let confirmed = 0
  let skippedActiveReturn = 0
  let failed = 0
  const confirmedPartnerIdSet = new Set<string>()

  for (const row of rows) {
    if (ordersWithActiveReturn.has(String(row.id))) {
      skippedActiveReturn += 1
      continue
    }

    try {
      const { error: updateError } = await admin
        .from("orders")
        .update({
          delivery_status: "delivered",
          delivery_completed_at: nowIso,
          delivery_confirmation_source: "auto_48h",
          updated_at: nowIso,
        })
        .eq("id", row.id)
        .eq("partner_id", row.partner_id)
        .is("buyer_confirmed_delivery_at", null)
        .in("delivery_status", ["sent", "shipped", "out_for_delivery"])

      if (updateError) {
        failed += 1
        continue
      }

      await syncLinkedDeliveriesOnOrderDelivered({
        orderId: row.id,
        partnerId: row.partner_id,
        deliveredAt: nowIso,
        adminClient: admin,
      })

      await logAuditEvent({
        partnerId: row.partner_id,
        actorUserId: null,
        entityType: "order",
        entityId: row.id,
        actionType: "delivery_status_changed",
        changeLines: [
          `Entrega confirmada automaticamente após ${AUTO_CONFIRM_DELIVERY_HOURS}h da confirmação do entregador/transportadora sem manifestação do cliente.`,
        ],
        source: "system",
      }).catch(() => {})

      import("@/lib/services/integrations/erp-sync")
        .then(({ updateOrderStatusOnConnectedErps }) =>
          updateOrderStatusOnConnectedErps({
            orderId: row.id,
            situacao: "entregue",
          }),
        )
        .catch(() => {})

      confirmed += 1
      if (row.partner_id) confirmedPartnerIdSet.add(String(row.partner_id))
    } catch {
      failed += 1
    }
  }

  return {
    checked: rows.length,
    confirmed,
    skippedActiveReturn,
    failed,
    confirmedPartnerIds: Array.from(confirmedPartnerIdSet),
  }
}
