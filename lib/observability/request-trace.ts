import "server-only"

import { headers } from "next/headers"

type TraceField = string | number | boolean | null | undefined

async function getRequestId(): Promise<string | null> {
    try {
        const headerList = await headers()
        return headerList.get("x-dudit-request-id") || null
    } catch {
        return null
    }
}

/**
 * Emits one phase duration correlated with the request id from middleware.
 * Callers may provide only safe numeric/boolean counters and static labels;
 * never pass a search term, user id, URL, or request payload.
 */
export async function traceRequestPhase(
    phase: string,
    startedAt: number,
    fields: Record<string, TraceField> = {},
): Promise<void> {
    if (process.env.DUDIT_REQUEST_TRACE !== "true") return

    const requestId = await getRequestId()
    if (!requestId) return

    const elapsedMs = Math.max(0, Math.round(performance.now() - startedAt))
    const safePhase = /^[a-zA-Z0-9_.-]{1,80}$/.test(phase) ? phase : "invalid"
    const safeFields = Object.entries(fields)
        .filter(([key, value]) => /^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(key) && value !== null && value !== undefined)
        .map(([key, value]) => `${key}=${typeof value === "string" ? value.replace(/[^a-zA-Z0-9_.-]/g, "_").slice(0, 40) : value}`)
        .join(" ")

    console.info(`[DUDIT_TRACE] request=${requestId} phase=${safePhase} elapsedMs=${elapsedMs}${safeFields ? ` ${safeFields}` : ""}`)
}

/**
 * Optional server-action tracing. Only static action names and the server-
 * generated request id are emitted; no user, token, payload, or URL data.
 */
export async function traceServerAction(action: string): Promise<void> {
    if (process.env.DUDIT_REQUEST_TRACE !== "true") return

    const requestId = await getRequestId()
    if (!requestId) return
    const safeAction = /^[a-zA-Z0-9_.-]{1,80}$/.test(action) ? action : "invalid"
    console.info(`[DUDIT_TRACE] request=${requestId} action=${safeAction}`)
}
