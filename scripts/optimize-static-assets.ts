import fs from "node:fs/promises"
import path from "node:path"

import sharp from "sharp"

/**
 * Otimiza os assets estáticos espelhados em `public/images/`.
 *
 * Mantém o mesmo caminho e formato de cada arquivo (PNG continua PNG), para
 * não quebrar referências existentes no código nem URLs gravadas no banco.
 *
 * Uso:
 *   npx tsx scripts/optimize-static-assets.ts --dry-run
 *   npx tsx scripts/optimize-static-assets.ts --apply
 */

const ROOT = path.join(process.cwd(), "public", "images")

type Rule = { maxWidth: number; maxHeight?: number }

const RULES: Array<{ match: (relative: string) => boolean; rule: Rule }> = [
  { match: (r) => r.startsWith("mascots/"), rule: { maxWidth: 512 } },
  { match: (r) => r.startsWith("categories/"), rule: { maxWidth: 256 } },
  { match: (r) => r.startsWith("illustrations/"), rule: { maxWidth: 768 } },
  { match: (r) => r.startsWith("screens/"), rule: { maxWidth: 1200 } },
  { match: (r) => r.startsWith("banners/"), rule: { maxWidth: 1400 } },
  { match: (r) => r.startsWith("selos/"), rule: { maxWidth: 128 } },
  { match: (r) => r.startsWith("addons/"), rule: { maxWidth: 512 } },
  { match: (r) => r.startsWith("icons/"), rule: { maxWidth: 256 } },
  { match: (r) => r.startsWith("blog/"), rule: { maxWidth: 1200 } },
  { match: (r) => r === "Icon.png", rule: { maxWidth: 256 } },
  { match: (r) => r === "Logo.png", rule: { maxWidth: 400 } },
  { match: (r) => r === "Placeholder.png", rule: { maxWidth: 400 } },
  { match: (r) => r === "Capacate.png", rule: { maxWidth: 128 } },
  { match: (r) => r === "Pointer.png", rule: { maxWidth: 128 } },
  { match: (r) => r === "Map.png", rule: { maxWidth: 800 } },
  { match: (r) => r === "MapLarge.png", rule: { maxWidth: 1600 } },
]

const DEFAULT_RULE: Rule = { maxWidth: 1024 }

async function walk(directory: string): Promise<string[]> {
  const entries = await fs.readdir(directory, { withFileTypes: true })
  const files: string[] = []

  for (const entry of entries) {
    const full = path.join(directory, entry.name)
    if (entry.isDirectory()) files.push(...(await walk(full)))
    else files.push(full)
  }

  return files
}

function ruleFor(relative: string): Rule {
  const normalized = relative.replace(/\\/g, "/")
  return RULES.find((entry) => entry.match(normalized))?.rule ?? DEFAULT_RULE
}

async function optimize(input: Buffer, relative: string): Promise<Buffer> {
  const extension = path.extname(relative).toLowerCase()
  const rule = ruleFor(relative)

  const pipeline = sharp(input, { failOn: "none" })
    .rotate()
    .resize({
      width: rule.maxWidth,
      height: rule.maxHeight,
      fit: "inside",
      withoutEnlargement: true,
    })

  switch (extension) {
    case ".png":
      return pipeline
        .png({ compressionLevel: 9, palette: true, quality: 85, effort: 7 })
        .toBuffer()
    case ".jpg":
    case ".jpeg":
      return pipeline.jpeg({ quality: 82, mozjpeg: true }).toBuffer()
    case ".webp":
      return pipeline.webp({ quality: 82, effort: 5 }).toBuffer()
    default:
      return input
  }
}

async function main() {
  const apply = process.argv.includes("--apply")
  const files = (await walk(ROOT)).filter((file) =>
    /\.(png|jpe?g|webp)$/i.test(file),
  )

  let before = 0
  let after = 0
  let changed = 0
  const rows: Array<{ file: string; before: number; after: number }> = []

  for (const file of files) {
    const relative = path.relative(ROOT, file)
    const input = await fs.readFile(file)
    before += input.byteLength

    let output = input
    try {
      output = await optimize(input, relative)
    } catch (error) {
      console.warn(`[optimize] falhou, mantendo original: ${relative}`, error instanceof Error ? error.message : error)
    }

    // Só substitui se houver ganho real (>2%) para não degradar sem motivo.
    if (output.byteLength < input.byteLength * 0.98) {
      changed += 1
      if (apply) await fs.writeFile(file, output)
    } else {
      output = input
    }

    after += output.byteLength
    rows.push({ file: relative, before: input.byteLength, after: output.byteLength })
  }

  rows.sort((a, b) => b.before - a.before)

  for (const row of rows.slice(0, 30)) {
    console.log(
      `${(row.before / 1024).toFixed(0).padStart(6)} KB -> ${(row.after / 1024).toFixed(0).padStart(6)} KB  ${row.file}`,
    )
  }

  console.log(
    `\n[optimize] ${apply ? "APLICADO" : "DRY-RUN"} | arquivos=${files.length} alterados=${changed}`,
  )
  console.log(
    `[optimize] ${(before / 1024 / 1024).toFixed(2)} MB -> ${(after / 1024 / 1024).toFixed(2)} MB`,
  )

  if (!apply) console.log("[optimize] rode com --apply para gravar os arquivos otimizados")
}

main().catch((error) => {
  console.error("[optimize] erro fatal", error)
  process.exit(1)
})
