import "server-only"

import { createAdminClient } from "@/lib/supabase/server"
import { encrypt, decrypt } from "@/lib/cryptoService"
import { createTinyClient, type TinyClient, type TinyProductDetail, type TinyOrderPayload, type TinyOrderParcela } from "./tiny-client"
import { resolveOrderBuyerFiscal } from "@/lib/orders/buyer-fiscal"
import { captureError, addMonitoringBreadcrumb } from "@/lib/monitoring/sentry"
import { logAuditEvent } from "@/lib/services/timeline.service"
import type { PartnerIntegrationRow } from "@/lib/services/integrations/types"
import { isStoreCreditMethod } from "@/lib/payments/payment-method"
import { parseDeliveryAddressString } from "@/lib/utils/format-address"

export const TINY_PROVIDER = "tiny"

export interface TinyIntegrationConfig {
  sync_stock?: boolean
  auto_export_orders?: boolean
  default_deposit?: string | null
  webhook_secret?: string | null
}

export interface TinyIntegrationMetadata {
  last_sync_at?: string | null
  synced_count?: number
  last_export_at?: string | null
  last_error?: string | null
  last_webhook_at?: string | null
  last_webhook_event?: string | null
}

/**
 * Busca o registro de conexão do Tiny ERP para um parceiro
 */
export async function findTinyIntegration(
  supabase: any,
  partnerId: string
): Promise<PartnerIntegrationRow | null> {
  const { data, error } = await supabase
    .from("partner_integrations")
    .select("*")
    .eq("partner_id", partnerId)
    .eq("provider_slug", TINY_PROVIDER)
    .maybeSingle()

  if (error || !data) return null
  return data as PartnerIntegrationRow
}

/**
 * Instancia o cliente do Tiny descriptografando o token do parceiro
 */
export async function getValidTinyClient(partnerId: string): Promise<TinyClient> {
  const supabase = createAdminClient()
  const integration = await findTinyIntegration(supabase, partnerId)

  if (!integration || integration.status !== "connected" || !integration.access_token_encrypted) {
    throw new Error("Integração com Tiny ERP não está ativa para esta loja.")
  }

  let token: string
  try {
    token = decrypt(integration.access_token_encrypted, "tiny")
  } catch (err) {
    captureError(err, {
      module: "integrations",
      action: "getValidTinyClient",
      partnerId,
      metadata: { provider: "tiny" },
    })
    captureError(err, {
      module: "integrations",
      action: "getValidTinyClient",
      partnerId,
      metadata: { provider: "tiny" },
    })
    throw new Error("Falha ao descriptografar token do Tiny ERP.")
  }

  return createTinyClient(token)
}

/**
 * Sincroniza catálogo de produtos do Tiny ERP para o banco da Dudit
 */
export async function syncTinyProductsToDudit(params: {
  partnerId: string
  storeId?: string | null
  maxPages?: number
}): Promise<{
  success: boolean
  totalProcessed: number
  totalCreated: number
  totalUpdated: number
  errors: string[]
}> {
  const { partnerId, storeId } = params
  const maxPages = params.maxPages || 5
  const supabase = createAdminClient()
  const client = await getValidTinyClient(partnerId)

  let totalProcessed = 0
  let totalCreated = 0
  let totalUpdated = 0
  const errors: string[] = []
  const syncedProductIds = new Set<string>()

  // Resolve storeId padrão se não fornecido
  let effectiveStoreId = storeId
  if (!effectiveStoreId) {
    const { data: storeRow } = await supabase
      .from("stores")
      .select("id")
      .eq("partner_id", partnerId)
      .order("is_headquarters", { ascending: false })
      .limit(1)
      .maybeSingle()
    effectiveStoreId = storeRow?.id || null
  }

  addMonitoringBreadcrumb({
    domain: "stock",
    message: "tiny.sync_products.started",
    metadata: { partnerId, storeId: effectiveStoreId, maxPages },
  })

  try {
    let currentPage = 1
    let hasMore = true

    while (hasMore && currentPage <= maxPages) {
      const searchRes = await client.searchProducts({ pagina: currentPage })
      const items = searchRes.produtos || []

      if (items.length === 0) {
        break
      }

      for (const item of items) {
        const summary = item.produto
        if (!summary || !summary.id) continue

        // Se o item na listagem for variação filha (tipoVariacao === "V"), ignora a criação
        // como produto avulso, pois ele é importado como variação dentro do produto pai ("P")
        if ((summary as any).tipoVariacao === "V") {
          continue
        }

        totalProcessed++

        try {
          // Busca detalhes completos do produto no Tiny
          const detail: TinyProductDetail = await client.getProduct(summary.id)

          // Se o detalhe indicar que é uma variação filha de outro produto, ignora também
          if ((detail as any).tipoVariacao === "V" || Number((detail as any).idProdutoPai || 0) > 0) {
            continue
          }

          const externalId = String(detail.id)
          const sku = detail.codigo?.trim() || `TINY-${externalId}`
          const name = detail.nome?.trim() || "Produto sem nome"
          const price = Number(detail.preco || 0)
          const promotionalPrice = detail.preco_promocional ? Number(detail.preco_promocional) : null
          const costPrice = Number((detail as any).preco_custo || 0) || 0
          const unit = detail.unidade?.trim() || "UN"
          const hasVariations = Array.isArray((detail as any).variacoes) && (detail as any).variacoes.length > 0
          // produto.obter.php não retorna o saldo real de estoque no Tiny;
          // para produtos simples (sem variações), busca o saldo físico e reservado via produto.obter.estoque.php
          let stock = Math.max(0, Number(detail.saldo || 0))
          let stockReserved = 0
          if (!hasVariations) {
            try {
              const stockInfo = await client.getProductStock(detail.id)
              stock = Math.max(0, Number(stockInfo.saldo || 0))
              stockReserved = Math.max(0, Number(stockInfo.saldoReservado || 0))
            } catch {
              stock = Math.max(0, Number(detail.saldo || 0))
              stockReserved = 0
            }
          }
          const minStock = Number(detail.estoque_minimo || 0)
          const gtin = detail.gtin?.trim() || null
          const description = detail.observacoes?.trim() || null
          const isActive = detail.situacao !== "I"

          // Extrai URLs de imagens se houver
          const images: string[] = []
          if (Array.isArray(detail.anexos)) {
            for (const att of detail.anexos) {
              if (att && att.anexo) images.push(att.anexo)
            }
          } else if (Array.isArray(detail.imagens)) {
            for (const img of detail.imagens) {
              if (img && img.url) images.push(img.url)
            }
          }

          // Checa se já existe na Dudit pelo external_id (do próprio Tiny) ou SKU
          let { data: existingProduct } = await supabase
            .from("products")
            .select("id, price, stock_quantity, stock_reserved, description, images, promotional_price")
            .eq("partner_id", partnerId)
            .eq("external_provider", TINY_PROVIDER)
            .eq("external_id", externalId)
            .maybeSingle()

          if (!existingProduct && sku) {
            const { data: bySku } = await supabase
              .from("products")
              .select("id, price, stock_quantity, stock_reserved, description, images, promotional_price")
              .eq("partner_id", partnerId)
              .eq("sku", sku)
              .maybeSingle()
            existingProduct = bySku
          }

          const now = new Date().toISOString()
          let targetProductId: string | null = null

          if (existingProduct) {
            targetProductId = existingProduct.id
            const hasExistingPrice = Number(existingProduct.price || 0) > 0
            const hasExistingDescription = Boolean(String(existingProduct.description || "").trim())
            const hasExistingImages = Array.isArray(existingProduct.images) && existingProduct.images.length > 0
            const hasExistingPromo = existingProduct.promotional_price !== null && existingProduct.promotional_price !== undefined && Number(existingProduct.promotional_price) > 0
            // Atualiza produto existente (preservando preço de venda e customizações de vitrine da Dudit)
            const { error: updateErr } = await supabase
              .from("products")
              .update({
                name,
                price: !hasExistingPrice ? price : undefined,
                promotional_price: !hasExistingPromo ? promotionalPrice : undefined,
                cost_price: costPrice,
                sku,
                gtin,
                unit,
                min_stock: minStock,
                stock_quantity: stock,
                stock_reserved: stockReserved,
                description: !hasExistingDescription && description ? description : undefined,
                images: !hasExistingImages && images.length > 0 ? images : undefined,
                status: isActive ? "ativo" : "inativo",
                deleted_at: null,
                deleted_by: null,
                deleted_reason: null,
                external_id: externalId,
                external_provider: TINY_PROVIDER,
                last_external_sync_at: now,
                updated_at: now,
              })
              .eq("id", existingProduct.id)

            if (updateErr) {
              errors.push(`Erro ao atualizar ${name} (${sku}): ${updateErr.message}`)
            } else {
              totalUpdated++
              if (targetProductId) syncedProductIds.add(targetProductId)
            }
          } else {
            // Insere novo produto (sem ncm na tabela products)
            const { data: createdProduct, error: insertErr } = await supabase
              .from("products")
              .insert({
                partner_id: partnerId,
                store_id: effectiveStoreId,
                name,
                price,
                promotional_price: promotionalPrice,
                cost_price: costPrice,
                sku,
                gtin,
                unit,
                min_stock: minStock,
                stock_quantity: stock,
                stock_reserved: stockReserved,
                description: description || "",
                images: images.length > 0 ? images : [],
                status: isActive ? "ativo" : "inativo",
                product_type: "Físico",
                condition: "Novo",
                show_price_in_store: true,
                show_in_marketplace: true,
                external_id: externalId,
                external_provider: TINY_PROVIDER,
                last_external_sync_at: now,
                created_at: now,
                updated_at: now,
              })
              .select("id")
              .single()

            if (insertErr) {
              errors.push(`Erro ao criar ${name} (${sku}): ${insertErr.message}`)
            } else {
              targetProductId = createdProduct?.id || null
              totalCreated++
              if (targetProductId) syncedProductIds.add(targetProductId)
            }
          }

          // Se tiver dados fiscais (NCM, CEST ou origem), grava na tabela product_fiscal_profiles
          const tinyNcm = detail.ncm?.trim() || null
          const tinyCest = detail.cest?.trim() || null
          const hasTinyOrigin = detail.origem !== undefined && detail.origem !== null && String(detail.origem).trim() !== ""
          if (targetProductId && (tinyNcm || tinyCest || hasTinyOrigin)) {
            const fiscalUpsertPayload: Record<string, any> = {
              product_id: targetProductId,
              store_id: effectiveStoreId,
              origin: hasTinyOrigin ? (parseInt(String(detail.origem).replace(/\D/g, ""), 10) || 0) : 0,
              updated_at: now,
            }
            if (tinyNcm) fiscalUpsertPayload.ncm = tinyNcm
            if (tinyCest) fiscalUpsertPayload.cest = tinyCest

            const { error: fErr } = await supabase
              .from("product_fiscal_profiles")
              .upsert(fiscalUpsertPayload, { onConflict: "product_id" })

            if (fErr) {
              console.warn(`[TINY] Aviso fiscal produto ${targetProductId}:`, fErr.message)
            }
          }

          // Se tiver peso/dimensões, grava na tabela product_logistics
          const hasLogistics = Boolean(
            detail.peso_bruto ||
            detail.peso_liquido ||
            detail.larguraEmbalagem ||
            detail.alturaEmbalagem ||
            detail.comprimentoEmbalagem
          )
          if (targetProductId && hasLogistics) {
            const logisticsUpsertPayload: Record<string, any> = {
              product_id: targetProductId,
              weight_gross: Number(detail.peso_bruto || 0),
              weight_net: Number(detail.peso_liquido || 0),
              updated_at: now,
            }
            if (detail.larguraEmbalagem !== undefined) logisticsUpsertPayload.width = Number(detail.larguraEmbalagem || 0)
            if (detail.alturaEmbalagem !== undefined) logisticsUpsertPayload.height = Number(detail.alturaEmbalagem || 0)
            if (detail.comprimentoEmbalagem !== undefined) logisticsUpsertPayload.length = Number(detail.comprimentoEmbalagem || 0)

            const { error: lErr } = await supabase
              .from("product_logistics")
              .upsert(logisticsUpsertPayload, { onConflict: "product_id" })

            if (lErr) {
              console.warn(`[TINY] Aviso logística produto ${targetProductId}:`, lErr.message)
            }
          }

          // Se tiver variações (produto pai com grade/variações no Tiny), sincroniza em product_variants
          if (targetProductId && Array.isArray((detail as any).variacoes) && (detail as any).variacoes.length > 0) {
            let totalVariantStock = 0
            let totalVariantReserved = 0
            for (const vObj of (detail as any).variacoes) {
              const v = vObj.variacao
              if (!v) continue
              const vSku = v.codigo ? String(v.codigo).trim() : null
              const gradeValues = v.grade ? Object.values(v.grade).filter(Boolean) : []
              const gradeName = gradeValues.length > 0 ? gradeValues.join(" / ") : (vSku || "Variação")
              const gradeType = v.grade ? Object.keys(v.grade).join(" / ") : "Opção"

              let vStock = 0
              let vReserved = 0
              if (v.id) {
                try {
                  const stockInfo = await client.getProductStock(v.id)
                  vStock = Math.max(0, Number(stockInfo.saldo || 0))
                  vReserved = Math.max(0, Number(stockInfo.saldoReservado || 0))
                } catch {
                  vStock = 0
                  vReserved = 0
                }
              }
              totalVariantStock += vStock
              totalVariantReserved += vReserved

              const vPrice = Number(v.preco || price)
              // No Dudit, product_variants.price_adjustment armazena o preço final de venda da variação
              const variantFinalPrice = vPrice > 0 ? vPrice : price

              // Se existir algum produto solto criado na tabela `products` com o external_id ou SKU dessa variação (criado anteriormente por engano),
              // arquiva esse produto avulso duplicado para despoluir o catálogo
              const vExternalId = v.id ? String(v.id) : null
              if (vExternalId || vSku) {
                let strayQuery = supabase
                  .from("products")
                  .update({ deleted_at: now, status: "inativo" })
                  .eq("partner_id", partnerId)
                  .neq("id", targetProductId)
                  .is("deleted_at", null)

                if (vExternalId && vSku) {
                  strayQuery = strayQuery.or(`external_id.eq.${vExternalId},sku.eq.${vSku}`)
                } else if (vExternalId) {
                  strayQuery = strayQuery.eq("external_id", vExternalId)
                } else if (vSku) {
                  strayQuery = strayQuery.eq("sku", vSku)
                }
                await strayQuery
              }

              let existingVar = null
              if (vSku) {
                const { data: bySku } = await supabase
                  .from("product_variants")
                  .select("id")
                  .eq("product_id", targetProductId)
                  .eq("sku", vSku)
                  .maybeSingle()
                existingVar = bySku
              }
              if (!existingVar) {
                const { data: byName } = await supabase
                  .from("product_variants")
                  .select("id")
                  .eq("product_id", targetProductId)
                  .eq("variant_name", gradeName)
                  .maybeSingle()
                existingVar = byName
              }

              if (existingVar) {
                await supabase
                  .from("product_variants")
                  .update({
                    variant_name: gradeName,
                    variant_type: gradeType,
                    variant_value: gradeName,
                    sku: vSku,
                    price_adjustment: variantFinalPrice,
                    stock_quantity: vStock,
                    stock_reserved: vReserved,
                    variant_options: v.grade || {},
                    is_active: true,
                    updated_at: now,
                  })
                  .eq("id", existingVar.id)
              } else {
                await supabase
                  .from("product_variants")
                  .insert({
                    product_id: targetProductId,
                    variant_name: gradeName,
                    variant_type: gradeType,
                    variant_value: gradeName,
                    sku: vSku,
                    price_adjustment: variantFinalPrice,
                    stock_quantity: vStock,
                    stock_reserved: vReserved,
                    variant_options: v.grade || {},
                    is_active: true,
                    created_at: now,
                    updated_at: now,
                  })
              }
            }

            // Atualiza o estoque físico e reservado do produto pai como a soma das variações
            // (o trigger sync_products_stock_availability recalcula stock_available = stock_quantity - stock_reserved)
            await supabase
              .from("products")
              .update({
                stock_quantity: totalVariantStock,
                stock_reserved: totalVariantReserved,
              })
              .eq("id", targetProductId)
          }
        } catch (itemErr: any) {
          errors.push(`Falha no produto ID ${summary.id}: ${itemErr?.message}`)
        }
      }

      if (searchRes.numero_paginas && currentPage >= searchRes.numero_paginas) {
        hasMore = false
      } else {
        currentPage++
      }
    }

    // Atualiza metadados da integração
    await supabase
      .from("partner_integrations")
      .update({
        metadata: {
          last_sync_at: new Date().toISOString(),
          synced_count: totalProcessed,
          last_sync_created: totalCreated,
          last_sync_updated: totalUpdated,
          last_error: errors.length > 0 ? errors[0] : null,
        },
        updated_at: new Date().toISOString(),
      })
      .eq("partner_id", partnerId)
      .eq("provider_slug", TINY_PROVIDER)

    // Revalida cache de produtos e vitrine do Marketplace imediatamente para refletir estoque/preço na hora
    if (syncedProductIds.size > 0) {
      try {
        const { invalidateProductCache } = await import("@/lib/cache/invalidation")
        const { revalidateProducts, revalidateMarketplace } = await import("@/lib/utils/revalidation")
        for (const pid of syncedProductIds) {
          await invalidateProductCache(pid, partnerId, "update")
          await revalidateProducts(partnerId, pid)
        }
        await revalidateMarketplace()
      } catch (cacheErr) {
        console.warn("[TINY] Aviso ao revalidar cache do marketplace após sync:", cacheErr)
      }
    }

    return {
      success: true,
      totalProcessed,
      totalCreated,
      totalUpdated,
      errors,
    }
  } catch (err: any) {
    captureError(err, {
      module: "integrations",
      action: "syncTinyProductsToDudit",
      partnerId,
      metadata: { provider: "tiny" },
    })
    captureError(err, {
      module: "integrations",
      action: "syncTinyProductsToDudit",
      partnerId,
      metadata: { provider: "tiny" },
    })
    return {
      success: false,
      totalProcessed,
      totalCreated,
      totalUpdated,
      errors: [err?.message || "Erro desconhecido ao sincronizar com Tiny ERP"],
    }
  }
}

/**
 * Mapeia método de pagamento da Dudit para forma e meio aceitos pelo Tiny ERP
 */
export function mapPaymentMethodToTiny(methodStr?: string | null): { forma: string; meio: string } {
  const m = String(methodStr || "").trim().toLowerCase()
  if (!m) return { forma: "outros", meio: "Outros" }

  if (m.includes("pix")) return { forma: "pix", meio: "Pix" }
  if (m.includes("dinheiro") || m === "cash") return { forma: "dinheiro", meio: "Dinheiro" }
  if (m.includes("debito") || m.includes("débito") || m === "debit_card") return { forma: "debito", meio: "Cartão de Débito" }
  if (m.includes("boleto") || m === "bolbradesco" || m === "ticket") return { forma: "boleto", meio: "Boleto Bancário" }
  if (m.includes("transferencia") || m.includes("transferência") || m.includes("ted") || m.includes("doc")) {
    return { forma: "transferencia", meio: "Transferência Bancária" }
  }
  if (m.includes("crediario") || m.includes("crediário")) return { forma: "crediario", meio: "Crediário" }
  if (isStoreCreditMethod(m)) return { forma: "crediario", meio: "Crédito de Loja" }
  if (m.includes("saldo mercado pago") || m === "account_money") {
    return { forma: "outros", meio: "Saldo Mercado Pago" }
  }
  if (m.includes("mercado credito") || m.includes("mercado crédito") || m === "mercado_credito" || m === "digital_currency") {
    return { forma: "crediario", meio: "Mercado Crédito" }
  }
  if (
    m.includes("cartao") ||
    m.includes("cartão") ||
    m.includes("credito") ||
    m.includes("crédito") ||
    m === "credit_card"
  ) {
    return { forma: "credito", meio: "Cartão de Crédito" }
  }
  if (m.includes("mercado pago") || m.includes("mercadopago")) {
    return { forma: "outros", meio: "Mercado Pago" }
  }
  return { forma: "outros", meio: methodStr || "Outros" }
}

export function formatTinyDate(date: Date): string {
  const d = String(date.getDate()).padStart(2, "0")
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const y = date.getFullYear()
  return `${d}/${m}/${y}`
}

export function addDays(baseDate: Date, days: number): Date {
  const result = new Date(baseDate.getTime())
  result.setDate(result.getDate() + days)
  return result
}

export interface TinyOrderPaymentInfo {
  forma_pagamento: string
  meio_pagamento?: string
  condicao_pagamento?: string
  parcelas?: TinyOrderParcela[]
  obsExtra?: string
}

/**
 * Constrói o plano de pagamento e parcelamento do pedido para o Tiny ERP,
 * suportando vendas parceladas no cartão (1x a 12x), múltiplos meios de pagamento (Split),
 * saldo devedor/entrada parcial, abatimentos e crédito de loja/carteira.
 */
export function buildTinyOrderPayments(order: {
  total_amount?: number | null
  paid_amount?: number | null
  payment_method?: string | null
  payment_provider?: string | null
  payment_breakdown?: any[] | null
  store_credit_amount?: number | null
  created_at?: string | null
  situation?: string | null
  exchange_return_request_id?: string | null
}): TinyOrderPaymentInfo {
  const totalAmount = Math.max(0, Number(order.total_amount || 0))
  const storeCredit = Math.max(0, Number(order.store_credit_amount || 0))
  const baseDate = order.created_at ? new Date(order.created_at) : new Date()

  const rawBreakdown = Array.isArray(order.payment_breakdown) ? [...order.payment_breakdown] : []

  interface PaymentLeg {
    method: string
    amount: number
    installments: number
    isStoreCredit: boolean
  }

  const legs: PaymentLeg[] = []

  const orderMethodNorm = String(order.payment_method || "").trim().toLowerCase()
  const isOrderMethodSpecific =
    Boolean(orderMethodNorm) &&
    orderMethodNorm !== "mercado pago" &&
    orderMethodNorm !== "mercadopago" &&
    orderMethodNorm !== "outros" &&
    orderMethodNorm !== "online"

  for (const item of rawBreakdown) {
    if (!item) continue
    const amt = Math.max(0, Number(item.amount ?? item.amountReceived ?? 0))
    if (amt <= 0.009) continue

    const rawLegMethod = String(item.method || "").trim()
    const rawLegLower = rawLegMethod.toLowerCase()
    const mpMethodId = String(item.mpPaymentMethodId || "").trim().toLowerCase()
    const mpTypeId = String(item.paymentTypeId || "").trim().toLowerCase()
    const isGenericLeg =
      !rawLegLower ||
      rawLegLower === "mercado pago" ||
      rawLegLower === "mercadopago" ||
      rawLegLower === "online" ||
      rawLegLower === "outros"
    let method = isGenericLeg && isOrderMethodSpecific
      ? String(order.payment_method)
      : (rawLegMethod || order.payment_method || "Outros")
    if (mpMethodId === "pix") {
      method = "Pix"
    } else if (mpTypeId === "debit_card") {
      method = "Cartão de Débito"
    } else if (mpTypeId === "ticket" || mpMethodId === "bolbradesco" || mpMethodId === "pec") {
      method = "Boleto"
    } else if (mpTypeId === "account_money" || mpMethodId === "account_money") {
      method = "Saldo Mercado Pago"
    } else if (mpTypeId === "digital_currency" || mpMethodId === "mercado_credito") {
      method = "Mercado Crédito"
    } else if (mpTypeId === "credit_card" && isGenericLeg) {
      method = "Cartão de Crédito"
    }
    const installments = Math.max(1, Number(item.installmentNumber || item.installments || 1))
    const isStoreCredit = isStoreCreditMethod(method)

    legs.push({
      method,
      amount: amt,
      installments,
      isStoreCredit,
    })
  }

  // Se foi usado crédito de loja (store_credit_amount) e ainda não está nas pernas do breakdown
  const hasStoreCreditLeg = legs.some((l) => l.isStoreCredit)
  if (storeCredit > 0.009 && !hasStoreCreditLeg) {
    legs.push({
      method: "Crédito de Loja",
      amount: storeCredit,
      installments: 1,
      isStoreCredit: true,
    })
  }

  // Se não houver pernas e houver total no pedido, sintetiza 1 perna padrão
  if (legs.length === 0 && totalAmount > 0) {
    legs.push({
      method: order.payment_method || "Mercado Pago",
      amount: totalAmount,
      installments: 1,
      isStoreCredit: false,
    })
  }

  const parcelas: TinyOrderParcela[] = []
  let totalAllocated = 0

  for (const leg of legs) {
    const mapped = mapPaymentMethodToTiny(leg.method)
    const N = Math.max(1, leg.installments)
    const baseVal = Math.floor((leg.amount / N) * 100) / 100
    const remainder = Number((leg.amount - baseVal * N).toFixed(2))

    for (let k = 0; k < N; k++) {
      const parcVal = Number((k === 0 ? baseVal + remainder : baseVal).toFixed(2))
      if (parcVal <= 0.009) continue

      // Para cartão parcelado (N > 1), primeira parcela em 30 dias se a prazo, ou imediata se à vista
      const days = leg.installments > 1 ? (k + 1) * 30 : 0
      const parcDate = formatTinyDate(addDays(baseDate, days))

      let obs = ""
      if (leg.isStoreCredit) {
        obs = "Crédito de Loja / Carteira"
      } else if (leg.installments > 1) {
        obs = `Parcela ${k + 1}/${N} - ${mapped.meio}`
      } else {
        obs = mapped.meio
      }

      parcelas.push({
        parcela: {
          dias: days,
          data: parcDate,
          valor: parcVal,
          forma_pagamento: mapped.forma,
          meio_pagamento: mapped.meio,
          obs,
        },
      })
      totalAllocated = Number((totalAllocated + parcVal).toFixed(2))
    }
  }

  // Se o pedido tiver saldo não coberto pelas pernas (ex: venda com entrada e saldo pendente a receber)
  const unallocated = Number((totalAmount - totalAllocated).toFixed(2))
  if (unallocated > 0.009) {
    parcelas.push({
      parcela: {
        dias: 30,
        data: formatTinyDate(addDays(baseDate, 30)),
        valor: unallocated,
        forma_pagamento: "crediario",
        meio_pagamento: "A Receber",
        obs: "Saldo a Receber",
      },
    })
    totalAllocated = Number((totalAllocated + unallocated).toFixed(2))
  }

  // Determina forma de pagamento de topo e condição
  const distinctMethods = new Set(legs.map((l) => l.method.toLowerCase()))
  const isMultiple = distinctMethods.size > 1 || (storeCredit > 0 && legs.length > 1) || unallocated > 0.009

  let topForma: string
  let topMeio: string | undefined
  let condicao: string

  if (isMultiple) {
    topForma = "multiplas"
    topMeio = "Múltiplos Meios"
    if (unallocated > 0.009) {
      condicao = "Entrada + Saldo Pendente"
    } else {
      condicao = "Múltiplas Formas"
    }
  } else if (legs.length === 1) {
    const single = legs[0]
    const mapped = mapPaymentMethodToTiny(single.method)
    topForma = mapped.forma
    topMeio = mapped.meio
    condicao = single.installments > 1 ? `${single.installments}x` : "À vista"
  } else {
    topForma = "outros"
    topMeio = order.payment_method || "Outros"
    condicao = "À vista"
  }

  let obsExtra = ""
  if (order.exchange_return_request_id) {
    obsExtra = ` [Troca ref. Devolução #${order.exchange_return_request_id}]`
  }

  return {
    forma_pagamento: topForma,
    meio_pagamento: topMeio,
    condicao_pagamento: condicao,
    parcelas: parcelas.length > 0 ? parcelas : undefined,
    obsExtra,
  }
}

/**
 * Exporta um pedido pago da Dudit para o Tiny ERP
 */
export async function exportDuditOrderToTiny(orderId: string): Promise<{
  success: boolean
  tinyOrderId?: string | number
  tinyOrderNumber?: string | number
  error?: string
}> {
  const supabase = createAdminClient()

  // Busca dados completos do pedido
  const { data: order, error: orderErr } = await supabase
    .from("orders")
    .select(`
      id,
      order_number,
      total_amount,
      paid_amount,
      situation,
      delivery_status,
      inventory_deducted,
      delivery_fee,
      additional_costs,
      payment_method_extra_amount,
      delivery_type,
      delivery_breakdown,
      delivery_address,
      payment_method,
      payment_provider,
      payment_breakdown,
      store_credit_amount,
      discount_amount,
      discount_value,
      discount_type,
      manual_discount_amount,
      campaign_discount_amount,
      item_discount_amount,
      payment_method_discount_amount,
      exchange_return_request_id,
      created_at,
      partner_id,
      customer_id,
      buyer_id,
      customer_name,
      notes,
      external_order_id,
      external_order_number,
      external_provider,
      external_sync_status,
      order_items (
        id,
        product_id,
        variant_id,
        product_name,
        product_price,
        quantity,
        subtotal,
        products (
          id,
          name,
          sku,
          external_id,
          external_provider,
          product_type
        ),
        product_variants (
          id,
          sku,
          variant_name
        )
      ),
      order_shipments (
        id,
        status,
        kind,
        carrier,
        service_name,
        service_code,
        price,
        tracking_number,
        tracking_url
      )
    `)
    .eq("id", orderId)
    .single()

  if (orderErr || !order) {
    console.error("[TINY] Erro ao buscar pedido para exportação:", orderErr)
    return { success: false, error: orderErr?.message || "Pedido não encontrado" }
  }

  // Se já foi exportado com sucesso para o Tiny (seja na coluna da order ou no audit_logs quando Bling também está conectado), não duplica
  if (
    order.external_sync_status === "synced" &&
    order.external_order_id &&
    (!order.external_provider || order.external_provider === TINY_PROVIDER)
  ) {
    return {
      success: true,
      tinyOrderId: order.external_order_id,
      tinyOrderNumber: order.external_order_number,
    }
  }

  try {
    const { data: priorTinyLog } = await supabase
      .from("audit_logs")
      .select("metadata")
      .eq("entity_type", "order")
      .eq("entity_id", orderId)
      .eq("action_type", "tiny_order_exported")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
    const priorMeta = (priorTinyLog as any)?.metadata
    if (priorMeta?.tinyOrderId) {
      return {
        success: true,
        tinyOrderId: priorMeta.tinyOrderId,
        tinyOrderNumber: priorMeta.tinyOrderNumber,
      }
    }
  } catch { }

  const integration = await findTinyIntegration(supabase, order.partner_id)
  if (!integration || integration.status !== "connected") {
    // Integração não configurada para este parceiro - ignora
    return { success: false, error: "Tiny ERP não conectado para esta loja." }
  }

  const config = (integration.config as TinyIntegrationConfig) || {}
  if (config.auto_export_orders === false) {
    return { success: false, error: "Exportação automática desativada nas configurações." }
  }

  try {
    const client = await getValidTinyClient(order.partner_id)

    // Resolve dados fiscais do comprador
    const buyerFiscal = await resolveOrderBuyerFiscal(supabase, {
      partner_id: order.partner_id,
      customer_id: order.customer_id,
      buyer_id: order.buyer_id,
      customer_name: order.customer_name,
    })

    const customerName = buyerFiscal.name || order.customer_name || "Cliente Dudit"
    let customerDocument = buyerFiscal.document?.replace(/\D/g, "") || undefined

    // Resolve dados de contato e endereço estruturado do cliente
    const targetCustomerId = buyerFiscal.customerId || order.customer_id
    let customerPhone: string | undefined
    let customerEmail: string | undefined
    let linkedUserId: string | null = order.buyer_id || null
    let addressData: {
      street?: string | null
      number?: string | null
      complement?: string | null
      neighborhood?: string | null
      city?: string | null
      state?: string | null
      zip_code?: string | null
    } | null = null

    if (targetCustomerId) {
      const [{ data: custRow }, { data: addrRow }] = await Promise.all([
        supabase
          .from("customers")
          .select("email, phone, phone_fixed, cpf, cnpj, user_id, marketplace_user_id")
          .eq("id", targetCustomerId)
          .maybeSingle(),
        supabase
          .from("addresses")
          .select("street, number, complement, neighborhood, city, state, zip_code")
          .eq("customer_id", targetCustomerId)
          .order("is_default", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ])

      customerPhone = custRow?.phone || custRow?.phone_fixed || undefined
      customerEmail = custRow?.email || undefined
      linkedUserId = custRow?.user_id || custRow?.marketplace_user_id || linkedUserId
      if (addrRow) {
        addressData = addrRow
      }

      if (!customerDocument) {
        if (custRow?.cnpj) {
          const cleanCnpj = String(custRow.cnpj).replace(/\D/g, "")
          if (cleanCnpj) customerDocument = cleanCnpj
        }
        if (!customerDocument && custRow?.cpf) {
          try {
            const { decryptCpfIfEncrypted } = await import("@/lib/crypto")
            const decrypted = await decryptCpfIfEncrypted(custRow.cpf)
            const cleanCpf = String(decrypted || "").replace(/\D/g, "")
            if (cleanCpf) customerDocument = cleanCpf
          } catch { }
        }
      }
    }

    if (!addressData && linkedUserId) {
      const { data: userAddr } = await supabase
        .from("addresses")
        .select("street, number, complement, neighborhood, city, state, zip_code")
        .eq("user_id", linkedUserId)
        .order("is_default", { ascending: false })
        .limit(1)
        .maybeSingle()
      if (userAddr) {
        addressData = userAddr
      }
    }

    const isPj = buyerFiscal.personType === "pj" || (customerDocument && customerDocument.length === 14)

    const rawDeliveryAddress = String(order.delivery_address || "").trim()
    const parsedDelivery = parseDeliveryAddressString(rawDeliveryAddress)
    const cepMatch = rawDeliveryAddress.match(/\b\d{5}-?\d{3}\b/)
    const extractedCep = cepMatch ? cepMatch[0].replace(/\D/g, "") : undefined

    // Endereço cadastral do cliente (prioriza addresses; fallback para endereço de entrega)
    const clientStreet = addressData?.street || parsedDelivery?.street || rawDeliveryAddress || undefined
    const clientNumber = addressData?.number || parsedDelivery?.number || undefined
    const clientComplement = addressData?.complement || parsedDelivery?.complement || undefined
    const clientNeighborhood = addressData?.neighborhood || parsedDelivery?.neighborhood || undefined
    const clientCity = addressData?.city || parsedDelivery?.city || undefined
    const clientUf = addressData?.state || parsedDelivery?.state || undefined
    const clientCep = addressData?.zip_code?.replace(/\D/g, "") || parsedDelivery?.zipCode?.replace(/\D/g, "") || extractedCep || undefined

    // Endereço de ENTREGA do pedido (sempre prioriza order.delivery_address, mesmo quando diferente do cadastro do cliente)
    const deliveryStreet = parsedDelivery?.street || rawDeliveryAddress || addressData?.street || undefined
    const deliveryNumber = parsedDelivery?.number || (!parsedDelivery?.street ? addressData?.number : undefined) || undefined
    const deliveryComplement = parsedDelivery?.complement || (!parsedDelivery?.street ? addressData?.complement : undefined) || undefined
    const deliveryNeighborhood = parsedDelivery?.neighborhood || (!parsedDelivery?.street ? addressData?.neighborhood : undefined) || undefined
    const deliveryCity = parsedDelivery?.city || addressData?.city || undefined
    const deliveryUf = parsedDelivery?.state || addressData?.state || undefined
    const deliveryCep = parsedDelivery?.zipCode?.replace(/\D/g, "") || extractedCep || addressData?.zip_code?.replace(/\D/g, "") || undefined

    // Resolve dados de frete e transporte
    const deliveryFee = Number(order.delivery_fee || 0)
    const isPickup = String(order.delivery_type || "").toLowerCase() === "pickup"
    const activeShipment = Array.isArray(order.order_shipments)
      ? order.order_shipments.find((s: any) => s.kind !== "return")
      : null

    const breakdown = (order.delivery_breakdown as Record<string, any> | null) || null
    const isCarrier = Boolean(
      activeShipment?.carrier ||
      breakdown?.source === "superfrete" ||
      breakdown?.companyName ||
      breakdown?.carrier
    )

    // Nome da transportadora / modalidade real:
    // - Retirada (pickup) -> forma_envio: "X", frete_por_conta: "S"
    // - Delivery próprio / motoboy -> forma_envio: "E" (Customizado), frete_por_conta: "3" (Transporte Próprio por conta do Remetente - padrão SEFAZ/Tiny)
    // - Transportadora (Correios, Jadlog, etc.) -> forma_envio: "C" | "J" | "T", frete_por_conta: "R"
    let carrierName: string | undefined = undefined
    let formaFrete: string | undefined = undefined
    let formaEnvio: string | undefined = undefined
    let fretePorConta: "R" | "D" | "T" | "3" | "4" | "S" = "S"

    if (isPickup) {
      formaEnvio = "X"
      fretePorConta = "S"
      carrierName = "Retirada na Loja"
    } else if (!isCarrier) {
      // Delivery / Entrega própria da loja (motoboy)
      // Na API v2 do Tiny, códigos válidos de forma_envio são: C (Correios), T (Transportadora), J (Jadlog), X/R (Retirada).
      // Usar "T" com forma_frete "Delivery / Entrega Própria" garante que o campo Forma de Envio seja salvo e exibido no Tiny.
      formaEnvio = "T"
      fretePorConta = "3"
      formaFrete = "Delivery / Entrega Própria"
      carrierName = "Entrega Própria (Delivery)"
    } else {
      fretePorConta = deliveryFee > 0 ? "R" : "S"
      carrierName =
        breakdown?.companyName ||
        activeShipment?.carrier ||
        breakdown?.carrier ||
        undefined

      formaFrete =
        activeShipment?.service_name ||
        breakdown?.serviceName ||
        breakdown?.service_name ||
        undefined

      const lowerCarrier = `${carrierName || ""} ${formaFrete || ""}`.toLowerCase()
      if (lowerCarrier.includes("correios") || lowerCarrier.includes("sedex") || lowerCarrier.includes("pac") || lowerCarrier.includes("mini envios")) {
        formaEnvio = "C" // Correios
        if (!carrierName || carrierName.toLowerCase() === "superfrete") carrierName = "Correios"
      } else if (lowerCarrier.includes("jadlog") || lowerCarrier.includes(".package") || lowerCarrier.includes(".com")) {
        formaEnvio = "J" // Jadlog
        if (!carrierName || carrierName.toLowerCase() === "superfrete") carrierName = "Jadlog"
      } else {
        formaEnvio = "T" // Transportadora
      }
    }

    const trackingCode = activeShipment?.tracking_number || undefined
    const trackingUrl = activeShipment?.tracking_url || undefined

    // Monta itens do pedido para o Tiny de forma SEQUENCIAL (evita rate-limit da API v2 do Tiny
    // quando o pedido possui múltiplas variações) com vínculo exato de SKU / id_produto por variação.
    const parentDetailCache = new Map<string, any>()
    const items: Array<{
      item: {
        id_produto?: number
        codigo?: string
        descricao: string
        quantidade: number
        valor_unitario: number
        unidade: string
      }
    }> = []

    for (const it of (order.order_items || []) as any[]) {
      const prod = it.products
      let variant = it.product_variants

      // Se o pedido veio com variant_id mas o join não trouxe o objeto, busca diretamente
      if (!variant && it.variant_id) {
        const { data: directVar } = await supabase
          .from("product_variants")
          .select("id, sku, variant_name")
          .eq("id", it.variant_id)
          .maybeSingle()
        if (directVar) variant = directVar
      }

      let itemCodigo: string | undefined = variant?.sku?.trim() || prod?.sku?.trim() || undefined
      let itemDescricao: string = it.product_name
      let idProduto: number | undefined = undefined

      if (variant?.sku) {
        itemCodigo = String(variant.sku).trim()
        if (variant.variant_name && !it.product_name.includes(variant.variant_name)) {
          itemDescricao = `${it.product_name} - ${variant.variant_name}`
        }
      } else if (!variant && !it.variant_id && prod?.external_id && (!prod.external_provider || prod.external_provider === TINY_PROVIDER)) {
        idProduto = Number(prod.external_id) || undefined
      }

      // IMPORTANTE: só tenta fallback para variantes do produto quando NÃO há variação definida no item!
      // Antes o código entrava aqui mesmo com `variant` preenchido quando `prod.product_type === "V"`,
      // sobrescrevendo todas as variações (ex: G) com a primeira variação (ex: M).
      if (!variant && !it.variant_id && prod && (prod.product_type === "V" || !itemCodigo)) {
        const { data: prodVariants } = await supabase
          .from("product_variants")
          .select("sku, variant_name, variant_value")
          .eq("product_id", prod.id)

        if (prodVariants && prodVariants.length > 0) {
          const itemDescLower = String(itemDescricao || "").toLowerCase()
          const matchedByDesc = prodVariants.find((v: any) => {
            const vName = String(v.variant_name || "").trim().toLowerCase()
            const vVal = String(v.variant_value || "").trim().toLowerCase()
            return (vName && itemDescLower.includes(vName)) || (vVal && itemDescLower.includes(vVal))
          })
          const chosen = matchedByDesc || prodVariants[0]
          if (chosen?.sku) {
            itemCodigo = String(chosen.sku).trim()
            if (chosen.variant_name && !itemDescricao.includes(chosen.variant_name)) {
              itemDescricao = `${itemDescricao} - ${chosen.variant_name}`
            }
          }
        }
      }

      // Para variações (ou quando não temos idProduto do Tiny), resolve o id_produto exato no Tiny pelo SKU
      if (!idProduto && itemCodigo) {
        const skuNorm = itemCodigo.trim().toLowerCase()
        try {
          const search = await client.searchProducts({ pesquisa: itemCodigo })
          const found = (search.produtos || []).find(
            (p: any) => String(p?.produto?.codigo || "").trim().toLowerCase() === skuNorm
          )
          if (found?.produto?.id) {
            idProduto = Number(found.produto.id) || undefined
          }
        } catch { }

        // Fallback determinístico para variações: consulta as variações do produto pai no Tiny (em cache)
        // e encontra a variação exata pelo SKU (`codigo`) ou pela grade (`variant_name`)
        if (!idProduto && (variant || it.variant_id) && prod?.external_id && (!prod.external_provider || prod.external_provider === TINY_PROVIDER)) {
          try {
            const parentExtId = String(prod.external_id)
            let parentDetail = parentDetailCache.get(parentExtId)
            if (parentDetail === undefined) {
              parentDetail = await client.getProduct(parentExtId)
              parentDetailCache.set(parentExtId, parentDetail)
            }
            const tinyVars = Array.isArray((parentDetail as any)?.variacoes) ? (parentDetail as any).variacoes : []
            const varNameNorm = String(variant?.variant_name || "").trim().toLowerCase()
            const matchedVar = tinyVars.find((vObj: any) => {
              const v = vObj?.variacao
              if (!v) return false
              const vCode = String(v.codigo || "").trim().toLowerCase()
              if (vCode && vCode === skuNorm) return true
              if (varNameNorm && v.grade) {
                const gradeStr = Object.values(v.grade).filter(Boolean).join(" / ").trim().toLowerCase()
                if (gradeStr === varNameNorm) return true
              }
              return false
            })
            if (matchedVar?.variacao?.id) {
              idProduto = Number(matchedVar.variacao.id) || undefined
            }
          } catch { }
        }
      }

      items.push({
        item: {
          id_produto: idProduto,
          codigo: itemCodigo,
          descricao: itemDescricao,
          quantidade: Number(it.quantity || 1),
          valor_unitario: Number(it.product_price || 0),
          unidade: "UN",
        },
      })
    }

    const paymentInfo = buildTinyOrderPayments(order)

    const itemsTotal = items.reduce(
      (sum, it) => sum + Number(it.item.quantidade || 0) * Number(it.item.valor_unitario || 0),
      0
    )
    const orderTotal = Number(order.total_amount || 0)

    const explicitDiscount = Math.max(
      0,
      Number(order.discount_amount || (order as any).coupon_discount_amount || 0) +
      Number(order.manual_discount_amount || 0) +
      Number((order as any).campaign_discount_amount || 0) +
      Number(order.payment_method_discount_amount || 0)
    )

    // Fallback: se o pedido tiver desconto via discount_value ou diferença entre (itens + frete) e total_pedido
    const explicitExtra = Math.max(
      0,
      Number((order as any).additional_costs || 0) +
      Number((order as any).payment_method_extra_amount || 0)
    )
    const impliedDiscount = Math.max(0, Number((itemsTotal + deliveryFee + explicitExtra - orderTotal).toFixed(2)))
    const totalDiscount = explicitDiscount > 0.009 ? explicitDiscount : impliedDiscount
    const impliedExtra = Math.max(0, Number((orderTotal + totalDiscount - itemsTotal - deliveryFee).toFixed(2)))
    const totalOutrasDespesas = Math.max(explicitExtra, impliedExtra)

    const payload: TinyOrderPayload = {
      pedido: {
        cliente: {
          nome: customerName,
          tipo_pessoa: isPj ? ("J" as const) : ("F" as const),
          cpf_cnpj: customerDocument,
          email: customerEmail,
          fone: customerPhone,
          endereco: clientStreet,
          numero: clientNumber,
          complemento: clientComplement,
          bairro: clientNeighborhood,
          cidade: clientCity,
          uf: clientUf,
          cep: clientCep,
        },
        endereco_entrega: !isPickup && deliveryStreet
          ? {
            nome_destinatario: customerName,
            tipo_pessoa: isPj ? ("J" as const) : ("F" as const),
            cpf_cnpj: customerDocument,
            endereco: deliveryStreet,
            numero: deliveryNumber,
            complemento: deliveryComplement,
            bairro: deliveryNeighborhood,
            cidade: deliveryCity,
            uf: deliveryUf,
            cep: deliveryCep,
            fone: customerPhone,
          }
          : undefined,
        itens: items,
        total_pedido: orderTotal,
        valor_desconto: totalDiscount > 0.009 ? Number(totalDiscount.toFixed(2)) : undefined,
        outras_despesas: totalOutrasDespesas > 0.009 ? Number(totalOutrasDespesas.toFixed(2)) : undefined,
        valor_frete: deliveryFee > 0 ? deliveryFee : undefined,
        forma_envio: formaEnvio,
        forma_frete: formaFrete,
        nome_transportador: carrierName,
        frete_por_conta: fretePorConta,
        codigo_rastreamento: trackingCode,
        url_rastreamento: trackingUrl,
        forma_pagamento: paymentInfo.forma_pagamento,
        meio_pagamento: paymentInfo.meio_pagamento,
        condicao_pagamento: paymentInfo.condicao_pagamento,
        parcelas: paymentInfo.parcelas,
        numero_ordem_compra: order.order_number || String(order.id),
        obs: `Pedido Dudit Marketplace #${order.order_number || order.id}. ${order.notes || ""}${paymentInfo.obsExtra || ""}`.trim(),
      },
    }

    const deliveryStatus = String((order as any).delivery_status || "").toLowerCase()
    const isDeliveredOrDeducted =
      deliveryStatus === "delivered" ||
      deliveryStatus === "sent" ||
      Boolean((order as any).inventory_deducted)
    const isPaid = String(order.situation || "").toLowerCase() === "paid" || Number(order.paid_amount || 0) >= Number(order.total_amount || 0)

    // Snapshot do estoque físico na Dudit ANTES de chamar o Tiny (evita race condition com webhook)
    const preOrderStockSnapshots = new Map<string, number>()
    if (isDeliveredOrDeducted) {
      for (const it of (order.order_items || []) as any[]) {
        if (!it.product_id) continue
        const key = it.variant_id ? `variant:${it.variant_id}` : `product:${it.product_id}`
        if (preOrderStockSnapshots.has(key)) continue
        try {
          if (it.variant_id) {
            const { data: vRow } = await supabase
              .from("product_variants")
              .select("stock_quantity")
              .eq("id", it.variant_id)
              .maybeSingle()
            if (vRow) preOrderStockSnapshots.set(key, Math.max(0, Number(vRow.stock_quantity || 0)))
          } else {
            const { data: pRow } = await supabase
              .from("products")
              .select("stock_quantity")
              .eq("id", it.product_id)
              .maybeSingle()
            if (pRow) preOrderStockSnapshots.set(key, Math.max(0, Number(pRow.stock_quantity || 0)))
          }
        } catch { }
      }
    }

    const tinyRes = await client.createOrder(payload)

    // Se o pedido já saiu entregue/enviado (ou PDV com baixa física imediata), lança o estoque do pedido
    // via `pedido.lancar.estoque.php` (que efetiva a baixa física E libera o saldoReservado no Tiny)
    // e atualiza a situação para enviado/entregue. Se o lançamento por pedido falhar, faz fallback via balanço.
    // Caso contrário, se já estiver pago, aprova o pedido no Tiny para manter a reserva de estoque.
    if (tinyRes.id) {
      if (isDeliveredOrDeducted) {
        const tinySit = deliveryStatus === "sent" ? "enviado" : "entregue"
        let orderStockLaunched = false

        if (config.sync_stock !== false) {
          try {
            const launchRes = await client.launchOrderStock(tinyRes.id)
            orderStockLaunched = Boolean(launchRes.launched)
          } catch (launchErr: any) {
            console.warn(`[TINY] Aviso ao lançar estoque do pedido ${tinyRes.id} via pedido.lancar.estoque.php:`, launchErr?.message)
          }
        }

        try {
          await client.updateOrderStatus(tinyRes.id, tinySit)
        } catch (statusErr: any) {
          console.warn(`[TINY] Aviso ao marcar pedido ${tinyRes.id} como ${tinySit} no Tiny:`, statusErr?.message)
        }

        // Fallback: se não foi possível lançar o estoque diretamente no pedido, garante a baixa física via balanço
        if (!orderStockLaunched && config.sync_stock !== false) {
          const syncedKeys = new Set<string>()
          for (const it of (order.order_items || []) as any[]) {
            if (!it.product_id) continue
            const key = it.variant_id ? `variant:${it.variant_id}` : `product:${it.product_id}`
            if (syncedKeys.has(key)) continue
            syncedKeys.add(key)
            try {
              let newStock = preOrderStockSnapshots.get(key)
              if (newStock === undefined) {
                if (it.variant_id) {
                  const { data: vRow } = await supabase
                    .from("product_variants")
                    .select("stock_quantity")
                    .eq("id", it.variant_id)
                    .maybeSingle()
                  newStock = Number(vRow?.stock_quantity || 0)
                } else {
                  const { data: pRow } = await supabase
                    .from("products")
                    .select("stock_quantity")
                    .eq("id", it.product_id)
                    .maybeSingle()
                  newStock = Number(pRow?.stock_quantity || 0)
                }
              }
              await syncDuditStockToTiny({
                partnerId: order.partner_id,
                productId: it.product_id,
                variantId: it.variant_id || undefined,
                newStock,
                reason: `Baixa venda Dudit #${order.order_number || order.id}`,
              })
            } catch (stockErr: any) {
              console.warn(`[TINY] Aviso ao baixar estoque físico do item ${it.product_id} no Tiny:`, stockErr?.message)
            }
          }
        }
      } else if (isPaid) {
        try {
          await client.updateOrderStatus(tinyRes.id, "aprovado")
        } catch (statusErr: any) {
          console.warn(`[TINY] Aviso ao aprovar pedido ${tinyRes.id} no Tiny:`, statusErr?.message)
        }
      }
    }

    // Atualiza pedido na Dudit com as referências do Tiny
    await supabase
      .from("orders")
      .update({
        external_order_id: String(tinyRes.id),
        external_order_number: String(tinyRes.numero),
        external_provider: TINY_PROVIDER,
        external_sync_status: "synced",
        external_sync_error: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", orderId)

    // Registra na timeline de auditoria
    await logAuditEvent({
      partnerId: order.partner_id,
      actorUserId: null,
      entityType: "order",
      entityId: orderId,
      actionType: "tiny_order_exported",
      changeLines: [`Pedido exportado para o Tiny ERP (Nº ${tinyRes.numero || tinyRes.id})`],
      source: "system",
      metadata: {
        tinyOrderId: tinyRes.id,
        tinyOrderNumber: tinyRes.numero,
      },
    })

    return {
      success: true,
      tinyOrderId: tinyRes.id,
      tinyOrderNumber: tinyRes.numero,
    }
  } catch (err: any) {
    captureError(err, {
      module: "integrations",
      action: "exportDuditOrderToTiny",
      entityId: orderId,
      metadata: { provider: "tiny" },
    })

    // Salva status de erro no pedido
    await supabase
      .from("orders")
      .update({
        external_provider: TINY_PROVIDER,
        external_sync_status: "error",
        external_sync_error: err?.message || "Falha ao exportar pedido para o Tiny ERP",
        updated_at: new Date().toISOString(),
      })
      .eq("id", orderId)

    return {
      success: false,
      error: err?.message || "Erro ao exportar pedido para o Tiny ERP",
    }
  }
}

/**
 * Atualiza a situação de um pedido existente no Tiny ERP (ex: cancelado, aprovado, enviado, entregue).
 * Quando a situação avança para enviado/entregue, lança o estoque do pedido (`pedido.lancar.estoque.php`)
 * para efetivar a baixa física e liberar o saldoReservado no Tiny.
 * Quando cancelado, estorna eventual estoque lançado (`pedido.estornar.estoque.php`) antes de cancelar.
 */
export async function updateTinyOrderStatus(params: {
  orderId: string
  situacao: "aberto" | "aprovado" | "cancelado" | "enviado" | "entregue"
  externalOrderId?: string | number | null
}): Promise<{ success: boolean; stockLaunched?: boolean; stockReversed?: boolean; error?: string }> {
  const { orderId, situacao } = params
  const supabase = createAdminClient()

  const { data: order, error: orderErr } = await supabase
    .from("orders")
    .select("id, partner_id, external_order_id, external_provider, external_sync_status")
    .eq("id", orderId)
    .single()

  if (orderErr || !order) {
    console.error("[TINY] Erro ao buscar pedido para atualizar situação:", orderErr)
    return { success: false, error: orderErr?.message || "Pedido não encontrado" }
  }

  let tinyOrderId: string | null = params.externalOrderId
    ? String(params.externalOrderId)
    : order.external_provider === TINY_PROVIDER && order.external_order_id
      ? String(order.external_order_id)
      : null

  // Fallback multi-ERP: quando Bling e Tiny estão conectados juntos, Bling pode ter sobrescrito
  // orders.external_provider/external_order_id; recupera o tinyOrderId salvo no audit_logs.
  if (!tinyOrderId) {
    try {
      const { data: logRow } = await supabase
        .from("audit_logs")
        .select("metadata")
        .eq("entity_type", "order")
        .eq("entity_id", orderId)
        .eq("action_type", "tiny_order_exported")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle()
      const metaId = (logRow as any)?.metadata?.tinyOrderId
      if (metaId) tinyOrderId = String(metaId)
    } catch { }
  }

  if (!tinyOrderId) {
    return { success: true }
  }

  try {
    const integration = await findTinyIntegration(supabase, order.partner_id)
    const syncStockEnabled = (integration?.config as TinyIntegrationConfig | undefined)?.sync_stock !== false
    const client = await getValidTinyClient(order.partner_id)

    let stockLaunched = false
    let stockReversed = false

    if (syncStockEnabled && (situacao === "enviado" || situacao === "entregue")) {
      try {
        const launchRes = await client.launchOrderStock(tinyOrderId)
        stockLaunched = Boolean(launchRes.launched)
      } catch (launchErr: any) {
        console.warn(`[TINY] Aviso ao lançar estoque do pedido ${tinyOrderId} no Tiny:`, launchErr?.message)
      }
    } else if (syncStockEnabled && situacao === "cancelado") {
      try {
        const revRes = await client.reverseOrderStock(tinyOrderId)
        stockReversed = Boolean(revRes.reversed)
      } catch (revErr: any) {
        console.warn(`[TINY] Aviso ao estornar estoque do pedido ${tinyOrderId} no Tiny:`, revErr?.message)
      }
    }

    await client.updateOrderStatus(tinyOrderId, situacao)

    await logAuditEvent({
      partnerId: order.partner_id,
      actorUserId: null,
      entityType: "order",
      entityId: orderId,
      actionType: "tiny_order_status_updated",
      changeLines: [
        `Situação no Tiny ERP atualizada para: ${situacao}${stockLaunched ? " (estoque lançado e reserva liberada)" : stockReversed ? " (estoque estornado)" : ""}`,
      ],
      source: "system",
      metadata: {
        tinyOrderId,
        situacao,
        stockLaunched,
        stockReversed,
      },
    })

    return { success: true, stockLaunched, stockReversed }
  } catch (err: any) {
    captureError(err, {
      module: "integrations",
      action: "updateTinyOrderStatus",
      entityId: orderId,
      metadata: { provider: "tiny", situacao },
    })
    return {
      success: false,
      error: err?.message || "Erro ao atualizar situação do pedido no Tiny ERP",
    }
  }
}

/**
 * Sincroniza o código e link de rastreamento com o Tiny ERP se o pedido estiver integrado
 */
export async function syncOrderTrackingToTiny(params: {
  orderId: string
  trackingCode: string
  trackingUrl?: string | null
}): Promise<{ success: boolean; error?: string }> {
  const { orderId, trackingCode, trackingUrl } = params
  if (!trackingCode) return { success: true }

  const supabase = createAdminClient()
  const { data: order, error: orderErr } = await supabase
    .from("orders")
    .select("id, partner_id, external_order_id, external_provider")
    .eq("id", orderId)
    .single()

  if (orderErr || !order) {
    console.error("[TINY] Erro ao buscar pedido para sincronizar rastreamento:", orderErr)
    return { success: false, error: orderErr?.message || "Pedido não encontrado" }
  }

  if (order.external_provider !== TINY_PROVIDER || !order.external_order_id) {
    return { success: true }
  }

  try {
    const client = await getValidTinyClient(order.partner_id)
    await client.updateOrderTracking({
      id: order.external_order_id,
      codigoRastreamento: trackingCode,
      urlRastreamento: trackingUrl || undefined,
      enviarEmail: "N",
    })

    await logAuditEvent({
      partnerId: order.partner_id,
      actorUserId: null,
      entityType: "order",
      entityId: orderId,
      actionType: "tiny_order_tracking_updated",
      changeLines: [`Código de rastreio sincronizado no Tiny ERP: ${trackingCode}`],
      source: "system",
      metadata: {
        tinyOrderId: order.external_order_id,
        trackingCode,
        trackingUrl,
      },
    })

    return { success: true }
  } catch (err: any) {
    captureError(err, {
      module: "integrations",
      action: "syncOrderTrackingToTiny",
      entityId: orderId,
      metadata: { provider: "tiny", trackingCode },
    })
    return {
      success: false,
      error: err?.message || "Erro ao atualizar rastreamento no Tiny ERP",
    }
  }
}

/**
 * Envia atualização de estoque de um produto ou variante da Dudit para o Tiny ERP
 */
export async function syncDuditStockToTiny(params: {
  partnerId: string
  productId?: string
  variantId?: string
  sku?: string
  newStock: number
  reason?: string
}): Promise<{ success: boolean; error?: string }> {
  const { partnerId, productId, variantId, sku, newStock, reason } = params
  const supabase = createAdminClient()

  const integration = await findTinyIntegration(supabase, partnerId)
  if (!integration || integration.status !== "connected") {
    return { success: false, error: "Tiny ERP não conectado para esta loja." }
  }

  const config = (integration.config as TinyIntegrationConfig) || {}
  if (config.sync_stock === false) {
    return { success: false, error: "Sincronização de estoque desativada nas configurações." }
  }

  try {
    const client = await getValidTinyClient(partnerId)
    let targetTinyId: string | number | null = null

    // 1. Se tem variantId, resolve exclusivamente a variação pelo SKU no Tiny.
    // IMPORTANTE: nunca fazer fallback para o produto pai quando variantId é informado,
    // pois isso sobrescreveria o estoque do produto pai no Tiny com o saldo de uma única variação.
    if (variantId) {
      const { data: vRow } = await supabase
        .from("product_variants")
        .select("sku")
        .eq("id", variantId)
        .maybeSingle()

      const variantSku = vRow?.sku ? String(vRow.sku).trim() : (sku ? String(sku).trim() : null)
      if (variantSku) {
        try {
          const skuNorm = variantSku.toLowerCase()
          const search = await client.searchProducts({ pesquisa: variantSku })
          const found = (search.produtos || []).find(
            (p: any) => String(p?.produto?.codigo || "").trim().toLowerCase() === skuNorm
          )
          if (found?.produto?.id) {
            targetTinyId = found.produto.id
          }
        } catch { }
      }

      if (!targetTinyId) {
        return { success: false, error: "Variação correspondente não encontrada no Tiny ERP." }
      }
    } else {
      // 2. Se tem productId, tenta pelo external_id (apenas se for do Tiny) ou SKU do produto
      if (productId) {
        const { data: pRow } = await supabase
          .from("products")
          .select("external_id, external_provider, sku")
          .eq("id", productId)
          .maybeSingle()

        if (pRow?.external_id && (!pRow.external_provider || pRow.external_provider === TINY_PROVIDER)) {
          targetTinyId = pRow.external_id
        } else if (pRow?.sku) {
          try {
            const skuNorm = String(pRow.sku).trim().toLowerCase()
            const search = await client.searchProducts({ pesquisa: pRow.sku })
            const found = (search.produtos || []).find(
              (p: any) => String(p?.produto?.codigo || "").trim().toLowerCase() === skuNorm
            )
            if (found?.produto?.id) {
              targetTinyId = found.produto.id
            }
          } catch { }
        }
      }

      // 3. Fallback por SKU direto
      if (!targetTinyId && sku) {
        try {
          const skuNorm = String(sku).trim().toLowerCase()
          const search = await client.searchProducts({ pesquisa: sku })
          const found = (search.produtos || []).find(
            (p: any) => String(p?.produto?.codigo || "").trim().toLowerCase() === skuNorm
          )
          if (found?.produto?.id) {
            targetTinyId = found.produto.id
          }
        } catch { }
      }
    }

    if (!targetTinyId) {
      return { success: false, error: "Produto ou variação correspondente não encontrado no Tiny ERP." }
    }

    await client.updateProductStock(targetTinyId, newStock, {
      tipo: "B",
      deposito: config.default_deposit || undefined,
      observacoes: (reason || "Ajuste de estoque via Dudit").substring(0, 100),
    })

    return { success: true }
  } catch (err: any) {
    console.warn(`[TINY] Erro ao sincronizar estoque para parceiro ${partnerId}:`, err?.message)
    return { success: false, error: err?.message || "Erro ao atualizar estoque no Tiny ERP" }
  }
}

/**
 * Processa eventos de webhook enviados pelo Tiny ERP (estoque em tempo real, NF-e emitida, etc.)
 */
export async function processTinyWebhook(
  partnerId: string,
  rawPayload: any
): Promise<{ success: boolean; event: string; affectedCount: number; details?: any }> {
  const supabase = createAdminClient()
  let payload = rawPayload
  if (typeof payload === "string") {
    try {
      payload = JSON.parse(payload)
    } catch {
      return { success: false, event: "unknown", affectedCount: 0, details: "Invalid JSON" }
    }
  }

  // Desencapsula campos caso o Tiny envie em 'dados'
  const root = payload?.dados || payload
  const event = String(root?.evento || root?.event || root?.tipo || "").toLowerCase()
  let affectedCount = 0

  // ─── 1. Atualização de Estoque em Tempo Real ───
  if (
    event.includes("estoque") ||
    event === "atualizacao_estoque" ||
    Array.isArray(root?.produtos) ||
    root?.produto
  ) {
    // Respeita a preferência sync_stock da integração (quando explicitamente desativada)
    try {
      const integration = await findTinyIntegration(supabase, partnerId)
      if ((integration?.config as TinyIntegrationConfig | undefined)?.sync_stock === false) {
        return {
          success: true,
          event: "atualizacao_estoque",
          affectedCount: 0,
          details: "sync_stock_disabled",
        }
      }
    } catch { }

    const rawProducts = Array.isArray(root.produtos)
      ? root.produtos
      : root.produto
        ? [root.produto]
        : []

    for (const item of rawProducts) {
      const externalId = item.id ? String(item.id) : null
      const sku = item.sku || item.codigo ? String(item.sku || item.codigo).trim() : null
      const newStock = Math.max(
        0,
        Number(item.saldo ?? item.saldoFisico ?? item.saldo_fisico ?? item.estoqueAtual ?? item.quantidade ?? 0)
      )
      const rawReserved = item.saldoReservado ?? item.saldo_reservado
      const hasReserved = rawReserved !== undefined && rawReserved !== null
      const newReserved = hasReserved ? Math.max(0, Number(rawReserved)) : undefined

      if (!externalId && !sku) continue

      const skuNorm = sku ? sku.toLowerCase() : null
      const escapedSku = sku ? sku.replace(/[\\%_]/g, "\\$&") : null

      let matchedVariant = false

      // 1. Tenta atualizar em product_variants pelo SKU (case-insensitive exato)
      if (escapedSku && skuNorm) {
        const { data: rawMatchedVariants } = await supabase
          .from("product_variants")
          .select("id, product_id, sku, stock_quantity, products!inner(partner_id)")
          .ilike("sku", escapedSku)
          .eq("products.partner_id", partnerId)

        const matchedVariants = (rawMatchedVariants || []).filter(
          (v: any) => !v?.sku || String(v.sku).trim().toLowerCase() === skuNorm
        )

        if (matchedVariants.length > 0) {
          matchedVariant = true
          for (const variant of matchedVariants) {
            const varPatch: Record<string, any> = {
              stock_quantity: newStock,
              updated_at: new Date().toISOString(),
            }
            if (hasReserved && newReserved !== undefined) {
              varPatch.stock_reserved = newReserved
            }

            await supabase
              .from("product_variants")
              .update(varPatch)
              .eq("id", variant.id)

            // Recalcula o estoque total (e reservado, se enviado) do produto pai
            const { data: allVars } = await supabase
              .from("product_variants")
              .select("stock_quantity, stock_reserved")
              .eq("product_id", variant.product_id)

            const totalParentStock = (allVars || []).reduce(
              (acc: number, v: any) => acc + Math.max(0, Number(v.stock_quantity || 0)),
              0
            )
            const parentPatch: Record<string, any> = {
              stock_quantity: totalParentStock,
              last_external_sync_at: new Date().toISOString(),
            }
            if (hasReserved) {
              parentPatch.stock_reserved = (allVars || []).reduce(
                (acc: number, v: any) => acc + Math.max(0, Number(v.stock_reserved || 0)),
                0
              )
            }

            await supabase
              .from("products")
              .update(parentPatch)
              .eq("id", variant.product_id)

            try {
              const { invalidateProductCache } = await import("@/lib/cache/invalidation")
              await invalidateProductCache(variant.product_id, partnerId, "update", { silent: true })
            } catch { }

            affectedCount++
          }
        }
      }

      // 2. Se não era uma variação, busca e atualiza em products
      if (!matchedVariant) {
        const matchedMap = new Map<string, { id: string }>()

        if (externalId) {
          const { data: byExt } = await supabase
            .from("products")
            .select("id, external_provider")
            .eq("partner_id", partnerId)
            .is("deleted_at", null)
            .eq("external_id", externalId)

          for (const p of byExt || []) {
            if (!p.external_provider || p.external_provider === TINY_PROVIDER) {
              matchedMap.set(p.id, { id: p.id })
            }
          }
        }

        if (escapedSku && skuNorm) {
          const { data: bySku } = await supabase
            .from("products")
            .select("id, sku")
            .eq("partner_id", partnerId)
            .is("deleted_at", null)
            .ilike("sku", escapedSku)

          for (const p of bySku || []) {
            if (!p?.sku || String(p.sku).trim().toLowerCase() === skuNorm) {
              matchedMap.set(p.id, { id: p.id })
            }
          }
        }

        for (const prod of matchedMap.values()) {
          const prodPatch: Record<string, any> = {
            stock_quantity: newStock,
            last_external_sync_at: new Date().toISOString(),
          }
          if (hasReserved && newReserved !== undefined) {
            prodPatch.stock_reserved = newReserved
          }

          await supabase
            .from("products")
            .update(prodPatch)
            .eq("id", prod.id)

          try {
            const { invalidateProductCache } = await import("@/lib/cache/invalidation")
            await invalidateProductCache(prod.id, partnerId, "update", { silent: true })
          } catch { }

          affectedCount++
        }
      }
    }

    return {
      success: true,
      event: "atualizacao_estoque",
      affectedCount,
    }
  }

  // ─── 2. Envio de Nota Fiscal (NF-e) ───
  if (
    event.includes("nota_fiscal") ||
    event.includes("nfe") ||
    Array.isArray(root?.notas) ||
    root?.nota_fiscal ||
    root?.nota
  ) {
    const rawNotas = Array.isArray(root.notas)
      ? root.notas
      : root.nota_fiscal
        ? [root.nota_fiscal]
        : root.nota
          ? [root.nota]
          : []

    for (const nota of rawNotas) {
      const nfeNumber = String(nota.numero || "").trim()
      const nfeSeries = String(nota.serie || "1").trim()
      const nfeAccessKey = String(nota.chave_acesso || "").replace(/\D/g, "")
      const nfeIssuedAt = nota.data_emissao
        ? new Date(nota.data_emissao).toISOString()
        : new Date().toISOString()
      const danfeUrl = nota.danfe_url || nota.link_danfe || null
      const xmlUrl = nota.xml_url || nota.link_xml || null
      const pedidoId = nota.pedido_id ? String(nota.pedido_id) : null
      const pedidoNumero = nota.pedido_numero ? String(nota.pedido_numero).trim() : null

      if (!pedidoId && !pedidoNumero && !nfeAccessKey) continue

      let orderQuery = supabase
        .from("orders")
        .select("id, order_number, partner_id, nfe_number")
        .eq("partner_id", partnerId)

      if (pedidoId && pedidoNumero) {
        orderQuery = orderQuery.or(
          `external_order_id.eq.${pedidoId},external_order_number.eq.${pedidoNumero},order_number.eq.${pedidoNumero}`
        )
      } else if (pedidoId) {
        orderQuery = orderQuery.eq("external_order_id", pedidoId)
      } else if (pedidoNumero) {
        orderQuery = orderQuery.or(
          `external_order_number.eq.${pedidoNumero},order_number.eq.${pedidoNumero}`
        )
      }

      const { data: matchedOrders } = await orderQuery

      for (const order of matchedOrders || []) {
        // Atualiza campos fiscais no pedido
        await supabase
          .from("orders")
          .update({
            nfe_number: nfeNumber || order.nfe_number,
            nfe_series: nfeSeries || null,
            nfe_access_key: nfeAccessKey || null,
            nfe_issued_at: nfeIssuedAt,
            fiscal_document_type: "nfe",
            updated_at: new Date().toISOString(),
          })
          .eq("id", order.id)

        // Anexa DANFE (PDF) aos anexos do pedido (se fornecido)
        if (danfeUrl) {
          const danfeFileName = `DANFE-NF-${nfeNumber || "e"}.pdf`
          const { data: existingDanfe } = await supabase
            .from("order_attachments")
            .select("id")
            .eq("order_id", order.id)
            .or(`file_name.eq.${danfeFileName},file_key.eq.${danfeUrl}`)
            .maybeSingle()

          if (!existingDanfe) {
            let finalDanfeKey = danfeUrl
            let danfeSize: number | null = null

            // Baixa o PDF do Tiny e armazena com segurança no bucket privado dudit-private
            try {
              const res = await fetch(danfeUrl, { signal: AbortSignal.timeout(15000) })
              if (res.ok) {
                const arrayBuffer = await res.arrayBuffer()
                const buffer = Buffer.from(arrayBuffer)
                danfeSize = buffer.length
                const r2Key = `orders/attachments/${order.id}/${danfeFileName}`
                const { uploadBufferToR2 } = await import("@/lib/r2/server")
                await uploadBufferToR2({
                  buffer,
                  key: r2Key,
                  contentType: "application/pdf",
                })
                finalDanfeKey = r2Key
              }
            } catch (fetchErr) {
              console.warn("[tiny-integration] Não foi possível salvar DANFE no R2 (dudit-private), usando URL externa:", fetchErr)
            }

            await supabase.from("order_attachments").insert({
              order_id: order.id,
              file_name: danfeFileName,
              file_key: finalDanfeKey,
              file_type: "application/pdf",
              file_size: danfeSize,
            })
          }
        }

        // Anexa XML aos anexos do pedido (se fornecido)
        if (xmlUrl) {
          const xmlFileName = `NFE-${nfeNumber || "e"}.xml`
          const { data: existingXml } = await supabase
            .from("order_attachments")
            .select("id")
            .eq("order_id", order.id)
            .or(`file_name.eq.${xmlFileName},file_key.eq.${xmlUrl}`)
            .maybeSingle()

          if (!existingXml) {
            let finalXmlKey = xmlUrl
            let xmlSize: number | null = null

            // Baixa o XML do Tiny e armazena com segurança no bucket privado dudit-private
            try {
              const res = await fetch(xmlUrl, { signal: AbortSignal.timeout(15000) })
              if (res.ok) {
                const arrayBuffer = await res.arrayBuffer()
                const buffer = Buffer.from(arrayBuffer)
                xmlSize = buffer.length
                const r2Key = `orders/attachments/${order.id}/${xmlFileName}`
                const { uploadBufferToR2 } = await import("@/lib/r2/server")
                await uploadBufferToR2({
                  buffer,
                  key: r2Key,
                  contentType: "application/xml",
                })
                finalXmlKey = r2Key
              }
            } catch (fetchErr) {
              console.warn("[tiny-integration] Não foi possível salvar XML no R2 (dudit-private), usando URL externa:", fetchErr)
            }

            await supabase.from("order_attachments").insert({
              order_id: order.id,
              file_name: xmlFileName,
              file_key: finalXmlKey,
              file_type: "application/xml",
              file_size: xmlSize,
            })
          }
        }

        // Registra evento de auditoria
        await logAuditEvent({
          partnerId,
          actorUserId: null,
          entityType: "order",
          entityId: order.id,
          actionType: "tiny_nfe_received",
          changeLines: [
            `Nota Fiscal nº ${nfeNumber} emitida no Tiny ERP e vinculada ao pedido.`,
            nfeAccessKey ? `Chave: ${nfeAccessKey}` : "",
          ].filter(Boolean),
          source: "webhook",
          metadata: {
            nfeNumber,
            nfeSeries,
            nfeAccessKey,
            danfeUrl,
            xmlUrl,
          },
        })

        try {
          const { revalidateOrders } = await import("@/lib/utils/revalidation")
          await revalidateOrders(partnerId)
        } catch { }

        affectedCount++
      }
    }

    return {
      success: true,
      event: "envio_nota_fiscal",
      affectedCount,
    }
  }

  // ─── 3. Atualização de Situação de Pedido (ex: faturado, enviado, entregue) ───
  if (
    event.includes("situacao_pedido") ||
    event.includes("status_pedido") ||
    Array.isArray(root?.pedidos) ||
    root?.pedido
  ) {
    const rawOrders = Array.isArray(root.pedidos)
      ? root.pedidos
      : root.pedido
        ? [root.pedido]
        : []

    for (const p of rawOrders) {
      const pedidoId = p.id ? String(p.id) : null
      const pedidoNumero = p.numero ? String(p.numero).trim() : null
      const situacaoAtual = String(p.situacao_atual || p.situacao || "").toLowerCase()

      if (!pedidoId && !pedidoNumero) continue

      let orderQuery = supabase
        .from("orders")
        .select("id, order_number, partner_id, delivery_status, situation")
        .eq("partner_id", partnerId)

      if (pedidoId && pedidoNumero) {
        orderQuery = orderQuery.or(
          `external_order_id.eq.${pedidoId},external_order_number.eq.${pedidoNumero},order_number.eq.${pedidoNumero}`
        )
      } else if (pedidoId) {
        orderQuery = orderQuery.eq("external_order_id", pedidoId)
      } else if (pedidoNumero) {
        orderQuery = orderQuery.or(
          `external_order_number.eq.${pedidoNumero},order_number.eq.${pedidoNumero}`
        )
      }

      const { data: matchedOrders } = await orderQuery

      for (const order of matchedOrders || []) {
        const patch: Record<string, any> = { updated_at: new Date().toISOString() }

        // Se faturado com dados de nota fiscal
        if (p.nota_fiscal && (situacaoAtual === "faturado" || p.nota_fiscal.numero)) {
          patch.nfe_number = String(p.nota_fiscal.numero || "").trim()
          if (p.nota_fiscal.serie) patch.nfe_series = String(p.nota_fiscal.serie).trim()
          if (p.nota_fiscal.chave_acesso) {
            patch.nfe_access_key = String(p.nota_fiscal.chave_acesso).replace(/\D/g, "")
          }
          patch.fiscal_document_type = "nfe"
        }

        if (situacaoAtual === "enviado" || situacaoAtual === "pronto_envio") {
          patch.delivery_status = "sent"
        } else if (situacaoAtual === "entregue") {
          patch.delivery_status = "delivered"
        } else if (situacaoAtual === "cancelado" && order.situation !== "cancelled") {
          patch.situation = "cancelled"
        }

        if (Object.keys(patch).length > 1) {
          await supabase.from("orders").update(patch).eq("id", order.id)
          affectedCount++
        }
      }
    }

    return {
      success: true,
      event: "atualizacao_situacao_pedido",
      affectedCount,
    }
  }

  return {
    success: true,
    event: event || "unhandled",
    affectedCount: 0,
  }
}
