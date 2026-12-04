import { NextRequest, NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth/server-user"
import { auditLog } from "@/lib/security/audit-logger"
import { isAllowedServerActionOrigin } from "@/lib/security/origin-validation"

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin")
  const allowedOrigin = isAllowedServerActionOrigin(
    origin || "",
    process.env.NEXT_PUBLIC_APP_URL || "https://dudit.com.br",
    process.env.NODE_ENV === "development",
  )
  if (!allowedOrigin) {
    return new NextResponse(null, { status: 403, headers: { "Cache-Control": "no-store" } })
  }

  const user = await getCurrentUser()
  if (user) {
    try {
      await auditLog({
        action: "auth.logout",
        actorUserId: user.id,
        metadata: { method: "password" },
      })
    } catch (error) {
      console.error("[AUTH_AUDIT] Failed to log logout:", error)
    }
  }

  return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } })
}
