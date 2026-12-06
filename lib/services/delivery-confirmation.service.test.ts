import { describe, it, expect, vi, beforeEach } from "vitest"

vi.mock("@/lib/services/delivery-otp.service", () => ({
  doesOrderRequireDeliveryOtp: vi.fn(),
}))

vi.mock("@/lib/services/timeline.service", () => ({
  logAuditEvent: vi.fn().mockResolvedValue(undefined),
}))

vi.mock("@/lib/services/integrations/erp-sync", () => ({
  updateOrderStatusOnConnectedErps: vi.fn().mockResolvedValue(undefined),
}))

import { doesOrderRequireDeliveryOtp } from "@/lib/services/delivery-otp.service"
import {
  evaluateDeliveryConfirmationMode,
  recordBuyerDeliveryConfirmation,
  recordCounterpartyDeliveryConfirmation,
  autoConfirmExpiredPendingDeliveries,
  AUTO_CONFIRM_DELIVERY_HOURS,
} from "./delivery-confirmation.service"

function createMockAdmin(overrides?: {
  order?: Record<string, any> | null
  candidates?: any[]
  activeReturns?: any[]
}) {
  const updates: Array<{ table: string; payload: Record<string, any> }> = []

  const makeChain = (table: string, defaultData: any = null) => {
    const chain: any = {
      select: vi.fn().mockReturnThis(),
      update: vi.fn((payload: Record<string, any>) => {
        updates.push({ table, payload })
        return chain
      }),
      eq: vi.fn().mockReturnThis(),
      neq: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      is: vi.fn().mockReturnThis(),
      not: vi.fn().mockReturnThis(),
      lte: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: defaultData, error: null }),
      then: (resolve: any) => resolve({ data: defaultData, error: null }),
    }
    return chain
  }

  const from = vi.fn((table: string) => {
    if (table === "orders") {
      if (overrides?.candidates !== undefined) {
        return makeChain(table, overrides.candidates)
      }
      return makeChain(table, overrides?.order ?? null)
    }
    if (table === "return_requests") {
      return makeChain(table, overrides?.activeReturns ?? [])
    }
    if (table === "delivery_orders" || table === "deliveries") {
      return makeChain(table, [])
    }
    return makeChain(table, null)
  })

  return { from, updates }
}

describe("delivery-confirmation.service", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("evaluates store_internal without OTP and Dudit buyer as mutual mode", async () => {
    vi.mocked(doesOrderRequireDeliveryOtp).mockResolvedValue({
      requiresOtp: false,
      modality: "store_internal",
      reason: "Below threshold",
      eligibleAmount: 120,
      hasActiveDriver: true,
      driverType: "store_internal",
    })

    const admin = createMockAdmin({
      order: {
        id: "order-1",
        partner_id: "partner-1",
        buyer_id: "buyer-1",
        order_source: "marketplace",
        delivery_status: "sent",
        delivery_type: "delivery",
        buyer_confirmed_delivery_at: null,
        driver_confirmed_delivery_at: null,
      },
    })

    const evalRes = await evaluateDeliveryConfirmationMode("order-1", { adminClient: admin })
    expect(evalRes.mode).toBe("mutual")
    expect(evalRes.modality).toBe("store_internal")
    expect(evalRes.hasBuyerAccount).toBe(true)
  })

  it("evaluates carrier (SuperFrete) with Dudit buyer as mutual mode", async () => {
    vi.mocked(doesOrderRequireDeliveryOtp).mockResolvedValue({
      requiresOtp: false,
      modality: "carrier",
      reason: "Carrier",
      eligibleAmount: 200,
      hasActiveDriver: false,
    })

    const admin = createMockAdmin({
      order: {
        id: "order-sf",
        partner_id: "partner-1",
        buyer_id: "buyer-1",
        order_source: "marketplace",
        delivery_status: "sent",
        delivery_type: "delivery",
        buyer_confirmed_delivery_at: null,
        driver_confirmed_delivery_at: null,
      },
    })

    const evalRes = await evaluateDeliveryConfirmationMode("order-sf", { adminClient: admin })
    expect(evalRes.mode).toBe("mutual")
    expect(evalRes.modality).toBe("carrier")
  })

  it("keeps OTP orders in otp mode and rejects buyer self-confirmation", async () => {
    vi.mocked(doesOrderRequireDeliveryOtp).mockResolvedValue({
      requiresOtp: true,
      modality: "dudit_platform",
      reason: "Rede Dudit",
      eligibleAmount: 80,
      hasActiveDriver: true,
      driverType: "dudit_platform",
    })

    const admin = createMockAdmin({
      order: {
        id: "order-otp",
        partner_id: "partner-1",
        buyer_id: "buyer-1",
        order_source: "marketplace",
        delivery_status: "sent",
        buyer_confirmed_delivery_at: null,
        driver_confirmed_delivery_at: null,
      },
    })

    const res = await recordBuyerDeliveryConfirmation({
      orderId: "order-otp",
      buyerUserId: "buyer-1",
      hasProducts: true,
      hasServices: false,
      adminClient: admin,
    })

    expect(res.success).toBe(false)
    expect(res.error).toContain("código de confirmação")
  })

  it("awaits counterparty when buyer confirms first in mutual mode, then completes when counterparty confirms", async () => {
    vi.mocked(doesOrderRequireDeliveryOtp).mockResolvedValue({
      requiresOtp: false,
      modality: "store_internal",
      reason: "Below threshold",
      eligibleAmount: 90,
      hasActiveDriver: true,
      driverType: "store_internal",
    })

    // Step 1: Buyer confirms first
    const admin1 = createMockAdmin({
      order: {
        id: "order-2",
        partner_id: "partner-1",
        buyer_id: "buyer-1",
        order_source: "marketplace",
        delivery_status: "sent",
        buyer_confirmed_delivery_at: null,
        driver_confirmed_delivery_at: null,
      },
    })

    const buyerRes = await recordBuyerDeliveryConfirmation({
      orderId: "order-2",
      buyerUserId: "buyer-1",
      hasProducts: true,
      hasServices: false,
      adminClient: admin1,
    })
    expect(buyerRes.success).toBe(true)
    expect(buyerRes.status).toBe("awaiting_counterparty")
    expect(admin1.updates[0].payload.buyer_confirmed_delivery_at).toBeTruthy()
    expect(admin1.updates[0].payload.delivery_status).toBeUndefined()

    // Step 2: Store/driver confirms after buyer -> completes immediately as mutual
    const admin2 = createMockAdmin({
      order: {
        id: "order-2",
        partner_id: "partner-1",
        buyer_id: "buyer-1",
        order_source: "marketplace",
        delivery_status: "sent",
        buyer_confirmed_delivery_at: "2026-12-06T12:00:00.000Z",
        driver_confirmed_delivery_at: null,
      },
    })

    const driverRes = await recordCounterpartyDeliveryConfirmation({
      orderId: "order-2",
      partnerId: "partner-1",
      actorUserId: "staff-1",
      actorSource: "erp",
      adminClient: admin2,
    })
    expect(driverRes.success).toBe(true)
    expect(driverRes.status).toBe("delivered")
    expect(driverRes.source).toBe("mutual")
    expect(admin2.updates[0].payload.delivery_status).toBe("delivered")
    expect(admin2.updates[0].payload.delivery_confirmation_source).toBe("mutual")
  })

  it("awaits buyer with 48h autoConfirmAt when carrier/store confirms first, then completes when buyer confirms", async () => {
    vi.mocked(doesOrderRequireDeliveryOtp).mockResolvedValue({
      requiresOtp: false,
      modality: "carrier",
      reason: "Carrier",
      eligibleAmount: 150,
      hasActiveDriver: false,
    })

    const deliveredAt = "2026-12-06T10:00:00.000Z"
    const admin1 = createMockAdmin({
      order: {
        id: "order-3",
        partner_id: "partner-1",
        buyer_id: "buyer-1",
        order_source: "marketplace",
        delivery_status: "sent",
        buyer_confirmed_delivery_at: null,
        driver_confirmed_delivery_at: null,
      },
    })

    const carrierRes = await recordCounterpartyDeliveryConfirmation({
      orderId: "order-3",
      partnerId: "partner-1",
      actorSource: "carrier",
      deliveredAt,
      adminClient: admin1,
    })
    expect(carrierRes.success).toBe(true)
    expect(carrierRes.status).toBe("awaiting_buyer")
    expect(carrierRes.autoConfirmAt).toBe(
      new Date(Date.parse(deliveredAt) + AUTO_CONFIRM_DELIVERY_HOURS * 3600 * 1000).toISOString(),
    )
    expect(admin1.updates[0].payload.delivery_status).toBeUndefined()

    // Buyer confirms -> completes immediately as mutual
    const admin2 = createMockAdmin({
      order: {
        id: "order-3",
        partner_id: "partner-1",
        buyer_id: "buyer-1",
        order_source: "marketplace",
        delivery_status: "sent",
        buyer_confirmed_delivery_at: null,
        driver_confirmed_delivery_at: deliveredAt,
      },
    })

    const buyerRes = await recordBuyerDeliveryConfirmation({
      orderId: "order-3",
      buyerUserId: "buyer-1",
      orderData: { partner_id: "partner-1" },
      hasProducts: true,
      hasServices: false,
      adminClient: admin2,
    })
    expect(buyerRes.success).toBe(true)
    expect(buyerRes.status).toBe("delivered")
    expect(admin2.updates[0].payload.delivery_status).toBe("delivered")
    expect(admin2.updates[0].payload.delivery_confirmation_source).toBe("mutual")
  })

  it("allows owner/admin bypass and rejects non-admin bypass", async () => {
    vi.mocked(doesOrderRequireDeliveryOtp).mockResolvedValue({
      requiresOtp: false,
      modality: "store_internal",
      reason: "Below threshold",
      eligibleAmount: 100,
      hasActiveDriver: true,
      driverType: "store_internal",
    })

    const baseOrder = {
      id: "order-4",
      partner_id: "partner-1",
      buyer_id: "buyer-1",
      order_source: "marketplace",
      delivery_status: "sent",
      buyer_confirmed_delivery_at: null,
      driver_confirmed_delivery_at: null,
    }

    const adminNonOwner = createMockAdmin({ order: baseOrder })
    const denied = await recordCounterpartyDeliveryConfirmation({
      orderId: "order-4",
      partnerId: "partner-1",
      actorUserId: "staff-1",
      actorSource: "erp",
      bypassMutual: true,
      isOwnerOrAdmin: false,
      adminClient: adminNonOwner,
    })
    expect(denied.success).toBe(false)

    const adminOwner = createMockAdmin({ order: baseOrder })
    const allowed = await recordCounterpartyDeliveryConfirmation({
      orderId: "order-4",
      partnerId: "partner-1",
      actorUserId: "owner-1",
      actorSource: "erp",
      bypassMutual: true,
      bypassReason: "Cliente confirmou por WhatsApp",
      isOwnerOrAdmin: true,
      adminClient: adminOwner,
    })
    expect(allowed.success).toBe(true)
    expect(allowed.status).toBe("delivered")
    expect(allowed.source).toBe("admin_bypass")
    expect(adminOwner.updates[0].payload.delivery_confirmation_bypass_reason).toBe(
      "Cliente confirmou por WhatsApp",
    )
  })

  it("auto-confirms expired pending deliveries after 48h and skips orders with active returns", async () => {
    const admin = createMockAdmin({
      candidates: [
        {
          id: "order-expired-ok",
          partner_id: "partner-1",
          delivery_status: "sent",
          driver_confirmed_delivery_at: "2026-12-01T10:00:00.000Z",
        },
        {
          id: "order-expired-return",
          partner_id: "partner-1",
          delivery_status: "sent",
          driver_confirmed_delivery_at: "2026-12-01T10:00:00.000Z",
        },
      ],
      activeReturns: [{ order_id: "order-expired-return", status: "PENDING" }],
    })

    const sweep = await autoConfirmExpiredPendingDeliveries({ adminClient: admin })
    expect(sweep.checked).toBe(2)
    expect(sweep.confirmed).toBe(1)
    expect(sweep.skippedActiveReturn).toBe(1)
    expect(sweep.failed).toBe(0)
    expect(admin.updates.some((u) => u.table === "orders" && u.payload.delivery_confirmation_source === "auto_48h")).toBe(true)
  })
})
