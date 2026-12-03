"use server"

import { requireAdminScope } from "@/lib/auth/admin-authorization"
import { requireRateLimit } from "@/lib/security/require-rate-limit"
import { RateLimitCategory } from "@/lib/rate-limiter"
import { getAdminClient } from "@/lib/supabase/admin"

export async function getAdminRefundRequestDetail(refundRequestId: string) {
    await requireRateLimit(RateLimitCategory.ERP_GENERAL)
        await requireAdminScope("billing_control")

    const admin = getAdminClient()

    const { data: refund, error } = await admin
        .from("billing_refund_requests")
        .select(`
            id, status, amount, refunded_amount, mp_refund_id, reason_category, reason_description,
            images, documents, admin_response, admin_evidence, is_within_7_days,
            grace_period_ends_at, requested_at, processed_at, created_at, updated_at, admin_id,
            partner:partner_id (
                id, user_id, is_active, risk_score,
                stores (id, name, logo_url, phone, cnpj, cpf, is_headquarters, risk_score)
            ),
            purchase:purchase_id (
                id, amount, total_amount, currency, status, purchase_type, description,
                gateway, gateway_payment_id, billing_period_start, billing_period_end,
                created_at, purchaseable_type, purchaseable_id, subscription_id,
                partner_id, user_id, metadata
            ),
            subscription:subscription_id (
                id, status, current_period_start, current_period_end,
                trial_end, cancel_at_period_end, mercado_pago_subscription_id, cancelled_at, ended_at
            ),
            payment:payment_id (
                id, gateway, status, gateway_payment_id, paid_at, amount, payment_method_type, payment_method_details, gateway_response
            )
        `)
        .eq("id", refundRequestId)
        .maybeSingle()

    if (error) throw error
    if (!refund) return null

    const { generateSignedDownloadUrl } = await import("@/lib/r2/server")
    const signEvidence = async (items: unknown) => {
        if (!Array.isArray(items)) return []
        return Promise.all(items.map(async (item: any) => {
            const key = typeof item?.key === "string" ? item.key : ""
            if (!/^users\/[^/]+\/billing-refunds\/[^/]+$/.test(key) || key.includes("..")) return item
            return { ...item, url: await generateSignedDownloadUrl(key) }
        }))
    }
    refund.images = await signEvidence(refund.images)
    refund.documents = await signEvidence(refund.documents)
    refund.admin_evidence = await signEvidence(refund.admin_evidence)

    const stores = refund.partner?.stores
    if (Array.isArray(stores)) {
        for (const store of stores) {
            if (!store.cpf) continue
            try {
                store.cpf = await (await import("@/lib/crypto")).decryptCpfIfEncrypted(store.cpf)
            } catch {
                store.cpf = null
            }
        }
    }

    // Se payment for nulo na solicitação, buscar o pagamento aprovado/estornado (ou mais recente) da compra
    if (!refund.payment && refund.purchase?.id) {
        const { data: purchasePayments } = await admin
            .from("billing_payments")
            .select("id, gateway, status, paid_at, amount, payment_method_type, payment_method_details, gateway_response, gateway_payment_id")
            .eq("purchase_id", refund.purchase.id)
            .order("created_at", { ascending: false })
        if (purchasePayments && purchasePayments.length > 0) {
            refund.payment =
                purchasePayments.find((p: any) => p.status === "refunded" || p.status === "approved") ||
                purchasePayments[0]
        }
    }

    // Carregar plano se purchaseable_id existir
    let plan = null
    if (refund.purchase?.purchaseable_id) {
        const { data: planData } = await admin
            .from("plans")
            .select("id, name, slug, price, description")
            .eq("id", refund.purchase.purchaseable_id)
            .maybeSingle()
        plan = planData
    }

    // Resolver nome/email do administrador responsável pelo processamento
    let processedBy: { id: string; name: string | null; email: string | null } | null = null
    if (refund.admin_id) {
        const [profileRes, userProfileRes] = await Promise.all([
            admin.from("profiles").select("email").eq("id", refund.admin_id).maybeSingle(),
            admin.from("user_profiles").select("full_name").eq("user_id", refund.admin_id).maybeSingle(),
        ])
        processedBy = {
            id: refund.admin_id,
            name: userProfileRes.data?.full_name || null,
            email: profileRes.data?.email || null,
        }
    }

    // Buscar eventos de auditoria para esta solicitação
    const { data: auditEvents } = await admin
        .from("audit_logs")
        .select("id, action_type, metadata, change_lines, source, created_at, actor_name")
        .eq("entity_type", "billing_refund_request")
        .eq("entity_id", refundRequestId)
        .order("created_at", { ascending: true })

    const refundEvents = (auditEvents || []).map((e: any) => ({
        id: e.id,
        event_type: e.action_type || "updated",
        message: (Array.isArray(e.change_lines) && e.change_lines[0])
            ? e.change_lines[0]
            : (e.metadata?.message || e.metadata?.notes || "Atualização"),
        metadata: e.metadata || {},
        source: e.source || "system",
        created_at: e.created_at,
        actor_name: e.actor_name || "Sistema",
    }))

    return {
        refund: {
            ...refund,
            processed_by: processedBy,
            purchase: refund.purchase ? {
                ...refund.purchase,
                plan,
            } : null,
        },
        events: refundEvents,
    }
}
