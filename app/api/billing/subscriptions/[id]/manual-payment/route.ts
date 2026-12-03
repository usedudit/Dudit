import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getCurrentUser } from "@/lib/auth/authorization"
import { getMpPlatformAccessToken } from "@/lib/services/mercadopago/subscriptions"
import { SecureLogger } from "@/lib/secure-logger"
import { checkRateLimitForAPI } from "@/lib/security/require-rate-limit"
import { RateLimitCategory } from "@/lib/rate-limiter"

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const rateLimitResult = await checkRateLimitForAPI(RateLimitCategory.PAYMENT)
    if (rateLimitResult.limited) {
      return NextResponse.json(rateLimitResult.body, { status: rateLimitResult.status })
    }

    const user = await getCurrentUser()
    if (!user) {
      return NextResponse.json({ error: "Não autenticado" }, { status: 401 })
    }

    const { id: subscriptionId } = await params

    const adminClient = createAdminClient()

    // Get subscription details
    const { data: subscription, error: subError } = await adminClient
      .from("subscriptions")
      .select(`
        id,
        partner_id,
        plan_id,
        status,
        mercado_pago_subscription_id,
        current_period_end,
        billing_email,
        plan:plan_id (id, name, price)
      `)
      .eq("id", subscriptionId)
      .single()

    if (subError || !subscription) {
      return NextResponse.json({ error: "Assinatura não encontrada" }, { status: 404 })
    }

    // Verify user owns this partner
    const { data: partner } = await adminClient
      .from("partners")
      .select("user_id")
      .eq("id", subscription.partner_id)
      .single()

    if (!partner || partner.user_id !== user.id) {
      return NextResponse.json({ error: "Acesso negado" }, { status: 403 })
    }

    // Allow manual payment for past_due and for cycles still waiting to settle.
    const allowedStatuses = ["past_due", "failed", "unpaid", "pending"]
    if (!allowedStatuses.includes(subscription.status)) {
      return NextResponse.json(
        { error: "Apenas assinaturas em atraso ou com pagamento pendente podem gerar pagamento manual" },
        { status: 400 },
      )
    }

    if (!subscription.mercado_pago_subscription_id) {
      return NextResponse.json({ error: "Assinatura sem ID do Mercado Pago" }, { status: 400 })
    }

    const planPrice = Number(subscription.plan?.price || 0)
    if (planPrice <= 0) {
      return NextResponse.json({ error: "Plano gratuito não requer pagamento" }, { status: 400 })
    }

    // Get platform access token for MP Subscriptions API
    const accessToken = await getMpPlatformAccessToken()

    const cancelMpPaymentBestEffort = async (mpPaymentId: string) => {
      if (!/^\d+$/.test(mpPaymentId)) return
      try {
        await fetch(`https://api.mercadopago.com/v1/payments/${mpPaymentId}`, {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ status: "cancelled" }),
        })
      } catch {
        // Best-effort cancellation
      }
    }

    // ── Reuse an existing still-valid pending PIX payment for this subscription ──
    // Closing and reopening the modal must not generate duplicate PIX charges.
    const { data: openPurchases } = await adminClient
      .from("billing_purchases")
      .select("id")
      .eq("subscription_id", subscriptionId)
      .eq("purchase_type", "subscription")
      .not("status", "in", '("completed","refunded")')
      .order("created_at", { ascending: false })
      .limit(3)

    const openPurchaseIds = (openPurchases || []).map((p: any) => p.id)

    if (openPurchaseIds.length > 0) {
      const { data: pendingPixPayments } = await adminClient
        .from("billing_payments")
        .select("id, purchase_id, amount, status, gateway_payment_id, qr_code, qr_code_base64, checkout_url, expires_at, created_at")
        .in("purchase_id", openPurchaseIds)
        .eq("payment_method_type", "pix")
        .in("status", ["pending", "processing"])
        .not("gateway_payment_id", "is", null)
        .order("created_at", { ascending: false })

      if (pendingPixPayments && pendingPixPayments.length > 0) {
        const nowMs = Date.now()
        const MIN_REMAINING_MS = 2 * 60 * 1000 // Require at least 2 min before expiration
        const FALLBACK_MAX_AGE_MS = 20 * 60 * 60 * 1000 // 20h fallback when MP omits date_of_expiration
        const { mapMpPaymentStatus, chargeFromMpPayment } = await import("@/lib/billing/record-charge")

        let reusedPayload: {
          paymentId: string | number
          status: string
          pix: { qrCode: string; qrCodeBase64: string; ticketUrl: string | null }
          expiresAt: string | null
          amount: number
        } | null = null

        for (const pending of pendingPixPayments) {
          const mpId = String(pending.gateway_payment_id || "")
          if (!/^\d+$/.test(mpId)) continue

          // If we already found a valid PIX to reuse, cancel any older pending duplicates
          if (reusedPayload) {
            await cancelMpPaymentBestEffort(mpId)
            await adminClient
              .from("billing_payments")
              .update({
                status: "cancelled",
                gateway_status: "cancelled",
                updated_at: new Date().toISOString(),
              })
              .eq("id", pending.id)
            continue
          }

          let mpExisting: any = null
          try {
            const checkRes = await fetch(`https://api.mercadopago.com/v1/payments/${mpId}`, {
              headers: { Authorization: `Bearer ${accessToken}` },
            })
            if (checkRes.ok) {
              mpExisting = await checkRes.json()
            }
          } catch {
            mpExisting = null
          }

          if (!mpExisting) {
            // Could not verify on MP; cancel locally and move on
            await adminClient
              .from("billing_payments")
              .update({
                status: "cancelled",
                gateway_status: "cancelled",
                updated_at: new Date().toISOString(),
              })
              .eq("id", pending.id)
            continue
          }

          const mappedStatus = mapMpPaymentStatus(mpExisting.status)

          // If the previous PIX was already paid, sync and notify the client immediately
          if (mappedStatus === "approved") {
            try {
              const { syncSubscriptionToBilling } = await import("@/lib/billing/sync-subscription")
              const charge = chargeFromMpPayment(mpExisting, mpId)
              const chargeDateRaw = mpExisting.date_approved || mpExisting.date_created
              const chargeDate = chargeDateRaw ? new Date(chargeDateRaw) : null
              const validChargeDate = chargeDate && !isNaN(chargeDate.getTime()) ? chargeDate : null

              await syncSubscriptionToBilling(subscriptionId, "manual", {
                status: "active",
                cycleStart: validChargeDate ?? undefined,
                charge,
                chargeCycleStart: validChargeDate,
              })
            } catch (syncErr: any) {
              SecureLogger.error("Failed to sync already-paid manual PIX", {
                subscriptionId,
                paymentId: mpId,
                error: syncErr?.message,
              })
            }

            return NextResponse.json({
              success: true,
              alreadyPaid: true,
              paymentId: mpExisting.id,
              status: mpExisting.status,
              pix: null,
              amount: planPrice,
            })
          }

          if (["pending", "processing"].includes(mappedStatus)) {
            const mpAmount = Number(mpExisting.transaction_amount ?? pending.amount ?? 0)
            const amountMatches = Math.abs(mpAmount - planPrice) < 0.01

            const expiresAtRaw: string | null = mpExisting.date_of_expiration || pending.expires_at || null
            let notExpired = false
            if (expiresAtRaw) {
              const expMs = new Date(expiresAtRaw).getTime()
              notExpired = Number.isFinite(expMs) && expMs > nowMs + MIN_REMAINING_MS
            } else if (pending.created_at) {
              const createdMs = new Date(pending.created_at).getTime()
              notExpired = Number.isFinite(createdMs) && nowMs - createdMs < FALLBACK_MAX_AGE_MS
            }

            const txData = mpExisting.point_of_interaction?.transaction_data
            const qrCode = txData?.qr_code || pending.qr_code || null
            const qrCodeBase64 = txData?.qr_code_base64 || pending.qr_code_base64 || null
            const ticketUrl = txData?.ticket_url || pending.checkout_url || null

            if (amountMatches && notExpired && qrCode && qrCodeBase64) {
              // Backfill QR columns on the local row if they were missing
              if (!pending.qr_code || !pending.qr_code_base64 || (!pending.expires_at && expiresAtRaw)) {
                await adminClient
                  .from("billing_payments")
                  .update({
                    qr_code: qrCode,
                    qr_code_base64: qrCodeBase64,
                    checkout_url: ticketUrl,
                    expires_at: expiresAtRaw,
                    updated_at: new Date().toISOString(),
                  })
                  .eq("id", pending.id)
              }

              reusedPayload = {
                paymentId: mpExisting.id,
                status: mpExisting.status,
                pix: { qrCode, qrCodeBase64, ticketUrl },
                expiresAt: expiresAtRaw,
                amount: planPrice,
              }
              continue
            }

            // Expired, near expiry, or amount changed: cancel on MP and locally before generating a new one
            await cancelMpPaymentBestEffort(mpId)
            await adminClient
              .from("billing_payments")
              .update({
                status: "cancelled",
                gateway_status: "cancelled",
                updated_at: new Date().toISOString(),
              })
              .eq("id", pending.id)
          } else {
            // Already cancelled/rejected/expired on MP: reflect that locally
            await adminClient
              .from("billing_payments")
              .update({
                status: mappedStatus,
                gateway_status: mpExisting.status || mappedStatus,
                updated_at: new Date().toISOString(),
              })
              .eq("id", pending.id)
          }
        }

        if (reusedPayload) {
          return NextResponse.json({
            success: true,
            reused: true,
            paymentId: reusedPayload.paymentId,
            status: reusedPayload.status,
            pix: reusedPayload.pix,
            expiresAt: reusedPayload.expiresAt,
            amount: reusedPayload.amount,
          })
        }
      }
    }

    // Create a one-off PIX payment for the past-due invoice.
    // NOTE: MP rejects a top-level `preapproval_id` on /v1/payments for PIX.
    // The webhook matches this payment to the subscription via `external_reference`.
    const paymentPayload = {
      transaction_amount: planPrice,
      payment_method_id: "pix",
      description: `Fatura atrasada - ${subscription.plan?.name || "Assinatura"}`,
      payer: {
        email: subscription.billing_email || user.email,
      },
      external_reference: subscriptionId,
      metadata: {
        subscription_id: subscriptionId,
        partner_id: subscription.partner_id,
      },
    }

    const mpResponse = await fetch("https://api.mercadopago.com/v1/payments", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        "X-Idempotency-Key": `manual-pay-${subscriptionId}-${Date.now()}`,
      },
      body: JSON.stringify(paymentPayload),
    })

    if (!mpResponse.ok) {
      const errorData = await mpResponse.json().catch(() => null)
      SecureLogger.error("MP manual payment creation failed", {
        status: mpResponse.status,
        subscriptionId,
        error: errorData,
      })
      return NextResponse.json({ error: "Erro ao gerar pagamento no Mercado Pago" }, { status: 400 })
    }

    const mpPayment = await mpResponse.json()

    // Persist the pending charge immediately so the invoice/details reflect the
    // PIX before it is paid. The cycle is the current cycle — never a new +30d
    // period. Emission is the real PIX generation time, due date is the cycle
    // start (handled by InvoicePreview).
    try {
      const { recordSubscriptionCharge, chargeFromMpPayment } = await import("@/lib/billing/record-charge")
      const charge = chargeFromMpPayment(mpPayment, mpPayment.id)
      await recordSubscriptionCharge({
        subscriptionId,
        context: "manual",
        charge,
        cycleStart: new Date(),
      })
    } catch (chargeErr: any) {
      // The PIX exists on MP; the webhook will still record it when paid.
      SecureLogger.error("Failed to persist pending manual charge", {
        subscriptionId,
        paymentId: mpPayment?.id,
        error: chargeErr?.message,
      })
    }

    const pixData = mpPayment.point_of_interaction?.transaction_data ? {
      qrCode: mpPayment.point_of_interaction.transaction_data.qr_code,
      qrCodeBase64: mpPayment.point_of_interaction.transaction_data.qr_code_base64,
      ticketUrl: mpPayment.point_of_interaction.transaction_data.ticket_url,
    } : null

    return NextResponse.json({
      success: true,
      paymentId: mpPayment.id,
      status: mpPayment.status,
      pix: pixData,
      amount: planPrice,
    })

  } catch (error: any) {
    SecureLogger.error("Manual payment generation error", {
      error: error.message,
      subscriptionId: (await params).id,
    })
    return NextResponse.json({ error: "Erro interno ao gerar pagamento" }, { status: 500 })
  }
}