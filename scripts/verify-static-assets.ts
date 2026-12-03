import fs from "node:fs"
import path from "node:path"

/**
 * Verifica se todo asset referenciado em `/images/...` existe em `public/`.
 *
 * Uso:
 *   npx tsx scripts/verify-static-assets.ts
 *
 * Sai com código 1 quando encontra referências quebradas (ignorando as
 * screenshots de ajuda que já estavam ausentes antes da migração).
 */

const CWD = process.cwd()
const IMAGES_ROOT = path.join(CWD, "public", "images")
const ROOTS = ["app", "components", "lib", "hooks", "providers", "trigger"]
const ROOT_FILES = ["instrumentation.ts", "instrumentation-client.ts", "proxy.ts", "hooks.ts"]

/** Screenshots de ajuda que nunca existiram no R2 (conteúdo pendente). */
const KNOWN_MISSING_PREFIX = "screens/"

const REFERENCE_PATTERN =
  /["'`(]((?:https?:\/\/[^/"'`)\s]+)?\/images\/[^"'`)\s\\]+)/g

function walk(directory: string): string[] {
  const files: string[] = []
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next") continue
    const full = path.join(directory, entry.name)
    if (entry.isDirectory()) files.push(...walk(full))
    else files.push(full)
  }
  return files
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

function main() {
  const candidates: string[] = []
  for (const root of ROOTS) {
    const full = path.join(CWD, root)
    if (fs.existsSync(full)) candidates.push(...walk(full))
  }
  for (const file of ROOT_FILES) {
    const full = path.join(CWD, file)
    if (fs.existsSync(full)) candidates.push(full)
  }

  const files = candidates.filter(
    (file) =>
      /\.(ts|tsx|js|mjs)$/i.test(file) &&
      // O helper monta caminhos dinamicamente; não é uma referência real.
      path.relative(CWD, file).replace(/\\/g, "/") !== "lib/assets/static-assets.ts",
  )

  const missing = new Map<string, string[]>()
  const pending = new Map<string, string[]>()
  let checked = 0

  for (const file of files) {
    const relative = path.relative(CWD, file).replace(/\\/g, "/")
    const content = fs.readFileSync(file, "utf8")

    for (const match of content.matchAll(REFERENCE_PATTERN)) {
      const localPath = match[1].replace(/^https?:\/\/[^/]+/, "").split("?")[0]
      if (!localPath.startsWith("/images/")) continue
      // Caminhos montados em runtime (template literals, spreads) não podem ser
      // verificados estaticamente.
      if (localPath.includes("${") || localPath.includes("...")) continue

      const key = safeDecode(localPath.slice("/images/".length))
      const target = path.join(IMAGES_ROOT, key)
      checked += 1

      if (fs.existsSync(target)) continue

      const bucket = key.startsWith(KNOWN_MISSING_PREFIX) ? pending : missing
      const list = bucket.get(key) ?? []
      if (!list.includes(relative)) list.push(relative)
      bucket.set(key, list)
    }
  }

  console.log(`[verify] ${checked} referências a /images em ${files.length} arquivos`)

  if (pending.size > 0) {
    console.log(
      `\n[verify] ${pending.size} screenshots de ajuda ainda ausentes (pré-existentes, não bloqueiam):`,
    )
    for (const key of [...pending.keys()].sort()) console.log(`  - ${key}`)
  }

  if (missing.size > 0) {
    console.error(`\n[verify] ${missing.size} assets referenciados não existem em public/images:`)
    for (const [key, sources] of [...missing.entries()].sort()) {
      console.error(`  - ${key}`)
      for (const source of sources) console.error(`      ${source}`)
    }
    process.exitCode = 1
    return
  }

  console.log("\n[verify] ok — nenhuma referência quebrada fora das screenshots pendentes")
}

main()
