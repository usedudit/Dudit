"use server"

import { requireAdmin } from "@/lib/auth/admin-authorization"
import { getAdminClient } from "@/lib/supabase/admin"
import { decryptReferralPixKey } from "@/lib/services/referral.service"
import { revalidatePath } from "next/cache"

export interface AdminReferredPartnerDetail {
  referralId: string
  partnerId: string
  storeName: string
  planName: string
  subscriptionStatus: string
  trialAppliedAt: string | null
  createdAt: string
}

export interface AdminReferralCommissionDetail {
  id: string
  referredPartnerId: string
  storeName: string
  planName: string
  cycleKey: string | null
  grossAmount: number
  commissionRate: number
  commissionAmount: number
  status: "pending" | "paid" | "cancelled"
  paidAt: string | null
  payoutNote: string | null
  createdAt: string
}

export interface AdminReferrerSummary {
  userId: string
  fullName: string
  email: string
  referralCode: string
  pixKey: string | null
  pixKeyType: string | null
  commissionRate: number
  totalReferrals: number
  activePaidReferrals: number
  pendingAmount: number
  paidAmount: number
  pendingCommissionsCount: number
  referrals: AdminReferredPartnerDetail[]
  commissions: AdminReferralCommissionDetail[]
}

export interface AdminReferralsOverview {
  stats: {
    totalReferrers: number
    totalReferrals: number
    totalPendingAmount: number
    totalPaidAmount: number
    pendingCommissionsCount: number
  }
  referrers: AdminReferrerSummary[]
}

export async function adminGetReferralsOverviewAction(): Promise<{
  success: boolean
  data?: AdminReferralsOverview
  error?: string
}> {
  try {
    await requireAdmin("moderator")
    const admin = getAdminClient()

    const [profilesRes, referralsRes, commissionsRes] = await Promise.all([
      admin
        .from("referral_profiles")
        .select("user_id, referral_code, pix_key, pix_key_type, commission_rate, is_active, created_at")
        .order("created_at", { ascending: false }),
      admin
        .from("partner_referrals")
        .select("id, referrer_user_id, referred_partner_id, referral_code, trial_applied_at, created_at")
        .order("created_at", { ascending: false }),
      admin
        .from("referral_commissions")
        .select("id, referrer_user_id, referred_partner_id, plan_name, cycle_key, gross_amount, commission_rate, commission_amount, status, paid_at, payout_note, created_at")
        .order("created_at", { ascending: false })
        .limit(1000),
    ])

    if (profilesRes.error) {
      return { success: false, error: profilesRes.error.message }
    }

    const profiles = profilesRes.data || []
    const referrals = referralsRes.data || []
    const commissions = commissionsRes.data || []

    const referrerUserIds = Array.from(
      new Set([
        ...profiles.map((p: any) => p.user_id),
        ...referrals.map((r: any) => r.referrer_user_id),
        ...commissions.map((c: any) => c.referrer_user_id),
      ].filter(Boolean))
    )

    const referredPartnerIds = Array.from(
      new Set([
        ...referrals.map((r: any) => r.referred_partner_id),
        ...commissions.map((c: any) => c.referred_partner_id),
      ].filter(Boolean))
    )

    const userMetaMap = new Map<string, { fullName: string; email: string }>()
    const storeNameByPartner = new Map<string, string>()
    const activePlanByPartner = new Map<string, { planName: string; status: string }>()

    const [userProfilesRes, profileEmailsRes, storesRes, subsRes] = await Promise.all([
      referrerUserIds.length > 0
        ? admin.from("user_profiles").select("user_id, full_name").in("user_id", referrerUserIds)
        : Promise.resolve({ data: [] as any[] }),
      referrerUserIds.length > 0
        ? admin.from("profiles").select("id, email").in("id", referrerUserIds)
        : Promise.resolve({ data: [] as any[] }),
      referredPartnerIds.length > 0
        ? admin
            .from("stores")
            .select("partner_id, name, is_headquarters")
            .in("partner_id", referredPartnerIds)
            .order("is_headquarters", { ascending: false })
        : Promise.resolve({ data: [] as any[] }),
      referredPartnerIds.length > 0
        ? admin
            .from("subscriptions")
            .select("partner_id, status, plan_snapshot, plan:plans!plan_id(name, slug)")
            .in("partner_id", referredPartnerIds)
            .in("status", ["active", "trialing", "past_due"])
            .order("created_at", { ascending: false })
        : Promise.resolve({ data: [] as any[] }),
    ])

    const emailByUserId = new Map<string, string>(
      ((profileEmailsRes.data || []) as any[]).map((profile) => [profile.id, profile.email || ""])
    )

    for (const u of (userProfilesRes.data || []) as any[]) {
      userMetaMap.set(u.user_id, {
        fullName: u.full_name || "Usuário",
        email: emailByUserId.get(u.user_id) || "",
      })
    }

    for (const s of (storesRes.data || []) as any[]) {
      if (!storeNameByPartner.has(s.partner_id) && s.name) {
        storeNameByPartner.set(s.partner_id, s.name)
      }
    }

    for (const sub of (subsRes.data || []) as any[]) {
      if (!activePlanByPartner.has(sub.partner_id)) {
        const planObj = Array.isArray(sub.plan) ? sub.plan[0] : sub.plan
        const planName = planObj?.name || sub.plan_snapshot?.name || "Grátis"
        const slug = String(planObj?.slug || sub.plan_snapshot?.slug || "free").toLowerCase()
        activePlanByPartner.set(sub.partner_id, {
          planName,
          status: slug === "free" ? "free" : sub.status,
        })
      }
    }

    const profileByUser = new Map<string, any>()
    for (const p of profiles as any[]) {
      const decryptedPix = await decryptReferralPixKey(p.pix_key, p.pix_key_type)
      profileByUser.set(p.user_id, { ...p, pix_key: decryptedPix })
    }

    const referralsByReferrer = new Map<string, AdminReferredPartnerDetail[]>()
    for (const r of referrals as any[]) {
      const subInfo = activePlanByPartner.get(r.referred_partner_id)
      const list = referralsByReferrer.get(r.referrer_user_id) || []
      list.push({
        referralId: r.id,
        partnerId: r.referred_partner_id,
        storeName: storeNameByPartner.get(r.referred_partner_id) || "Loja indicada",
        planName: subInfo?.planName || "Grátis",
        subscriptionStatus: subInfo?.status || "free",
        trialAppliedAt: r.trial_applied_at || null,
        createdAt: r.created_at,
      })
      referralsByReferrer.set(r.referrer_user_id, list)
    }

    const commissionsByReferrer = new Map<string, AdminReferralCommissionDetail[]>()
    for (const c of commissions as any[]) {
      const list = commissionsByReferrer.get(c.referrer_user_id) || []
      list.push({
        id: c.id,
        referredPartnerId: c.referred_partner_id,
        storeName: storeNameByPartner.get(c.referred_partner_id) || "Loja indicada",
        planName: c.plan_name || "Assinatura",
        cycleKey: c.cycle_key || null,
        grossAmount: Number(c.gross_amount || 0),
        commissionRate: Number(c.commission_rate || 0.2),
        commissionAmount: Number(c.commission_amount || 0),
        status: c.status,
        paidAt: c.paid_at || null,
        payoutNote: c.payout_note || null,
        createdAt: c.created_at,
      })
      commissionsByReferrer.set(c.referrer_user_id, list)
    }

    const referrers: AdminReferrerSummary[] = referrerUserIds
      .map((uid) => {
        const prof = profileByUser.get(uid)
        const meta = userMetaMap.get(uid)
        const refList = referralsByReferrer.get(uid) || []
        const commList = commissionsByReferrer.get(uid) || []

        const pendingComms = commList.filter((c) => c.status === "pending")
        const pendingAmount = Math.round(pendingComms.reduce((acc, c) => acc + c.commissionAmount, 0) * 100) / 100
        const paidAmount = Math.round(
          commList.filter((c) => c.status === "paid").reduce((acc, c) => acc + c.commissionAmount, 0) * 100
        ) / 100
        const activePaidReferrals = refList.filter((r) => ["active", "trialing"].includes(r.subscriptionStatus)).length

        return {
          userId: uid,
          fullName: meta?.fullName || "Usuário",
          email: meta?.email || "",
          referralCode: prof?.referral_code || "-",
          pixKey: prof?.pix_key || null,
          pixKeyType: prof?.pix_key_type || null,
          commissionRate: Number(prof?.commission_rate ?? 0.2),
          totalReferrals: refList.length,
          activePaidReferrals,
          pendingAmount,
          paidAmount,
          pendingCommissionsCount: pendingComms.length,
          referrals: refList,
          commissions: commList,
        }
      })
      // Prioriza quem tem valor pendente a pagar no topo, depois quem tem mais indicados
      .sort((a, b) => {
        if (b.pendingAmount !== a.pendingAmount) return b.pendingAmount - a.pendingAmount
        return b.totalReferrals - a.totalReferrals
      })

    const totalPendingAmount = Math.round(referrers.reduce((acc, r) => acc + r.pendingAmount, 0) * 100) / 100
    const totalPaidAmount = Math.round(referrers.reduce((acc, r) => acc + r.paidAmount, 0) * 100) / 100
    const pendingCommissionsCount = referrers.reduce((acc, r) => acc + r.pendingCommissionsCount, 0)

    return {
      success: true,
      data: {
        stats: {
          totalReferrers: referrers.filter((r) => r.totalReferrals > 0 || r.commissions.length > 0).length,
          totalReferrals: referrals.length,
          totalPendingAmount,
          totalPaidAmount,
          pendingCommissionsCount,
        },
        referrers,
      },
    }
  } catch (err: any) {
    console.error("[adminGetReferralsOverviewAction] Error:", err)
    return { success: false, error: err?.message || "Erro ao carregar indicações." }
  }
}

export async function adminMarkReferralCommissionsPaidAction(input: {
  referrerUserId?: string
  commissionIds?: string[]
  payoutNote?: string
}): Promise<{ success: boolean; updatedCount?: number; error?: string }> {
  try {
    const adminUser = await requireAdmin("moderator")
    const admin = getAdminClient()

    const nowIso = new Date().toISOString()
    const cleanNote = input.payoutNote ? input.payoutNote.trim().slice(0, 300) : null

    let query = admin
      .from("referral_commissions")
      .update({
        status: "paid",
        paid_at: nowIso,
        paid_by_admin_id: adminUser?.userId || null,
        payout_note: cleanNote,
        updated_at: nowIso,
      })
      .eq("status", "pending")

    if (input.commissionIds && input.commissionIds.length > 0) {
      query = query.in("id", input.commissionIds)
    } else if (input.referrerUserId) {
      query = query.eq("referrer_user_id", input.referrerUserId)
    } else {
      return { success: false, error: "Informe o indicador ou as comissões a pagar." }
    }

    const { data, error } = await query.select("id")
    if (error) {
      return { success: false, error: error.message }
    }

    revalidatePath("/ddt-admin/indicacoes")
    return { success: true, updatedCount: data?.length || 0 }
  } catch (err: any) {
    return { success: false, error: err?.message || "Erro ao marcar pagamento." }
  }
}

export async function adminCancelReferralCommissionAction(
  commissionId: string,
  note?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    await requireAdmin("moderator")
    const admin = getAdminClient()

    const { error } = await admin
      .from("referral_commissions")
      .update({
        status: "cancelled",
        payout_note: note ? note.trim().slice(0, 300) : "Cancelada manualmente pelo admin",
        updated_at: new Date().toISOString(),
      })
      .eq("id", commissionId)
      .eq("status", "pending")

    if (error) {
      return { success: false, error: error.message }
    }

    revalidatePath("/ddt-admin/indicacoes")
    return { success: true }
  } catch (err: any) {
    return { success: false, error: err?.message || "Erro ao cancelar comissão." }
  }
}
