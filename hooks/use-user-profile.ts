"use client"

import { useMemo } from "react"
import { useSupabase } from "@/providers/supabase-provider"
import { useUserSession } from "@/hooks/use-user-session"

interface UserProfileData {
  full_name: string | null
  address: string | null
  avatar_url: string | null
}

interface UserProfileHookResult {
  profile: UserProfileData | null
  isLoading: boolean
  mutate: any
}

export function useUserProfile(fallbackData?: UserProfileData | null): UserProfileHookResult {
  const { isLoading: isAuthLoading, sessionData } = useSupabase()

  // Use sessionData from context if available as higher priority fallback
  const sessionFullName = sessionData?.profile?.full_name ?? null
  const sessionCity = sessionData?.profile?.city ?? null
  const sessionState = sessionData?.profile?.state ?? null
  const hasSessionProfile = Boolean(sessionData?.profile)

  const contextProfile = useMemo<UserProfileData | null>(() => {
    if (!hasSessionProfile) return null
    return {
      full_name: sessionFullName,
      address: sessionCity ? `${sessionCity} - ${sessionState}` : null,
      avatar_url: null,
    }
  }, [hasSessionProfile, sessionFullName, sessionCity, sessionState])

  const effectiveFallback = fallbackData !== undefined ? fallbackData : contextProfile

  // Reuse the shared `user-session-${user.id}` SWR cache from `useUserSession`
  // without seeding/overwriting it with partial profile fallback data (which would
  // clobber cartCount/address or ping-pong between ERPHeader and page-level callers).
  const session = useUserSession(undefined, {
    skipMountFetch: Boolean(effectiveFallback),
  })

  if (effectiveFallback) {
    return {
      profile: effectiveFallback,
      isLoading: false,
      mutate: session.mutate,
    }
  }

  return {
    profile: session.profile
      ? {
          full_name: session.profile.full_name,
          address: session.profile.address,
          avatar_url: null,
        }
      : null,
    isLoading: isAuthLoading || session.isLoading,
    mutate: session.mutate,
  }
}
