/**
 * Ban check utility.
 *
 * Check-on-access pattern: if banned_until IS NOT NULL and < now(),
 * auto-clear the ban. Returns true if user is currently banned.
 *
 * @module auth/ban-check
 */

import "server-only"
import { cache } from "react"
import { getAdminClient } from "@/lib/supabase/admin"
import { unstable_cache, revalidateTag } from "next/cache"
import { isEnforcementExpired } from "@/lib/services/enforcement-expiration.service"

export type BannedProfile = {
    user_id: string
    full_name: string | null
    banned_at: string
    banned_until: string | null
    banned_reason: string | null
    banned_case_id: string | null
}

/**
 * Retrieves the full ban record for a user if actively banned.
 * If the ban has an expiration date and it has passed, the ban is cleared automatically.
 * Uses React cache() for per-request deduplication.
 */
export const getBannedUserProfile = cache(async (userId: string): Promise<BannedProfile | null> => {
    if (!userId) return null

    try {
        const supabase = getAdminClient()

        const { data: profile, error } = await supabase
            .from("user_profiles")
            .select("user_id, full_name, banned_at, banned_until, banned_reason, banned_case_id")
            .eq("user_id", userId)
            .maybeSingle()

        if (error || !profile || !profile.banned_at) {
            return null
        }

        // Banned with expiration AND expired → auto-clear
        if (isEnforcementExpired(profile.banned_until)) {
            await supabase
                .from("user_profiles")
                .update({
                    banned_at: null,
                    banned_until: null,
                    banned_reason: null,
                    banned_by: null,
                    banned_case_id: null,
                })
                .eq("user_id", userId)

            try {
                // @ts-ignore - Next.js revalidateTag signature
                revalidateTag(`user-ban-${userId}`, "max")
            } catch {}

            return null
        }

        return {
            user_id: profile.user_id,
            full_name: profile.full_name,
            banned_at: profile.banned_at,
            banned_until: profile.banned_until,
            banned_reason: profile.banned_reason,
            banned_case_id: profile.banned_case_id,
        }
    } catch (err) {
        console.error("[BAN_CHECK] Error fetching banned profile:", err)
        return null
    }
})

export const checkAndClearExpiredBan = cache(async (userId: string): Promise<boolean> => {
    const profile = await getBannedUserProfile(userId)
    return !!profile
})

const NOT_BANNED_MEM_TTL_MS = 30_000
const NOT_BANNED_MEM_MAX = 1000
const notBannedUntilCache = new Map<string, number>()
const inFlightBanCheck = new Map<string, Promise<boolean>>()

export const getCachedBanStatus = (userId: string) => {
    return async (): Promise<boolean> => {
        const now = Date.now()
        const cleanUntil = notBannedUntilCache.get(userId)
        if (cleanUntil !== undefined && now < cleanUntil) {
            return false
        }

        const existing = inFlightBanCheck.get(userId)
        if (existing) return existing

        const run = unstable_cache(
            async () => {
                return checkAndClearExpiredBan(userId)
            },
            [`user-ban-${userId}`],
            {
                tags: [`user-ban-${userId}`],
                revalidate: 60 // 60 seconds TTL
            }
        )().then((isBanned) => {
            if (!isBanned) {
                if (notBannedUntilCache.size >= NOT_BANNED_MEM_MAX) {
                    notBannedUntilCache.clear()
                }
                notBannedUntilCache.set(userId, Date.now() + NOT_BANNED_MEM_TTL_MS)
            } else {
                notBannedUntilCache.delete(userId)
            }
            return isBanned
        }).finally(() => {
            if (inFlightBanCheck.get(userId) === run) {
                inFlightBanCheck.delete(userId)
            }
        })

        inFlightBanCheck.set(userId, run)
        return run
    }
}
