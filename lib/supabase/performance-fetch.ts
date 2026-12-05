import "server-only"
import { headers } from "next/headers"

async function currentRequestId(): Promise<string | null> {
  try {
    const requestHeaders = await headers()
    return requestHeaders.get("x-dudit-request-id") || null
  } catch {
    return null
  }
}

/**
 * Adds low-overhead timing to Supabase HTTP calls without logging query
 * strings, headers, tokens, or response bodies.
 *
 * Enable full tracing locally with DUDIT_SUPABASE_TRACE=1. In development,
 * slow calls are logged automatically. Production stays quiet unless tracing
 * is explicitly enabled.
 */
export function createSupabasePerformanceFetch(label: string): typeof fetch {
  return async (input, init) => {
    const startedAt = performance.now()
    let response: Response
    try {
      response = await fetch(input, init)
    } catch (error) {
      const elapsedMs = Math.round(performance.now() - startedAt)
      if (process.env.DUDIT_SUPABASE_TRACE === "1" || process.env.DUDIT_REQUEST_TRACE === "true") {
        const requestId = await currentRequestId()
        if (requestId) {
          const errorType = error && typeof error === "object" && "name" in error ? String(error.name) : "Error"
          console.warn(`[DUDIT_TRACE] request=${requestId} phase=supabase.fetch elapsedMs=${elapsedMs} client=${label} status=network_error errorType=${errorType}`)
        }
      }
      throw error
    }
    const elapsedMs = Math.round(performance.now() - startedAt)
    const traceEnabled = process.env.DUDIT_SUPABASE_TRACE === "1" || process.env.DUDIT_REQUEST_TRACE === "true"
    const slowThresholdMs = Number(process.env.DUDIT_SUPABASE_SLOW_MS || 250)

    if (traceEnabled || (process.env.NODE_ENV !== "production" && elapsedMs >= slowThresholdMs)) {
      const rawUrl = typeof input === "string" ? input : input instanceof URL ? input.href : input.url
      let endpoint = "unknown"
      try {
        const url = new URL(rawUrl)
        endpoint = url.pathname.replace(/^\/rest\/v1\//, "rest/")
      } catch {
        // Keep the log safe even if a custom fetch input is not a valid URL.
      }

      const contentLength = response.headers.get("content-length")
      if (traceEnabled) {
        const requestId = await currentRequestId()
        if (requestId) {
          console.info(`[DUDIT_TRACE] request=${requestId} phase=supabase.fetch elapsedMs=${elapsedMs} client=${label} endpoint=${endpoint} status=${response.status}${contentLength ? ` bytes=${contentLength}` : ""}`)
        }
      } else {
        console.info(`[supabase-perf] ${label} ${response.status} ${elapsedMs}ms ${endpoint}${contentLength ? ` ${contentLength} bytes` : ""}`)
      }
    }

    return response
  }
}
