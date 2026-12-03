import "dotenv/config"

import fs from "node:fs/promises"
import path from "node:path"

import { GetObjectCommand, ListObjectsV2Command, S3Client } from "@aws-sdk/client-s3"

/**
 * Espelha o prefixo `static/` do bucket público do R2 em `public/images/`.
 *
 * Mapeamento: `static/mascots/Ops.png` -> `public/images/mascots/Ops.png`
 *
 * - Somente leitura no R2 (nunca apaga/sobe nada).
 * - Idempotente: pula arquivos já existentes com o mesmo tamanho, a menos
 *   que `--force` seja passado.
 * - Gera `scripts/static-assets.manifest.json` com o inventário baixado.
 *
 * Uso:
 *   npx tsx scripts/sync-static-assets.ts
 *   npx tsx scripts/sync-static-assets.ts --force
 */

const PREFIX = "static/"
const DESTINATION_ROOT = path.join(process.cwd(), "public", "images")
const MANIFEST_PATH = path.join(process.cwd(), "scripts", "static-assets.manifest.json")

function required(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) throw new Error(`Missing required environment variable: ${name}`)
  return value
}

type ManifestEntry = {
  key: string
  localPath: string
  bytes: number
  contentType: string | null
}

function resolveLocalPath(key: string): string {
  const relative = key.slice(PREFIX.length)
  const target = path.resolve(DESTINATION_ROOT, relative)
  if (!target.startsWith(path.resolve(DESTINATION_ROOT) + path.sep)) {
    throw new Error(`Unsafe object key outside destination: ${key}`)
  }
  return target
}

async function fileExists(target: string): Promise<boolean> {
  try {
    const stat = await fs.stat(target)
    return stat.isFile() && stat.size > 0
  } catch {
    return false
  }
}

async function streamToBuffer(body: unknown): Promise<Buffer> {
  if (!body) return Buffer.alloc(0)

  const maybeBody = body as {
    transformToByteArray?: () => Promise<Uint8Array>
    [Symbol.asyncIterator]?: () => AsyncIterator<Uint8Array>
  }

  if (typeof maybeBody.transformToByteArray === "function") {
    return Buffer.from(await maybeBody.transformToByteArray())
  }

  if (typeof maybeBody[Symbol.asyncIterator] === "function") {
    const chunks: Buffer[] = []
    for await (const chunk of maybeBody as AsyncIterable<Uint8Array>) {
      chunks.push(Buffer.from(chunk))
    }
    return Buffer.concat(chunks)
  }

  throw new Error("Unsupported S3 body type")
}

async function main() {
  const force = process.argv.includes("--force")

  const accountId = required("CLOUDFLARE_ACCOUNT_ID")
  const accessKeyId = required("CLOUDFLARE_R2_ACCESS_KEY_ID")
  const secretAccessKey = required("CLOUDFLARE_R2_SECRET_ACCESS_KEY")
  const bucket = required("CLOUDFLARE_R2_BUCKET")

  const s3 = new S3Client({
    region: "auto",
    credentials: { accessKeyId, secretAccessKey },
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
  })

  const objects: Array<{ key: string; bytes: number; contentType: string | null }> = []
  let continuationToken: string | undefined

  do {
    const page = await s3.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: PREFIX,
        ContinuationToken: continuationToken,
      }),
    )

    for (const item of page.Contents ?? []) {
      if (!item.Key || item.Key.endsWith("/")) continue
      objects.push({
        key: item.Key,
        bytes: Number(item.Size ?? 0),
        contentType: null,
      })
    }

    continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined
  } while (continuationToken)

  console.log(`[sync] ${objects.length} objetos encontrados em ${bucket}/${PREFIX}`)

  const manifest: ManifestEntry[] = []
  let downloaded = 0
  let skipped = 0
  let failed = 0
  let totalBytes = 0

  for (const object of objects) {
    const target = resolveLocalPath(object.key)
    const localPath = `/images/${object.key.slice(PREFIX.length)}`

    try {
      // Os arquivos locais passam por `assets:optimize`, então o tamanho muda.
      // Existir já basta; use `--force` para baixar novamente do R2.
      if (!force && (await fileExists(target))) {
        manifest.push({
          key: object.key,
          localPath,
          bytes: object.bytes,
          contentType: object.contentType,
        })
        totalBytes += object.bytes
        skipped += 1
        continue
      }

      const response = await s3.send(
        new GetObjectCommand({ Bucket: bucket, Key: object.key }),
      )
      const buffer = await streamToBuffer(response.Body)

      await fs.mkdir(path.dirname(target), { recursive: true })
      await fs.writeFile(target, buffer)

      const contentType = response.ContentType ?? null
      manifest.push({
        key: object.key,
        localPath,
        bytes: buffer.byteLength,
        contentType,
      })

      downloaded += 1
      totalBytes += buffer.byteLength
    } catch (error) {
      failed += 1
      console.error(`[sync] falhou: ${object.key}`, error instanceof Error ? error.message : error)
    }
  }

  manifest.sort((a, b) => a.key.localeCompare(b.key))
  await fs.writeFile(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + "\n", "utf8")

  console.log(
    `[sync] baixados=${downloaded} pulados=${skipped} falhas=${failed} total=${(totalBytes / 1024 / 1024).toFixed(2)} MB`,
  )
  console.log(`[sync] manifesto: ${path.relative(process.cwd(), MANIFEST_PATH)}`)

  if (failed > 0) process.exitCode = 1
}

main().catch((error) => {
  console.error("[sync] erro fatal", error)
  process.exit(1)
})
