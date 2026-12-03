import { NextResponse, type NextRequest } from "next/server"
import { middleware as supabaseMiddleware } from "@/lib/supabase/middleware"

/** Request proxy for security checks and session handling. */
export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname
  const rawRef = request.nextUrl.searchParams.get("ref")
  const validRef = rawRef && /^[A-Za-z0-9_-]{4,24}$/.test(rawRef.trim()) ? rawRef.trim().toUpperCase() : null

  const attachRefCookie = (res: NextResponse) => {
    if (validRef) {
      res.cookies.set("dudit_ref", validRef, {
        path: "/",
        maxAge: 60 * 60 * 24 * 30, // 30 dias
        sameSite: "lax",
        httpOnly: false,
      })
    }
    return res
  }

  const isStaticLegalOrHelpPage =
    path.startsWith("/institucional/") ||
    path.startsWith("/ajuda/") ||
    path === "/blog" ||
    path.startsWith("/blog/")

  if (isStaticLegalOrHelpPage) {
    return attachRefCookie(NextResponse.next())
  }

  const response = await supabaseMiddleware(request)
  return attachRefCookie(response)
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|monitoring|~offline|manifest\\.webmanifest|sitemap\\.xml|robots\\.txt|llms\\.txt|llms-full\\.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|woff|woff2|wasm)$).*)",
  ],
}
