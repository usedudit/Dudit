/**
 * Script de Backfill Seguro de cpf_lookup_hash
 *
 * Cobre todas as tabelas com blind index de CPF:
 * - customers
 * - suppliers
 * - user_profiles
 *
 * Características:
 * - Execução em lotes (batch size: 50) paginada por id.
 * - Não carrega a base inteira em memória.
 * - Resumível: no modo padrão filtra `cpf IS NOT NULL AND cpf_lookup_hash IS NULL`.
 * - Com `--recompute`, recalcula todos os registros com CPF usando a `CPF_LOOKUP_SECRET` atual.
 * - Tratamento seguro de exceções linha a linha.
 *
 * Uso:
 *   npx tsx scripts/backfill-customer-cpf-hash.ts
 *   npx tsx scripts/backfill-customer-cpf-hash.ts --recompute
 */

import { createClient } from "@supabase/supabase-js"
import { createHmac } from "crypto"
import path from "path"
import fs from "fs"
import { decryptWithSupportedVersion, readCryptoConfig, type KeyVersion } from "./crypto-rotation-utils"

// Carregador de variáveis de ambiente para execução standalone
function loadEnv() {
  const envFiles = [
    path.resolve(process.cwd(), ".env.local"),
    path.resolve(process.cwd(), ".env"),
  ]

  for (const envPath of envFiles) {
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, "utf-8")
      for (const line of content.split("\n")) {
        const trimmed = line.trim()
        if (!trimmed || trimmed.startsWith("#")) continue
        const [key, ...parts] = trimmed.split("=")
        if (key && parts.length > 0) {
          process.env[key.trim()] = parts.join("=").trim().replace(/^["']|["']$/g, "")
        }
      }
    }
  }
}

loadEnv()

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY
const cpfLookupSecret = process.env.CPF_LOOKUP_SECRET?.trim()

if (!supabaseUrl || !supabaseKey) {
  console.error("[Backfill CPF] ERRO: NEXT_PUBLIC_SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY não configuradas.")
  process.exit(1)
}

if (!cpfLookupSecret) {
  console.error("[Backfill CPF] ERRO: CPF_LOOKUP_SECRET não configurada.")
  process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: { persistSession: false },
})

const BATCH_SIZE = 50

type TargetTable = {
  table: "customers" | "suppliers" | "user_profiles"
  label: string
}

const TARGET_TABLES: readonly TargetTable[] = [
  { table: "customers", label: "Clientes (customers)" },
  { table: "suppliers", label: "Fornecedores (suppliers)" },
  { table: "user_profiles", label: "Perfis de usuários (user_profiles)" },
]

type TableStats = {
  processed: number
  updated: number
  unchanged: number
  errors: number
  skipped: number
}

function generateHash(cpf: string, secret: string): string | null {
  const clean = cpf.replace(/\D/g, "").trim()
  if (clean.length !== 11) return null

  return createHmac("sha256", secret).update(`cpf:${clean}`).digest("hex")
}

async function processTable(
  target: TargetTable,
  recompute: boolean,
  supportedVersions: readonly KeyVersion[],
  secret: string,
): Promise<TableStats> {
  const stats: TableStats = { processed: 0, updated: 0, unchanged: 0, errors: 0, skipped: 0 }

  let countQuery = supabase
    .from(target.table)
    .select("id", { count: "exact", head: true })
    .not("cpf", "is", null)

  if (!recompute) {
    countQuery = countQuery.is("cpf_lookup_hash", null)
  }

  const { count, error: countError } = await countQuery

  if (countError) {
    console.error(`[Backfill CPF] [${target.table}] Erro ao contar registros:`, countError.message)
    stats.errors++
    return stats
  }

  const totalPending = count ?? 0
  console.log(`\n[Backfill CPF] ${target.label}: ${totalPending} registros a processar`)

  if (totalPending === 0) {
    return stats
  }

  let afterId: string | undefined

  while (true) {
    let batchQuery = supabase
      .from(target.table)
      .select("id, cpf, cpf_lookup_hash")
      .not("cpf", "is", null)
      .order("id", { ascending: true })
      .limit(BATCH_SIZE)

    if (!recompute) {
      batchQuery = batchQuery.is("cpf_lookup_hash", null)
    }
    if (afterId) {
      batchQuery = batchQuery.gt("id", afterId)
    }

    const { data: batch, error: batchError } = await batchQuery

    if (batchError) {
      console.error(`[Backfill CPF] [${target.table}] Erro ao buscar lote:`, batchError.message)
      stats.errors++
      break
    }

    if (!batch || batch.length === 0) {
      break
    }

    for (const row of batch) {
      stats.processed++
      try {
        const decryptedCpf = /^v\d+:/.test(row.cpf)
          ? decryptWithSupportedVersion(row.cpf, "cpf", supportedVersions)
          : row.cpf
        const hash = generateHash(decryptedCpf, secret)

        if (!hash) {
          console.warn(`[Backfill CPF] [SKIP] ${target.table} ${row.id}: CPF não possui 11 dígitos após descriptografia.`)
          stats.skipped++
          continue
        }

        if (recompute && row.cpf_lookup_hash === hash) {
          stats.unchanged++
          continue
        }

        const { error: updateError } = await supabase
          .from(target.table)
          .update({ cpf_lookup_hash: hash })
          .eq("id", row.id)

        if (updateError) {
          console.error(`[Backfill CPF] [ERRO] Falha ao atualizar ${target.table} ${row.id}:`, updateError.message)
          stats.errors++
        } else {
          stats.updated++
        }
      } catch (err: any) {
        console.error(`[Backfill CPF] [ERRO] Falha ao descriptografar CPF em ${target.table} ${row.id}:`, err?.message || err)
        stats.errors++
      }
    }

    afterId = batch[batch.length - 1].id

    const progressPct = Math.min(100, Math.round((stats.processed / totalPending) * 100))
    console.log(
      `[Backfill CPF] [${target.table}] Progresso: ${stats.processed}/${totalPending} (${progressPct}%) | Atualizados: ${stats.updated} | Sem alteração: ${stats.unchanged} | Erros: ${stats.errors} | Ignorados: ${stats.skipped}`,
    )

    if (batch.length < BATCH_SIZE) {
      break
    }
  }

  return stats
}

async function runBackfill() {
  const args = process.argv.slice(2)
  const invalidArg = args.find((arg) => arg !== "--recompute")
  if (invalidArg) {
    console.error(`[Backfill CPF] ERRO: Argumento desconhecido: ${invalidArg}`)
    process.exit(1)
  }

  const recompute = args.includes("--recompute")
  const { supportedVersions } = readCryptoConfig()
  const secret: string = cpfLookupSecret!

  console.log("=========================================================")
  console.log("   INICIANDO BACKFILL DE CPF_LOOKUP_HASH (DUDIT ERP)     ")
  console.log(`   Modo: ${recompute ? "RECOMPUTE (todos os registros com CPF)" : "INCREMENTAL (apenas cpf_lookup_hash NULL)"}`)
  console.log("=========================================================")

  const totals: TableStats = { processed: 0, updated: 0, unchanged: 0, errors: 0, skipped: 0 }

  for (const target of TARGET_TABLES) {
    const result = await processTable(target, recompute, supportedVersions, secret)
    totals.processed += result.processed
    totals.updated += result.updated
    totals.unchanged += result.unchanged
    totals.errors += result.errors
    totals.skipped += result.skipped
  }

  console.log("\n=========================================================")
  console.log("   BACKFILL FINALIZADO                                   ")
  console.log(`   Total processados:   ${totals.processed}`)
  console.log(`   Total atualizados:   ${totals.updated}`)
  console.log(`   Total sem alteração: ${totals.unchanged}`)
  console.log(`   Total erros:         ${totals.errors}`)
  console.log(`   Total ignorados:     ${totals.skipped}`)
  console.log("=========================================================")

  if (totals.errors > 0) {
    process.exitCode = 1
  }
}

runBackfill().catch((err) => {
  console.error("[Backfill CPF] Erro fatal no script:", err)
  process.exit(1)
})
