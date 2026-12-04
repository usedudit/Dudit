import "server-only"

import crypto from "crypto"
import { getAdminClient } from "@/lib/supabase/admin"
import { encryptCPF, decryptCpfIfEncrypted } from "@/lib/crypto"

export const REFERRAL_COOKIE_NAME = "dudit_ref"
export const DEFAULT_COMMISSION_RATE = 0.2
export const REFERRAL_TRIAL_DAYS = 15

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

export type ReferralPixKeyType = "cpf" | "cnpj" | "email" | "phone" | "random"

export interface ReferralProfile {
  user_id: string
  referral_code: string
  pix_key: string | null
  pix_key_type: ReferralPixKeyType | null
  commission_rate: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export function normalizeReferralCode(raw?: string | null): string | null {
  if (!raw) return null
  const cleaned = String(raw).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "")
  if (cleaned.length < 4 || cleaned.length > 24) return null
  return cleaned
}

function generateRandomCode(): string {
  const bytes = crypto.randomBytes(6)
  let suffix = ""
  for (let i = 0; i < 6; i++) {
    suffix += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length]
  }
  return `DUDIT-${suffix}`
}

function formatCpfDigits(digits: string): string {
  const clean = digits.replace(/\D/g, "")
  if (clean.length !== 11) return digits
  return `${clean.slice(0, 3)}.${clean.slice(3, 6)}.${clean.slice(6, 9)}-${clean.slice(9)}`
}

export async function decryptReferralPixKey(
  pixKey: string | null | undefined,
  pixKeyType: string | null | undefined
): Promise<string | null> {
  if (!pixKey) return null
  const isEncrypted = /^v\d+:/.test(pixKey)
  if (pixKeyType === "cpf" || isEncrypted) {
    try {
      const decrypted = await decryptCpfIfEncrypted(pixKey)
      if (!decrypted) return null
      return pixKeyType === "cpf" ? formatCpfDigits(decrypted) : decrypted
    } catch (err) {
      console.error("[ReferralService] Failed to decrypt CPF pix_key:", err)
      return null
    }
  }
  return pixKey
}

/**
 * Retorna (ou cria) o perfil de indicação de um usuário.
 */
export async function getOrCreateReferralProfile(userId: string): Promise<ReferralProfile | null> {
  const admin = getAdminClient()

  const { data: existing } = await admin
    .from("referral_profiles")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle()

  if (existing) {
    const decryptedPixKey = await decryptReferralPixKey(existing.pix_key, existing.pix_key_type)
    return {
      ...existing,
      pix_key: decryptedPixKey,
      commission_rate: Number(existing.commission_rate ?? DEFAULT_COMMISSION_RATE),
    } as ReferralProfile
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateRandomCode()
    const { data: created, error } = await admin
      .from("referral_profiles")
      .insert({
        user_id: userId,
        referral_code: code,
        commission_rate: DEFAULT_COMMISSION_RATE,
        is_active: true,
      })
      .select("*")
      .single()

    if (!error && created) {
      return {
        ...created,
        commission_rate: Number(created.commission_rate ?? DEFAULT_COMMISSION_RATE),
      } as ReferralProfile
    }

    // Se concorreu na criação para o mesmo user_id, busca o que ganhou
    const { data: raced } = await admin
      .from("referral_profiles")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle()

    if (raced) {
      return {
        ...raced,
        commission_rate: Number(raced.commission_rate ?? DEFAULT_COMMISSION_RATE),
      } as ReferralProfile
    }
  }

  return null
}

/**
 * Atualiza a chave Pix cadastrada pelo indicador para recebimento manual.
 */
export async function updateReferralPixKey(
  userId: string,
  pixKey: string | null,
  pixKeyType: ReferralPixKeyType | null
): Promise<{ success: boolean; error?: string }> {
  const profile = await getOrCreateReferralProfile(userId)
  if (!profile) {
    return { success: false, error: "Não foi possível carregar seu perfil de indicação." }
  }

  const cleanKey = pixKey ? pixKey.trim().slice(0, 140) : null
  let storedPixKey: string | null = cleanKey || null

  if (cleanKey && pixKeyType === "cpf") {
    const cpfDigits = cleanKey.replace(/\D/g, "")
    if (!cpfDigits) {
      storedPixKey = null
    } else {
      try {
        storedPixKey = await encryptCPF(cpfDigits)
      } catch (err) {
        console.error("[ReferralService] Failed to encrypt CPF pix_key:", err)
        return { success: false, error: "Erro ao criptografar CPF." }
      }
    }
  }

  const admin = getAdminClient()
  const { error } = await admin
    .from("referral_profiles")
    .update({
      pix_key: storedPixKey,
      pix_key_type: storedPixKey ? pixKeyType : null,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", userId)

  if (error) {
    return { success: false, error: error.message }
  }
  return { success: true }
}

/**
 * Vincula um novo parceiro ao indicador dono do código informado.
 * Nunca lança erro fatal — falha silenciosa se código inválido ou auto-indicação.
 */
export async function attachReferralToNewPartner(input: {
  referredPartnerId: string
  referredUserId: string
  referralCode?: string | null
}): Promise<boolean> {
  const normalized = normalizeReferralCode(input.referralCode)
  if (!normalized) return false

  try {
    const admin = getAdminClient()

    const { data: referrer } = await admin
      .from("referral_profiles")
      .select("user_id, referral_code, is_active")
      .eq("referral_code", normalized)
      .eq("is_active", true)
      .maybeSingle()

    if (!referrer || !referrer.user_id) return false
    if (referrer.user_id === input.referredUserId) return false

    // Impede vínculo retroativo para parceiros que já tiveram assinatura paga antes
    const { count: priorPaidCount } = await admin
      .from("billing_purchases")
      .select("id", { count: "exact", head: true })
      .eq("partner_id", input.referredPartnerId)
      .eq("purchase_type", "subscription")
      .eq("status", "completed")

    if ((priorPaidCount || 0) > 0) return false

    const { error } = await admin.from("partner_referrals").insert({
      referrer_user_id: referrer.user_id,
      referred_partner_id: input.referredPartnerId,
      referred_user_id: input.referredUserId,
      referral_code: referrer.referral_code,
    })

    if (error) {
      // Unique constraint (já vinculado) é esperado em retries
      return false
    }
    return true
  } catch (err) {
    console.warn("[ReferralService] attachReferralToNewPartner failed:", err)
    return false
  }
}

/**
 * Verifica se o parceiro tem direito aos 15 dias grátis de indicação
 * na sua primeira assinatura paga.
 */
export async function getEligibleReferralTrialDays(partnerId: string): Promise<number> {
  try {
    const admin = getAdminClient()

    const { data: referral } = await admin
      .from("partner_referrals")
      .select("id, trial_applied_at")
      .eq("referred_partner_id", partnerId)
      .maybeSingle()

    if (!referral || referral.trial_applied_at) return 0

    // Garante que o parceiro nunca teve uma compra de assinatura concluída antes
    const { count: paidCount } = await admin
      .from("billing_purchases")
      .select("id", { count: "exact", head: true })
      .eq("partner_id", partnerId)
      .eq("purchase_type", "subscription")
      .eq("status", "completed")

    if ((paidCount || 0) > 0) return 0

    return REFERRAL_TRIAL_DAYS
  } catch (err) {
    console.warn("[ReferralService] getEligibleReferralTrialDays failed:", err)
    return 0
  }
}

export async function markReferralTrialApplied(partnerId: string): Promise<void> {
  try {
    const admin = getAdminClient()
    await admin
      .from("partner_referrals")
      .update({ trial_applied_at: new Date().toISOString() })
      .eq("referred_partner_id", partnerId)
      .is("trial_applied_at", null)
  } catch (err) {
    console.warn("[ReferralService] markReferralTrialApplied failed:", err)
  }
}

/**
 * Gera (ou cancela em caso de estorno) a comissão recorrente de 20% para uma
 * cobrança de assinatura registrada em billing_purchases.
 * Totalmente idempotente via UNIQUE(billing_purchase_id).
 */
export async function syncReferralCommissionForPurchase(input: {
  billingPurchaseId: string
  partnerId: string
  subscriptionId: string | null
  planSlug?: string | null
  planName?: string | null
  cycleKey?: string | null
  amount: number
  purchaseStatus: string
}): Promise<void> {
  try {
    const admin = getAdminClient()

    // Estorno ou cancelamento: cancela comissão ainda pendente
    if (input.purchaseStatus === "refunded" || input.purchaseStatus === "cancelled") {
      await admin
        .from("referral_commissions")
        .update({
          status: "cancelled",
          updated_at: new Date().toISOString(),
        })
        .eq("billing_purchase_id", input.billingPurchaseId)
        .eq("status", "pending")
      return
    }

    if (input.purchaseStatus !== "completed" || !Number.isFinite(input.amount) || input.amount <= 0) {
      return
    }

    const { data: referral } = await admin
      .from("partner_referrals")
      .select("id, referrer_user_id")
      .eq("referred_partner_id", input.partnerId)
      .maybeSingle()

    if (!referral) return

    const { data: profile } = await admin
      .from("referral_profiles")
      .select("commission_rate, is_active")
      .eq("user_id", referral.referrer_user_id)
      .maybeSingle()

    if (profile && profile.is_active === false) return

    const rate = Number(profile?.commission_rate ?? DEFAULT_COMMISSION_RATE)
    if (!Number.isFinite(rate) || rate <= 0) return

    const grossAmount = Math.round(input.amount * 100) / 100
    const commissionAmount = Math.round(grossAmount * rate * 100) / 100
    if (commissionAmount <= 0) return

    const { error } = await admin.from("referral_commissions").insert({
      referral_id: referral.id,
      referrer_user_id: referral.referrer_user_id,
      referred_partner_id: input.partnerId,
      billing_purchase_id: input.billingPurchaseId,
      subscription_id: input.subscriptionId,
      plan_slug: input.planSlug || null,
      plan_name: input.planName || null,
      cycle_key: input.cycleKey || null,
      gross_amount: grossAmount,
      commission_rate: rate,
      commission_amount: commissionAmount,
      status: "pending",
    })

    if (error && !String(error.code || "").includes("23505")) {
      console.error("[ReferralService] Failed to insert commission:", error.message)
    }
  } catch (err) {
    console.error("[ReferralService] syncReferralCommissionForPurchase exception:", err)
  }
}
