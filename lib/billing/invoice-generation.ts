import { getAdminClient } from "@/lib/supabase/admin"
import { generateInvoiceData } from "./invoice-generator"
import { logBillingAudit } from "./audit"
import type { BillingInvoice } from "./types"

type AdminClient = ReturnType<typeof getAdminClient>

interface InvoiceContext {
  purchase: any
  payments: any[]
  partnerDetails: {
    name: string
    document: string | null
    address: string
    email: string | null
    phone: string | null
    image_url: string | null
  }
  customerDetails: {
    name: string
    document: string | null
    email: string | null
    phone: string | null
    address: string | null
  } | null
  purchaseableDetails: { name?: string; description?: string }
  periodStart: string | null
  periodEnd: string | null
}

async function loadInvoiceContext(
  admin: AdminClient,
  purchaseId: string,
): Promise<InvoiceContext | null> {
  const { data: purchase, error: purchaseError } = await admin
    .from("billing_purchases")
    .select("*, partners:partners!billing_purchases_partner_id_fkey(*)")
    .eq("id", purchaseId)
    .maybeSingle()

  if (purchaseError || !purchase) return null

  const { data: payments } = await admin
    .from("billing_payments")
    .select("*")
    .eq("purchase_id", purchaseId)
    .order("created_at", { ascending: false })

  // Merchant data comes from the matrix store (partners no longer carries
  // name/email/phone/logo).
  const { data: storeData } = await admin
    .from("stores")
    .select("cnpj, cpf, phone, logo_url, name, address_id, city, state")
    .eq("partner_id", purchase.partner_id)
    .order("is_headquarters", { ascending: false })
    .limit(1)
    .maybeSingle()
  const partnerDoc = storeData?.cnpj || storeData?.cpf || ""

  // Merchant address: from the matrix store's address row when available,
  // falling back to the store's city/state.
  let merchantAddress = ""
  if (storeData?.address_id) {
    const { data: storeAddr } = await admin
      .from("addresses")
      .select("*")
      .eq("id", storeData.address_id)
      .maybeSingle()
    if (storeAddr) {
      merchantAddress = buildAddressText(storeAddr)
    }
  }
  if (!merchantAddress) {
    const cityState = [storeData?.city, storeData?.state].filter(Boolean).join("/")
    merchantAddress = cityState || ""
  }

  // Merchant billing email (subscription billing email when applicable).
  let merchantEmail: string | null = null
  if (purchase.subscription_id) {
    const { data: sub } = await admin
      .from("subscriptions")
      .select("billing_email")
      .eq("id", purchase.subscription_id)
      .maybeSingle()
    if (sub?.billing_email) merchantEmail = sub.billing_email
  }

  let customerDetails: InvoiceContext["customerDetails"] = null
  if (purchase.user_id) {
    // Customer of a subscription invoice is the owner of the partner
    // (the person who pays for the plan), not the merchant itself.
    const [profileRes, emailRes, addrRes, subRes] = await Promise.all([
      admin
        .from("user_profiles")
        .select("full_name, phone")
        .eq("user_id", purchase.user_id)
        .maybeSingle(),
      admin
        .from("profiles")
        .select("email")
        .eq("id", purchase.user_id)
        .maybeSingle(),
      admin
        .from("addresses")
        .select("*")
        .eq("user_id", purchase.user_id)
        .order("is_default", { ascending: false })
        .limit(1)
        .maybeSingle(),
      purchase.subscription_id
        ? admin
          .from("subscriptions")
          .select("billing_email, mercado_pago_subscription_id")
          .eq("id", purchase.subscription_id)
          .maybeSingle()
        : Promise.resolve({ data: null as any }),
    ])

    // Mercado Pago returns the payer info (first/last name, email - no phone)
    // on the preapproval. Prefer it for the customer display when available.
    const mpPayer: { name?: string; email?: string | null } = {}
    if (subRes?.data?.mercado_pago_subscription_id) {
      try {
        const { getMpPlatformAccessToken } = await import("@/lib/services/mercadopago/subscriptions")
        const token = await getMpPlatformAccessToken()
        const mpRes = await fetch(`https://api.mercadopago.com/preapproval/${subRes.data.mercado_pago_subscription_id}`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        if (mpRes.ok) {
          const mp = await mpRes.json()
          const mpName = [mp.payer_first_name, mp.payer_last_name].filter(Boolean).join(" ")
          if (mpName) mpPayer.name = mpName
          if (mp.payer_email) mpPayer.email = mp.payer_email
        }
      } catch (err: any) {
        console.warn("[InvoiceGeneration] MP payer fetch failed:", err?.message)
      }
    }

    const billingEmail = subRes?.data?.billing_email || null

    if (profileRes.data || emailRes.data || mpPayer.name) {
      const ownerEmail = mpPayer.email || billingEmail || emailRes.data?.email || null
      const ownerAddress = addrRes.data ? buildAddressText(addrRes.data) : ""

      customerDetails = {
        name: mpPayer.name || profileRes.data?.full_name || "Usuário",
        document: null,
        email: ownerEmail,
        phone: profileRes.data?.phone || null,
        address: ownerAddress || null,
      }
    }
  }

  const purchaseableDetails: { name?: string; description?: string } = {}
  if (purchase.purchaseable_type === "plan" && purchase.purchaseable_id) {
    const { data: plan } = await admin
      .from("plans")
      .select("name, slug")
      .eq("id", purchase.purchaseable_id)
      .maybeSingle()
    if (plan) {
      purchaseableDetails.name = `Plano ${plan.name}`
      purchaseableDetails.description = plan.slug
    }
  }

  // The purchase's own billing period always wins. It is the cycle this
  // invoice belongs to; `subscriptions.current_period_*` is a moving target.
  const periodStart: string | null = purchase.billing_period_start || null
  const periodEnd: string | null = purchase.billing_period_end || null

  return {
    purchase,
    payments: (payments || []) as any[],
    partnerDetails: {
      name: storeData?.name || "Empresa",
      document: partnerDoc,
      address: merchantAddress,
      email: merchantEmail,
      phone: storeData?.phone || null,
      image_url: storeData?.logo_url || null,
    },
    customerDetails,
    purchaseableDetails,
    periodStart,
    periodEnd,
  }
}

/**
 * Generate (or fetch existing) invoice for a purchase.
 *
 * SERVER-ONLY, NO AUTH: this is used by webhooks and background sync where
 * there is no authenticated user session. Callers that need authorization must
 * check it BEFORE calling this function.
 *
 * Idempotent: if the purchase already has an invoice, it returns the existing
 * invoice instead of creating a duplicate. Use `refreshInvoiceForPurchase`
 * when the payment of the cycle changes.
 */
export async function generateInvoiceForPurchase(
  purchaseId: string,
  actorUserId?: string | null,
): Promise<{ success: boolean; data?: BillingInvoice; error?: string }> {
  try {
    const admin = getAdminClient()

    // A pending first checkout is only a payment attempt, not an issued
    // subscription invoice. A pending purchase is invoiceable only when this
    // subscription has a previously paid cycle (a renewal). This also prevents
    // cancelled, unpaid checkout attempts from being turned into invoices by
    // refreshInvoiceForPurchase's fallback path.
    const { data: purchaseState } = await admin
      .from("billing_purchases")
      .select("id, status, purchase_type, subscription_id, invoice_id")
      .eq("id", purchaseId)
      .maybeSingle()

    if (!purchaseState) {
      return { success: false, error: "Compra não encontrada" }
    }

    if (purchaseState.purchase_type === "subscription") {
      let canIssueInvoice = purchaseState.status === "completed"

      if (purchaseState.status === "pending" && purchaseState.subscription_id) {
        const { data: previousPaidCycles } = await admin
          .from("billing_purchases")
          .select("id")
          .eq("subscription_id", purchaseState.subscription_id)
          .eq("purchase_type", "subscription")
          .eq("status", "completed")
          .neq("id", purchaseId)
          .limit(1)

        canIssueInvoice = Boolean(previousPaidCycles?.length)
      }

      if (!canIssueInvoice) {
        // Retire any invoice that was emitted for an unpaid first checkout.
        // Keep the record for audit/history, but never present it as issued.
        const { data: existingInvoice } = await admin
          .from("billing_invoices")
          .select("id")
          .eq("purchase_id", purchaseId)
          .maybeSingle()

        if (existingInvoice) {
          await admin
            .from("billing_invoices")
            .update({
              status: purchaseState.status === "refunded" ? "refunded" : "cancelled",
              updated_at: new Date().toISOString(),
            })
            .eq("id", existingInvoice.id)
        }

        return { success: false, error: "Fatura só pode ser emitida após pagamento ou renovação" }
      }
    }

    // Idempotency: invoice already generated for this purchase.
    const { data: existing } = await admin
      .from("billing_purchases")
      .select("invoice_id, partner_id")
      .eq("id", purchaseId)
      .maybeSingle()

    if (!existing) {
      return { success: false, error: "Compra não encontrada" }
    }

    if (existing.invoice_id) {
      const { data: inv } = await admin
        .from("billing_invoices")
        .select("*")
        .eq("id", existing.invoice_id)
        .maybeSingle()
      if (inv) {
        if (inv.status !== "issued") {
          const { data: reissued } = await admin
            .from("billing_invoices")
            .update({ status: "issued", updated_at: new Date().toISOString() })
            .eq("id", inv.id)
            .select()
            .single()
          return { success: true, data: (reissued || inv) as BillingInvoice }
        }
        return { success: true, data: inv as BillingInvoice }
      }
    }

    // Also check if an invoice already exists for this purchase_id (e.g. from a
    // concurrent generation where billing_purchases.invoice_id wasn't updated yet).
    const { data: existingByPurchase } = await admin
      .from("billing_invoices")
      .select("*")
      .eq("purchase_id", purchaseId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()

    if (existingByPurchase) {
      let reusableInvoice = existingByPurchase
      if (existingByPurchase.status !== "issued") {
        const { data: reissued } = await admin
          .from("billing_invoices")
          .update({ status: "issued", updated_at: new Date().toISOString() })
          .eq("id", existingByPurchase.id)
          .select()
          .single()
        reusableInvoice = reissued || existingByPurchase
      }
      await admin
        .from("billing_purchases")
        .update({ invoice_id: reusableInvoice.id })
        .eq("id", purchaseId)
      return { success: true, data: reusableInvoice as BillingInvoice }
    }

    const context = await loadInvoiceContext(admin, purchaseId)
    if (!context) {
      return { success: false, error: "Compra não encontrada" }
    }

    const emissionDate = resolveInvoiceEmission(context)
    let invoice: any = null
    let invoiceNumber = ""
    let lastError: any = null

    for (let attempt = 0; attempt < 3; attempt++) {
      const generated = await generateInvoiceData(
        context.purchase as any,
        context.payments as any,
        context.partnerDetails,
        context.customerDetails,
        context.purchaseableDetails,
        context.periodStart,
        context.periodEnd,
        { createdAt: emissionDate },
      )
      invoiceNumber = generated.invoiceNumber

      const { data: inserted, error: invoiceError } = await admin
        .from("billing_invoices")
        .insert({
          purchase_id: purchaseId,
          partner_id: context.purchase.partner_id,
          invoice_number: generated.invoiceNumber,
          verification_hash: generated.verificationHash,
          invoice_data: generated.invoiceData,
        })
        .select()
        .single()

      if (!invoiceError && inserted) {
        invoice = inserted
        lastError = null
        break
      }

      lastError = invoiceError
      const isUniqueInvoiceNumber =
        invoiceError?.code === "23505" &&
        String(invoiceError?.message || "").includes("billing_invoices_invoice_number_key")

      if (!isUniqueInvoiceNumber) {
        break
      }
    }

    if (lastError || !invoice) {
      return { success: false, error: lastError?.message || "Erro ao gerar fatura" }
    }

    await admin
      .from("billing_purchases")
      .update({ invoice_id: invoice.id })
      .eq("id", purchaseId)

    await logBillingAudit("billing.invoice.generated", context.purchase.partner_id, {
      purchase_id: purchaseId,
      invoice_id: invoice.id,
      invoice_number: invoiceNumber,
      via: "sync",
    }, actorUserId || null)

    return { success: true, data: invoice as BillingInvoice }
  } catch (error: any) {
    return { success: false, error: error.message || "Erro ao gerar fatura" }
  }
}

/**
 * Refresh the frozen invoice snapshot of a purchase after its payment changes.
 *
 * Keeps the invoice number, verification hash and emission timestamp — only the
 * mutable fields (status, paid_at, method, amounts, period) are rebuilt, so the
 * printed invoice always agrees with the purchase list/details.
 */
export async function refreshInvoiceForPurchase(
  purchaseId: string,
  actorUserId?: string | null,
): Promise<{ success: boolean; data?: BillingInvoice; error?: string }> {
  try {
    const admin = getAdminClient()

    const { data: purchaseRow } = await admin
      .from("billing_purchases")
      .select("invoice_id, partner_id, status, purchase_type, subscription_id")
      .eq("id", purchaseId)
      .maybeSingle()

    if (purchaseRow?.purchase_type === "subscription" && purchaseRow.status !== "completed") {
      let isRenewalWithPaidHistory = false
      if (purchaseRow.status === "pending" && purchaseRow.subscription_id) {
        const { data: previousPaidCycles } = await admin
          .from("billing_purchases")
          .select("id")
          .eq("subscription_id", purchaseRow.subscription_id)
          .eq("purchase_type", "subscription")
          .eq("status", "completed")
          .neq("id", purchaseId)
          .limit(1)
        isRenewalWithPaidHistory = Boolean(previousPaidCycles?.length)
      }

      if (!isRenewalWithPaidHistory) {
        return generateInvoiceForPurchase(purchaseId, actorUserId)
      }
    }

    if (!purchaseRow?.invoice_id) {
      return generateInvoiceForPurchase(purchaseId, actorUserId)
    }

    const { data: invoiceRow } = await admin
      .from("billing_invoices")
      .select("*")
      .eq("id", purchaseRow.invoice_id)
      .maybeSingle()

    if (!invoiceRow) {
      return generateInvoiceForPurchase(purchaseId, actorUserId)
    }

    const context = await loadInvoiceContext(admin, purchaseId)
    if (!context) {
      return { success: false, error: "Compra não encontrada" }
    }

    const existingData = (invoiceRow.invoice_data || {}) as any
    const { invoiceData } = await generateInvoiceData(
      context.purchase as any,
      context.payments as any,
      context.partnerDetails,
      context.customerDetails,
      context.purchaseableDetails,
      context.periodStart,
      context.periodEnd,
      {
        invoiceNumber: invoiceRow.invoice_number,
        verificationHash: invoiceRow.verification_hash,
        createdAt: existingData.created_at || invoiceRow.created_at,
      },
    )

    // Preserve branding/visual overrides that may have been applied later.
    const merged = {
      ...invoiceData,
      ...(existingData.primaryColor ? { primaryColor: existingData.primaryColor } : {}),
      ...(existingData.secondaryColor ? { secondaryColor: existingData.secondaryColor } : {}),
    }

    const { data: updated, error } = await admin
      .from("billing_invoices")
      .update({ invoice_data: merged, status: "issued", updated_at: new Date().toISOString() })
      .eq("id", invoiceRow.id)
      .select()
      .single()

    if (error) {
      return { success: false, error: error.message }
    }

    await logBillingAudit("billing.invoice.refreshed", context.purchase.partner_id, {
      purchase_id: purchaseId,
      invoice_id: invoiceRow.id,
      invoice_number: invoiceRow.invoice_number,
      payment_status: context.payments[0]?.status || null,
    }, actorUserId || null)

    return { success: true, data: updated as BillingInvoice }
  } catch (error: any) {
    return { success: false, error: error.message || "Erro ao atualizar fatura" }
  }
}

/**
 * Emission date of an invoice.
 *
 * - Recurring subscription cycles: emission = cycle start (the same date as the
 *   vencimento), so the printed invoice matches the cycle even when the webhook
 *   arrives a day later.
 * - Manual PIX: emission = the moment the charge was generated (that is when the
 *   partner could actually pay it); the vencimento still comes from the cycle.
 */
function resolveInvoiceEmission(context: InvoiceContext): string {
  const purchase = context.purchase
  const fallback = purchase.created_at || new Date().toISOString()
  if (purchase.purchase_type !== "subscription" && purchase.purchase_type !== "addon") return fallback

  const oldestPayment = context.payments.length > 0
    ? context.payments[context.payments.length - 1]
    : null
  const method = String(
    oldestPayment?.payment_method_type || purchase.metadata?.payment_method || "",
  ).toLowerCase()
  const isManualCharge =
    method === "pix" || purchase.metadata?.synced_via === "manual"

  if (isManualCharge) {
    return oldestPayment?.created_at || fallback
  }

  return purchase.billing_period_start || oldestPayment?.created_at || fallback
}

function buildAddressText(addr: {
  street?: string | null
  number?: string | null
  complement?: string | null
  neighborhood?: string | null
  city?: string | null
  state?: string | null
  zip_code?: string | null
}): string {
  const streetNumber = [addr.street, addr.number].filter(Boolean).join(", ")
  const neighborhoodCityState = [addr.neighborhood, [addr.city, addr.state].filter(Boolean).join("/")].filter(Boolean).join(" - ")
  const lines = [streetNumber, neighborhoodCityState].filter(Boolean)
  if (addr.zip_code) lines.push(`CEP: ${addr.zip_code}`)
  return lines.join("\n")
}
