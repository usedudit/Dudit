import { getAdminClient } from "@/lib/supabase/admin"
import type { BillingPurchase, BillingPayment, InvoiceData, InvoiceItem } from "./types"

const INVOICE_PREFIX = "INV"
const HASH_PREFIX_LENGTH = 8
const FOOTER_TEXT = "Criado via Dudit - dudit.com.br"

async function getNextSequenceNumber(): Promise<number> {
    const admin = getAdminClient()
    const { data, error } = await admin.rpc("next_billing_invoice_number")
    if (!error && data != null) {
        const parsed = Number(data)
        if (Number.isFinite(parsed) && parsed > 0) return parsed
    }

    // Safe fallback if the RPC is unavailable in an environment: derive the
    // next sequential number from the highest existing invoice_number in the table
    // instead of falling back to 1.
    const year = new Date().getFullYear()
    const prefix = `${INVOICE_PREFIX}-${year}-`
    const { data: latest } = await admin
        .from("billing_invoices")
        .select("invoice_number")
        .like("invoice_number", `${prefix}%`)
        .order("invoice_number", { ascending: false })
        .limit(1)
        .maybeSingle()

    if (latest?.invoice_number) {
        const suffix = latest.invoice_number.slice(prefix.length)
        const num = Number.parseInt(suffix, 10)
        if (Number.isFinite(num) && num >= 0) {
            return num + 1
        }
    }

    return 1
}

function generateInvoiceNumber(sequence: number): string {
    const year = new Date().getFullYear()
    const padded = String(sequence).padStart(6, "0")
    return `${INVOICE_PREFIX}-${year}-${padded}`
}

async function generateVerificationHash(invoiceNumber: string, purchaseId: string): Promise<string> {
    const data = `${invoiceNumber}:${purchaseId}:${Date.now()}`
    const encoder = new TextEncoder()
    const hashBuffer = await crypto.subtle.digest("SHA-256", encoder.encode(data))
    const hashArray = Array.from(new Uint8Array(hashBuffer))
    return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("")
}

import { formatDocument, getPaymentMethodLabel, getGatewayLabel, getStatusLabel } from "./invoice-utils"
export { formatDocument, getPaymentMethodLabel, getGatewayLabel, getStatusLabel }


function buildPurchaseTypeLabel(type: string): string {
    const labels: Record<string, string> = {
        subscription: "Assinatura de Plano",
        addon: "Aplicativos",
        marketplace_feature: "Funcionalidade Marketplace",
        credit_pack: "Pacote de Créditos",
        service: "Serviço",
        order_payment: "Pagamento de Pedido",
        future: "Compra Futura",
    }
    return labels[type] || type
}

const DEFAULT_INVOICE_DUE_GRACE_DAYS = 3

function resolveInvoiceDueDate(
    mainPayment: BillingPayment | undefined,
    periodStart?: string | null,
): string | null {
    if (mainPayment?.expires_at) {
        return mainPayment.expires_at
    }
    if (periodStart) {
        const start = new Date(periodStart)
        if (!isNaN(start.getTime())) {
            return new Date(start.getTime() + DEFAULT_INVOICE_DUE_GRACE_DAYS * 24 * 60 * 60 * 1000).toISOString()
        }
    }
    return null
}

export async function generateInvoiceData(
    purchase: BillingPurchase,
    payments: BillingPayment[],
    partnerDetails: { name: string; document: string | null; address: string; email: string | null; phone: string | null; image_url: string | null },
    customerDetails: { name: string; document: string | null; email: string | null; phone: string | null; address: string | null } | null,
    purchaseableDetails?: { name?: string; code?: string; description?: string } | null,
    periodStart?: string | null,
    periodEnd?: string | null,
    identity?: { invoiceNumber?: string | null; verificationHash?: string | null; createdAt?: string | null } | null,
): Promise<{ invoiceNumber: string; verificationHash: string; invoiceData: InvoiceData }> {
    // The sequence is only consumed when a new invoice number is needed.
    const sequence = identity?.invoiceNumber ? null : await getNextSequenceNumber()
    const invoiceNumber = identity?.invoiceNumber ?? generateInvoiceNumber(sequence as number)
    const verificationHash =
        identity?.verificationHash ?? (await generateVerificationHash(invoiceNumber, purchase.id))

    // The invoice reflects the payment of its own cycle — never the global
    // subscription status (which can be past_due while this cycle is paid).
    const mainPayment = payments.find((p) => p.status === "approved") || payments[0]

    const rawAddonItems =
        purchase.purchase_type === "addon" && Array.isArray(purchase.metadata?.addon_items)
            ? purchase.metadata.addon_items
            : null

    const items: InvoiceItem[] =
        rawAddonItems && rawAddonItems.length > 0
            ? rawAddonItems.map((item: any) => ({
                code: item?.code || null,
                name: item?.name || "Aplicativo",
                description: item?.description || null,
                quantity: Number(item?.quantity || 1),
                unit_price: Number(item?.unit_price ?? item?.total ?? 0),
                total: Number(item?.total ?? item?.unit_price ?? 0),
            }))
            : [
                {
                    code: purchaseableDetails?.code || null,
                    name: purchaseableDetails?.name || buildPurchaseTypeLabel(purchase.purchase_type),
                    description: purchase.description || purchaseableDetails?.description || null,
                    quantity: 1,
                    unit_price: purchase.amount,
                    total: purchase.amount,
                },
            ]

    const invoiceData: InvoiceData = {
        invoice_number: invoiceNumber,
        verification_hash: verificationHash,
        created_at: identity?.createdAt ?? new Date().toISOString(),
        status:
            mainPayment?.status === "refunded" || mainPayment?.status === "chargeback"
                ? "refunded"
                : "issued",

        partner: {
            name: partnerDetails.name,
            document: formatDocument(partnerDetails.document),
            address: partnerDetails.address,
            email: partnerDetails.email,
            phone: partnerDetails.phone,
            image_url: partnerDetails.image_url,
        },

        customer: customerDetails,

        purchase: {
            id: purchase.id,
            type: purchase.purchase_type,
            description: purchase.description || null,
            amount: Number(purchase.amount),
            discount_amount: Number(purchase.discount_amount),
            total_amount: Number(purchase.total_amount),
            currency: purchase.currency,
        },

        items,

        payment: {
            method: mainPayment?.payment_method_type || "other",
            method_label: getPaymentMethodLabel(mainPayment?.payment_method_type || null),
            gateway: purchase.gateway,
            gateway_label: getGatewayLabel(purchase.gateway),
            // Raw payment status: the invoice is "paid" only when the payment
            // of this cycle is approved (or has a paid_at timestamp).
            status: mainPayment?.status || purchase.status,
            paid_at: mainPayment?.paid_at || null,
            due_date: resolveInvoiceDueDate(mainPayment, periodStart),
            installments: mainPayment?.payment_method_details?.installments || null,
        },

        period: periodStart || periodEnd ? { start: periodStart ?? null, end: periodEnd ?? null } : null,

        notes: null,
        footer: FOOTER_TEXT,
    }

    return { invoiceNumber, verificationHash, invoiceData }
}
