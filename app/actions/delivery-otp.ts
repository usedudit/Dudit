"use server"

import { requireUser } from "@/lib/auth/authorization"
import { requireRateLimit } from "@/lib/security/require-rate-limit"
import { RateLimitCategory } from "@/lib/rate-limiter"
import {
  getCustomerDeliveryOtp,
  getOrderDeliveryOtpStatus,
  type DeliveryOtpResult,
} from "@/lib/services/delivery-otp.service"
import { evaluateDeliveryConfirmationMode } from "@/lib/services/delivery-confirmation.service"
import { getAdminClient } from "@/lib/supabase/admin"

/**
 * Returns the active OTP delivery confirmation code for the authenticated customer/buyer.
 * Strictly verifies ownership; never returns code to couriers or unauthorized users.
 */
export async function getCustomerOrderDeliveryOtpAction(params: {
  orderId: string
}): Promise<{ success: boolean; data?: DeliveryOtpResult; error?: string }> {
  try {
    const user = await requireUser()
    await requireRateLimit(RateLimitCategory.DELIVERY_OTP_REQUEST)

    const result = await getCustomerDeliveryOtp({
      orderId: params.orderId,
      userId: user.id,
    })

    return result
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Não foi possível carregar o código de entrega.",
    }
  }
}

/**
 * Safe status check for couriers and ERP to determine if a delivery code is required for an order.
 * Never returns the plain text or encrypted code.
 */
export async function checkOrderDeliveryOtpRequirementAction(params: {
  orderId: string
}): Promise<{
  success: boolean
  requiresOtp: boolean
  isConfirmed: boolean
  confirmedAt?: string | null
  isLocked?: boolean
  requiresMutualConfirmation?: boolean
  buyerConfirmedAt?: string | null
  driverConfirmedAt?: string | null
  autoConfirmAt?: string | null
  error?: string
}> {
  try {
    const [status, mutualEval] = await Promise.all([
      getOrderDeliveryOtpStatus(params.orderId),
      evaluateDeliveryConfirmationMode(params.orderId),
    ])
    return {
      success: true,
      requiresOtp: status.requiresOtp,
      isConfirmed: status.isConfirmed,
      confirmedAt: status.confirmedAt,
      isLocked: status.isLocked,
      requiresMutualConfirmation: mutualEval.mode === "mutual" && !mutualEval.buyerConfirmedAt && mutualEval.deliveryStatus !== "delivered",
      buyerConfirmedAt: mutualEval.buyerConfirmedAt,
      driverConfirmedAt: mutualEval.driverConfirmedAt,
      autoConfirmAt: mutualEval.autoConfirmAt,
    }
  } catch (err: any) {
    return {
      success: false,
      requiresOtp: false,
      isConfirmed: false,
      error: err?.message || "Erro ao consultar regras de entrega.",
    }
  }
}

/**
 * Checks whether any order linked to a delivery requires an unconfirmed OTP code.
 */
export async function checkDeliveryOtpRequirementAction(params: {
  deliveryId: string
}): Promise<{
  success: boolean
  requiresOtp: boolean
  otpOrderCount: number
  requiresMutualConfirmation?: boolean
  mutualOrderCount?: number
  orderNumber?: string | null
  customerName?: string | null
  error?: string
}> {
  try {
    await requireUser()
    const admin = getAdminClient()
    const [linksRes, deliveryRes, groupAssignmentRes] = await Promise.all([
      admin
        .from("delivery_orders")
        .select("order_id, orders(id, order_number, customer_name, total_amount, situation, delivery_status, delivery_type, delivery_breakdown, partner_id, buyer_id, customer_id, order_source, buyer_confirmed_delivery_at, driver_confirmed_delivery_at)")
        .eq("delivery_id", params.deliveryId),
      admin
        .from("deliveries")
        .select("id, delivery_person_id, partner_id")
        .eq("id", params.deliveryId)
        .maybeSingle(),
      admin
        .from("delivery_assignments")
        .select("id, status, driver_id")
        .eq("delivery_id", params.deliveryId)
        .neq("status", "cancelled")
        .order("created_at", { ascending: false })
        .limit(1),
    ])

    const links = linksRes.data
    if (linksRes.error || !links || links.length === 0) {
      return { success: true, requiresOtp: false, otpOrderCount: 0 }
    }

    const deliveryData = deliveryRes.data || null
    const groupAssignment = groupAssignmentRes.data?.[0] || null
    const partnerId = deliveryData?.partner_id || (Array.isArray((links[0] as any)?.orders) ? (links[0] as any).orders[0]?.partner_id : (links[0] as any)?.orders?.partner_id) || null
    const settingsRes = partnerId
      ? await admin
          .from("delivery_settings")
          .select("otp_min_order_amount")
          .eq("partner_id", partnerId)
          .maybeSingle()
      : { data: null }
    const threshold = settingsRes.data?.otp_min_order_amount != null ? Number(settingsRes.data.otp_min_order_amount) : null

    const checks = await Promise.all(
      links.map(async (link: any) => {
        const orderId = String(link?.order_id || "")
        if (!orderId) return null
        const order = Array.isArray(link.orders) ? link.orders[0] : link.orders
        const [status, mutualEval] = await Promise.all([
          getOrderDeliveryOtpStatus(orderId, {
            adminClient: admin,
            orderData: order || undefined,
            deliveryId: params.deliveryId,
            deliveryData,
            hasDeliveryGroupAssignment: Boolean(groupAssignment),
            deliveryGroupAssignmentDriverId: groupAssignment?.driver_id ?? null,
            deliverySettingsThreshold: threshold,
          }),
          evaluateDeliveryConfirmationMode(orderId, {
            adminClient: admin,
            orderData: order || undefined,
            deliveryId: params.deliveryId,
            deliveryData,
            hasDeliveryGroupAssignment: Boolean(groupAssignment),
            deliveryGroupAssignmentDriverId: groupAssignment?.driver_id ?? null,
            deliverySettingsThreshold: threshold,
          }),
        ])
        return {
          orderId,
          orderNumber: order?.order_number || null,
          customerName: order?.customer_name || null,
          pendingOtp: Boolean(status.requiresOtp && !status.isConfirmed),
          pendingMutual: Boolean(
            mutualEval.mode === "mutual" &&
            !mutualEval.buyerConfirmedAt &&
            mutualEval.deliveryStatus !== "delivered"
          ),
        }
      }),
    )

    const validChecks = checks.filter(Boolean) as Array<{
      orderId: string
      orderNumber: string | null
      customerName: string | null
      pendingOtp: boolean
      pendingMutual: boolean
    }>
    const pendingOtpOrders = validChecks.filter((c) => c.pendingOtp)
    const pendingMutualOrders = validChecks.filter((c) => c.pendingMutual)

    return {
      success: true,
      requiresOtp: pendingOtpOrders.length > 0,
      otpOrderCount: pendingOtpOrders.length,
      requiresMutualConfirmation: pendingMutualOrders.length > 0,
      mutualOrderCount: pendingMutualOrders.length,
      orderNumber: pendingOtpOrders[0]?.orderNumber || pendingMutualOrders[0]?.orderNumber || null,
      customerName: pendingOtpOrders[0]?.customerName || pendingMutualOrders[0]?.customerName || null,
    }
  } catch (err: any) {
    return {
      success: false,
      requiresOtp: false,
      otpOrderCount: 0,
      error: err?.message || "Erro ao consultar regras de entrega.",
    }
  }
}
