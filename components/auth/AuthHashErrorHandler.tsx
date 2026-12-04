"use client"

import { useEffect } from "react"

/** Send Supabase implicit-flow failures to the auth screen, where they are visible. */
export function AuthHashErrorHandler() {
  useEffect(() => {
    const hash = window.location.hash
    if (!hash || (!hash.includes("error=") && !hash.includes("error_code="))) return

    const params = new URLSearchParams(hash.slice(1))
    const error = params.get("error_description") || params.get("error_code") || params.get("error")
    if (!error) return

    const currentParams = new URLSearchParams(window.location.search)
    const loginUrl = new URL("/auth/login", window.location.origin)
    loginUrl.searchParams.set("mode", currentParams.get("mode") || "signup")
    const next = currentParams.get("next")
    if (next) loginUrl.searchParams.set("next", next)
    loginUrl.searchParams.set("error", error)
    window.location.replace(loginUrl.toString())
  }, [])

  return null
}
