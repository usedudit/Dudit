"use client"

/** Queue the logout audit while the auth cookie still exists, without delaying logout. */
export function sendLogoutAudit(): void {
  try {
    const queued = navigator.sendBeacon("/api/auth/logout-audit", new Blob([], { type: "text/plain" }))
    if (!queued) {
      void fetch("/api/auth/logout-audit", {
        method: "POST",
        credentials: "same-origin",
        keepalive: true,
      }).catch(() => {})
    }
  } catch {
    void fetch("/api/auth/logout-audit", {
      method: "POST",
      credentials: "same-origin",
      keepalive: true,
    }).catch(() => {})
  }
}
