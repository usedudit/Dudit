import "server-only"
import { cache } from "react"
import { getSupabaseServerClient } from "@/lib/supabase/request-client"
import type { JwtPayload, User } from "@supabase/supabase-js"
import { cookies, headers } from "next/headers"

// Request-scoped cache used in addition to React cache(). The headers object is
// unique to a request in the App Router, so this deduplicates auth verification
// across server actions and helpers without trusting request headers.
const requestCache = new WeakMap<object, User | null>()

function claimsToUser(claims: JwtPayload): User {
    return {
        id: claims.sub,
        aud: Array.isArray(claims.aud) ? (claims.aud[0] ?? "authenticated") : (claims.aud ?? "authenticated"),
        role: claims.role ?? "authenticated",
        email: claims.email,
        phone: claims.phone ?? "",
        app_metadata: claims.app_metadata ?? {},
        user_metadata: claims.user_metadata ?? {},
        is_anonymous: claims.is_anonymous ?? false,
        created_at: "",
    } as User
}

/**
 * Resolve identity exclusively through the current Supabase session using
 * cryptographic local JWT verification (`getClaims()` / ES256 JWKS).
 *
 * Middleware headers and client-provided x-user-* values are deliberately not
 * read here. Local JWKS verification guarantees the token was signed by
 * Supabase Auth and has not expired, without making a network roundtrip to
 * `/auth/v1/user` on every request.
 *
 * For flows that specifically need DB-only GoTrue fields (`identities`,
 * `email_confirmed_at`, `last_sign_in_at`), use `getFreshAuthUser()`.
 */
export const getCurrentUser = cache(async (): Promise<User | null> => {
    let headerList: Awaited<ReturnType<typeof headers>>
    try {
        headerList = await headers()
    } catch {
        return null
    }

    if (requestCache.has(headerList)) {
        return requestCache.get(headerList) ?? null
    }

    // FAST-FAIL: If there are no Supabase auth cookies present on the request,
    // skip client creation and JWT verification.
    let cookieStore: Awaited<ReturnType<typeof cookies>>
    try {
        cookieStore = await cookies()
    } catch {
        return null
    }

    const hasAuthCookie = cookieStore
        .getAll()
        .some((c) => c.name.startsWith("sb-") && (c.name.includes("-auth-token") || c.name.endsWith("-token")))

    if (!hasAuthCookie) {
        requestCache.set(headerList, null)
        return null
    }

    if (process.env.DUDIT_REQUEST_TRACE === "true") {
        const requestId = headerList.get("x-dudit-request-id") || "missing"
        const startedAt = Number(headerList.get("x-dudit-request-start"))
        const elapsedMs = Number.isFinite(startedAt) ? Math.max(0, Date.now() - startedAt) : null
        console.log(`[DUDIT_TRACE] request=${requestId} phase=auth.getClaims elapsedMs=${elapsedMs ?? "unknown"}`)
    }

    const supabase = await getSupabaseServerClient()
    const { data, error } = await supabase.auth.getClaims()
    const resolvedUser = !error && data?.claims?.sub ? claimsToUser(data.claims) : null
    requestCache.set(headerList, resolvedUser)
    return resolvedUser
})

/**
 * Fetches the full User record directly from Supabase Auth (`/auth/v1/user`).
 * Use ONLY when fresh GoTrue-only fields are required (e.g., `identities`,
 * `email_confirmed_at`, `last_sign_in_at` for password changes or invite acceptance).
 */
export const getFreshAuthUser = cache(async (): Promise<User | null> => {
    const supabase = await getSupabaseServerClient()
    const { data: { user }, error } = await supabase.auth.getUser()
    return error ? null : (user || null)
})

/**
 * Session-only resolver for non-security-critical UI state.
 * Security-sensitive code must use getCurrentUser().
 */
export const getCurrentSession = cache(async (): Promise<User | null> => {
    const supabase = await getSupabaseServerClient()
    const { data: { session } } = await supabase.auth.getSession()
    return session?.user || null
})
