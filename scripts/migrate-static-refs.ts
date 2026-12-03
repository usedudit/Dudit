import fs from "node:fs"
import path from "node:path"

/**
 * Troca referências hardcoded a `https://img.dudit.com.br/static/...` por
 * caminhos locais em `public/images/...`.
 *
 * - Só substitui quando o arquivo realmente existe em `public/images`.
 * - Mantém o encoding original (ex.: `J%26T.png`).
 * - Ignora contextos que exigem URL absoluta ou serão tratados à mão.
 *
 * Uso:
 *   npx tsx scripts/migrate-static-refs.ts
 *   npx tsx scripts/migrate-static-refs.ts --apply
 */

const CWD = process.cwd()
const IMAGES_ROOT = path.join(CWD, "public", "images")

const ROOTS = ["app", "components", "lib", "hooks", "providers", "scripts", "trigger"]
const ROOT_FILES = ["instrumentation.ts", "instrumentation-client.ts", "proxy.ts", "hooks.ts"]

const EXCLUDED = new Set(
  [
    "lib/help-data.ts", // screenshots ainda precisam ser recapturados
    "app/api/assets/qr-dino/route.ts", // lê do filesystem, tratado à mão
    "lib/utils/get-r2-image-url.ts", // helper central, tratado à mão
    "scripts/migrate-static-refs.ts",
    "scripts/optimize-static-assets.ts",
    "scripts/sync-static-assets.ts",
  ].map(normalize),
)

const URL_PATTERN =
  /https:\/\/img\.dudit\.com\.br\/(?:cdn-cgi\/image\/[^/\s"'`<>)]+\/)?static\/([^\s"'`<>)]+)/gi

function normalize(value: string): string {
  return value.replace(/\\/g, "/")
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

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

function main() {
  const apply = process.argv.includes("--apply")

  const candidates: string[] = []
  for (const root of ROOTS) {
    const full = path.join(CWD, root)
    if (fs.existsSync(full)) candidates.push(...walk(full))
  }
  for (const file of ROOT_FILES) {
    const full = path.join(CWD, file)
    if (fs.existsSync(full)) candidates.push(full)
  }

  const files = candidates.filter((file) => {
    if (!/\.(ts|tsx|js|mjs)$/i.test(file)) return false
    const relative = normalize(path.relative(CWD, file))
    return !EXCLUDED.has(relative)
  })

  const missing = new Map<string, number>()
  let totalReplacements = 0
  let changedFiles = 0

  for (const file of files) {
    const original = fs.readFileSync(file, "utf8")
    let replacements = 0

    const updated = original.replace(URL_PATTERN, (full, encodedPath: string) => {
      const decoded = safeDecode(encodedPath)
      const localFile = path.join(IMAGES_ROOT, decoded)

      if (!fs.existsSync(localFile)) {
        missing.set(encodedPath, (missing.get(encodedPath) ?? 0) + 1)
        return full
      }

      replacements += 1
      return `/images/${encodedPath}`
    })

    if (replacements === 0) continue

    totalReplacements += replacements
    changedFiles += 1
    const relative = normalize(path.relative(CWD, file))
    console.log(`${String(replacements).padStart(3)}  ${relative}`)

    if (apply) fs.writeFileSync(file, updated, "utf8")
  }

  console.log(
    `\n[migrate] ${apply ? "APLICADO" : "DRY-RUN"} | arquivos=${changedFiles} substituições=${totalReplacements}`,
  )

  if (missing.size > 0) {
    console.log(`[migrate] ${missing.size} URLs sem arquivo local (mantidas):`)
    for (const [key, count] of [...missing.entries()].sort((a, b) => b[1] - a[1])) {
      console.log(`  ${String(count).padStart(3)}x  ${key}`)
    }
  }

  if (!apply) console.log("[migrate] rode com --apply para gravar as alterações")
}

main()
