"use server"

import { requireUser } from "@/lib/auth/authorization"
import { getAdminClient } from "@/lib/supabase/admin"
import {
  getOrCreateReferralProfile,
  updateReferralPixKey,
  type ReferralPixKeyType,
} from "@/lib/services/referral.service"

export interface MyReferralItem {
  id: string
  referredPartnerId: string
  storeName: string
  planName: string
  subscriptionStatus: string
  createdAt: string
}

export interface MyReferralCommissionItem {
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

export interface MyReferralDashboardData {
  referralCode: string
  referralLink: string
  commissionRate: number
  pixKey: string | null
  pixKeyType: ReferralPixKeyType | null
  summary: {
    totalReferrals: number
    activePaidReferrals: number
    pendingAmount: number
    paidAmount: number
  }
  referrals: MyReferralItem[]
  commissions: MyReferralCommissionItem[]
}

export async function getMyReferralDashboardAction(): Promise<{
  success: boolean
  data?: MyReferralDashboardData
  error?: string
}> {
  try {
    const user = await requireUser()
    if (!user) {
      return { success: false, error: "Não autenticado" }
    }

    const profile = await getOrCreateReferralProfile(user.id)
    if (!profile) {
      return { success: false, error: "Não foi possível carregar seu link de indicação." }
    }

    const admin = getAdminClient()

    const [referralsRes, commissionsRes] = await Promise.all([
      admin
        .from("partner_referrals")
        .select("id, referred_partner_id, created_at")
        .eq("referrer_user_id", user.id)
        .order("created_at", { ascending: false }),
      admin
        .from("referral_commissions")
        .select("id, referred_partner_id, plan_name, cycle_key, gross_amount, commission_rate, commission_amount, status, paid_at, payout_note, created_at")
        .eq("referrer_user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(100),
    ])

    const referralsRaw = referralsRes.data || []
    const commissionsRaw = commissionsRes.data || []

    const partnerIds = Array.from(
      new Set([
        ...referralsRaw.map((r: any) => r.referred_partner_id),
        ...commissionsRaw.map((c: any) => c.referred_partner_id),
      ].filter(Boolean))
    )

    const storeNameByPartner = new Map<string, string>()
    const activePlanByPartner = new Map<string, { planName: string; status: string }>()

    if (partnerIds.length > 0) {
      const [storesRes, subsRes] = await Promise.all([
        admin
          .from("stores")
          .select("partner_id, name, is_headquarters")
          .in("partner_id", partnerIds)
          .order("is_headquarters", { ascending: false }),
        admin
          .from("subscriptions")
          .select("partner_id, status, plan_snapshot, plan:plans!plan_id(name, slug)")
          .in("partner_id", partnerIds)
          .in("status", ["active", "trialing", "past_due"])
          .order("created_at", { ascending: false }),
      ])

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
    }

    const referrals: MyReferralItem[] = referralsRaw.map((r: any) => {
      const subInfo = activePlanByPartner.get(r.referred_partner_id)
      return {
        id: r.id,
        referredPartnerId: r.referred_partner_id,
        storeName: storeNameByPartner.get(r.referred_partner_id) || "Loja indicada",
        planName: subInfo?.planName || "Grátis",
        subscriptionStatus: subInfo?.status || "free",
        createdAt: r.created_at,
      }
    })

    const commissions: MyReferralCommissionItem[] = commissionsRaw.map((c: any) => ({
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
    }))

    const pendingAmount = commissions
      .filter((c) => c.status === "pending")
      .reduce((acc, c) => acc + c.commissionAmount, 0)

    const paidAmount = commissions
      .filter((c) => c.status === "paid")
      .reduce((acc, c) => acc + c.commissionAmount, 0)

    const activePaidReferrals = referrals.filter((r) =>
      ["active", "trialing"].includes(r.subscriptionStatus)
    ).length

    const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://dudit.com.br").replace(/\/+$/, "")

    return {
      success: true,
      data: {
        referralCode: profile.referral_code,
        referralLink: `${baseUrl}/institucional/vender?ref=${profile.referral_code}`,
        commissionRate: profile.commission_rate,
        pixKey: profile.pix_key,
        pixKeyType: profile.pix_key_type,
        summary: {
          totalReferrals: referrals.length,
          activePaidReferrals,
          pendingAmount: Math.round(pendingAmount * 100) / 100,
          paidAmount: Math.round(paidAmount * 100) / 100,
        },
        referrals,
        commissions,
      },
    }
  } catch (err: any) {
    console.error("[getMyReferralDashboardAction] Error:", err)
    return { success: false, error: err?.message || "Erro ao carregar indicações." }
  }
}

export async function saveMyReferralPixKeyAction(
  pixKey: string,
  pixKeyType: ReferralPixKeyType
): Promise<{ success: boolean; error?: string }> {
  try {
    const user = await requireUser()
    if (!user) {
      return { success: false, error: "Não autenticado" }
    }
    return await updateReferralPixKey(user.id, pixKey, pixKeyType)
  } catch (err: any) {
    return { success: false, error: err?.message || "Erro ao salvar chave Pix." }
  }
}
