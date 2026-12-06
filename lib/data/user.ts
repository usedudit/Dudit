import { cache } from "react"
import { unstable_cache } from "next/cache"
import { getSupabaseServerClient } from "@/lib/supabase/request-client"
import { getAdminClient } from "@/lib/supabase/admin"
import { TAGS } from "@/lib/utils/revalidation-tags"

const IS_PARTNER_MEM_TTL_MS = 60_000
const IS_PARTNER_MEM_MAX = 1000
const isPartnerMemCache = new Map<string, { value: boolean; expiresAt: number }>()

const getCachedIsUserPartnerStatic = (userId: string) => unstable_cache(
    async (): Promise<boolean> => {
        const admin = getAdminClient()
        const [partnerRes, partnerUserRes] = await Promise.all([
            admin.from("partners").select("id").eq("user_id", userId).limit(1),
            admin.from("partner_users").select("id").eq("user_id", userId).limit(1),
        ])
        return !!(partnerRes.data?.length || partnerUserRes.data?.length)
    },
    [`user-is-partner-${userId}`],
    {
        tags: [TAGS.userAccess(userId)],
        revalidate: 300, // 5 minutes (invalidated on partner/invite changes via userAccess tag)
    }
)

async function getCachedIsUserPartner(userId: string): Promise<boolean> {
    const now = Date.now()
    const mem = isPartnerMemCache.get(userId)
    if (mem && now < mem.expiresAt) return mem.value

    const isPartner = await getCachedIsUserPartnerStatic(userId)()
    if (isPartnerMemCache.size >= IS_PARTNER_MEM_MAX) {
        isPartnerMemCache.clear()
    }
    isPartnerMemCache.set(userId, { value: isPartner, expiresAt: now + IS_PARTNER_MEM_TTL_MS })
    return isPartner
}

type MarketplaceSessionData = {
    profile: {
        id: string
        full_name: string | null
        city: string | null
        state: string | null
        latitude: number | null
        longitude: number | null
        avatar_url: string | null
    } | null
    cartCount: number
}

async function getMarketplaceSessionCore(userId: string, logLabel: string): Promise<MarketplaceSessionData> {
    console.log(`[SUPABASE CALL] ${logLabel}(${userId})`)
    const supabase = await getSupabaseServerClient()

    const [profileRes, addressRes, cartRes] = await Promise.all([
        supabase.from("user_profiles").select("id, full_name").eq("user_id", userId).maybeSingle(),
        supabase.from("addresses").select("city, state, latitude, longitude")
            .eq("user_id", userId)
            .eq("is_default", true)
            .maybeSingle(),
        // Linhas de assinatura são artefato do checkout direto da página do
        // plano e não contam como itens da sacola.
        supabase.from("cart_items").select("quantity")
            .eq("user_id", userId)
            .or("item_type.is.null,item_type.neq.subscription"),
    ])

    if (profileRes.error) console.error("[SessionData] Profile fetch error:", profileRes.error)
    if (cartRes.error) console.error("[SessionData] Cart fetch error:", cartRes.error)

    const profileData = profileRes.data || null
    let addressData = addressRes.data || null

    if (!addressData) {
        const fallbackAddressRes = await supabase.from("addresses")
            .select("city, state, latitude, longitude")
            .eq("user_id", userId)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle()
        addressData = fallbackAddressRes.data || null
    }

    const cartItems = cartRes.data || []

    return {
        profile: profileData
            ? {
                id: profileData.id,
                full_name: profileData.full_name,
                city: addressData?.city || null,
                state: addressData?.state || null,
                latitude: addressData?.latitude || null,
                longitude: addressData?.longitude || null,
                avatar_url: null,
            }
            : null,
        cartCount: cartItems.reduce((acc: number, item: any) => acc + (item.quantity || 1), 0),
    }
}

/**
 * Only the session data needed to render the public marketplace home.
 * Partner membership is intentionally loaded by the routes that need it,
 * rather than making every visit to the home query ERP-related tables.
 */
export const getMarketplaceHomeSessionData = cache(async (userId: string) => {
    return getMarketplaceSessionCore(userId, "getMarketplaceHomeSessionData")
})

export const getUserSessionData = cache(async (userId: string) => {
    console.log(`[SUPABASE CALL] getUserSessionData(${userId})`)

    const [core, isPartner] = await Promise.all([
        getMarketplaceSessionCore(userId, "getUserSessionData/core"),
        getCachedIsUserPartner(userId),
    ])

    const result = {
        ...core,
        isPartner,
    }

    return result
})
