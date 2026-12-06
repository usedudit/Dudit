import { NextResponse } from "next/server"
import { isValidBearerToken } from "@/lib/security/timing-safe"
import { captureError } from "@/lib/monitoring/sentry"
import { autoConfirmExpiredPendingDeliveries } from "@/lib/services/delivery-confirmation.service"
import { revalidateOrders } from "@/lib/utils/revalidation"

export async function GET(req: Request) {
  try {
    const authHeader = req.headers.get("Authorization")
    const secret = process.env.CRON_SECRET
    if (!isValidBearerToken(authHeader, secret)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const result = await autoConfirmExpiredPendingDeliveries({ limit: 100 })

    if (result.confirmedPartnerIds.length > 0) {
      try {
        for (const partnerId of result.confirmedPartnerIds) {
          revalidateOrders(partnerId)
        }
      } catch {
        // Ignore revalidation errors in cron context
      }
    }

    return NextResponse.json({
      success: true,
      ...result,
    })
  } catch (err: any) {
    captureError(err, {
      module: "delivery",
      action: "cron_auto_confirm_deliveries",
    })
    console.error("[Cron Auto-Confirm Deliveries] Error:", err)
    return NextResponse.json(
      { error: err?.message || "Internal server error" },
      { status: 500 },
    )
  }
}
