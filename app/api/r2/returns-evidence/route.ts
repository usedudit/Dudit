import { NextRequest, NextResponse } from "next/server"
import { requireUser } from "@/lib/auth/authorization"
import { generateSignedUploadUrl } from "@/lib/r2/server"
import {
  ALLOWED_VIDEO_EXTENSIONS,
  ALLOWED_VIDEO_MIME_TYPES,
  DANGEROUS_EXTENSIONS,
  MAX_DOCUMENT_FILE_SIZE,
  MAX_IMAGE_FILE_SIZE,
  MAX_VIDEO_DURATION_SECONDS,
  MAX_VIDEO_FILE_SIZE,
  MIN_VIDEO_DURATION_SECONDS,
  VIDEO_MIME_TO_EXT,
  type UploadKind,
} from "@/lib/r2/config"
import { resolveVideoUploadContentType } from "@/lib/r2/resolve-content-type"
import { validateR2Config } from "@/lib/r2/r2-server-config"

import { checkRateLimitForAPI } from "@/lib/security/require-rate-limit"
import { RateLimitCategory } from "@/lib/rate-limiter"

export const runtime = "nodejs"

const ALLOWED_RETURN_EVIDENCE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  ...ALLOWED_VIDEO_MIME_TYPES,
] as const

const ALLOWED_RETURN_EVIDENCE_EXTENSIONS = [
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".pdf",
  ...ALLOWED_VIDEO_EXTENSIONS,
] as const

const RETURN_EVIDENCE_MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
  ...VIDEO_MIME_TO_EXT,
}

function validateVideoFirstBytes(contentType: string, firstBytesBase64: string): boolean {
  if (typeof firstBytesBase64 !== "string" || firstBytesBase64.length > 128) return false
  const bytes = Buffer.from(firstBytesBase64 || "", "base64")
  if (bytes.length < 8) return false
  if (contentType === "video/webm") {
    return bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3
  }
  return bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70
}

export async function POST(req: NextRequest) {
  try {
    const rateLimit = await checkRateLimitForAPI(RateLimitCategory.UPLOAD)
    if (rateLimit.limited) {
      return NextResponse.json(
        rateLimit.body || { error: "Muitas requisições. Tente novamente mais tarde." },
        { status: rateLimit.status || 429 }
      )
    }

    const user = await requireUser()
    const configValidation = validateR2Config()
    if (!configValidation.valid) {
      return NextResponse.json({ error: "Configuracao do R2 incompleta." }, { status: 500 })
    }

    const body = await req.json()
    const filename = String(body.filename || "")
    const rawContentType = String(body.contentType || "")
    const fileSize = Number(body.fileSize || 0)
    const duration = body.duration !== undefined && body.duration !== null ? Number(body.duration) : undefined
    const firstBytesBase64 = typeof body.firstBytesBase64 === "string" ? body.firstBytesBase64 : ""

    const ext = filename.lastIndexOf(".") >= 0 ? filename.toLowerCase().substring(filename.lastIndexOf(".")) : ""
    const isVideoExt = ALLOWED_VIDEO_EXTENSIONS.includes(ext as any)
    const contentType = isVideoExt
      ? resolveVideoUploadContentType(rawContentType, filename)
      : rawContentType

    if (!filename || !contentType) {
      return NextResponse.json({ error: "filename e contentType sao obrigatorios" }, { status: 400 })
    }

    if (!ALLOWED_RETURN_EVIDENCE_MIME_TYPES.includes(contentType as any)) {
      return NextResponse.json({ error: "Tipo de arquivo nao permitido." }, { status: 400 })
    }

    if (DANGEROUS_EXTENSIONS.includes(ext as any) || !ALLOWED_RETURN_EVIDENCE_EXTENSIONS.includes(ext as any)) {
      return NextResponse.json({ error: "Extensao nao permitida." }, { status: 400 })
    }

    const expectedExt = Object.entries(RETURN_EVIDENCE_MIME_TO_EXT).find(([k]) => k === contentType)?.[1]
    const normalizedExt = ext === ".jpeg" ? ".jpg" : ext
    if (normalizedExt !== `.${expectedExt}`) {
      return NextResponse.json({ error: "Extensao nao corresponde ao tipo do arquivo." }, { status: 400 })
    }

    const isVideo = ALLOWED_VIDEO_MIME_TYPES.includes(contentType as any)
    const isDocument = contentType === "application/pdf"
    const uploadKind: UploadKind = isVideo ? "video" : isDocument ? "document" : "image"
    const maxSizeForKind = isVideo
      ? MAX_VIDEO_FILE_SIZE
      : isDocument
        ? MAX_DOCUMENT_FILE_SIZE
        : MAX_IMAGE_FILE_SIZE

    if (!Number.isSafeInteger(fileSize) || fileSize <= 0 || fileSize > maxSizeForKind) {
      return NextResponse.json({ error: "Tamanho do arquivo invalido." }, { status: 400 })
    }

    if (isVideo) {
      if (
        duration === undefined ||
        !Number.isFinite(duration) ||
        duration < MIN_VIDEO_DURATION_SECONDS ||
        duration > MAX_VIDEO_DURATION_SECONDS
      ) {
        return NextResponse.json(
          { error: `Vídeo deve ter entre ${MIN_VIDEO_DURATION_SECONDS} e ${MAX_VIDEO_DURATION_SECONDS} segundos.` },
          { status: 400 }
        )
      }
      if (!validateVideoFirstBytes(contentType, firstBytesBase64)) {
        return NextResponse.json({ error: "Arquivo de vídeo inválido." }, { status: 400 })
      }
    }

    const result = await generateSignedUploadUrl({
      fileName: filename,
      fileType: contentType,
      contentLength: fileSize,
      userId: user.id,
      prefix: "returns/",
      kind: uploadKind,
      expiresIn: 120,
      allowedMimeTypes: ALLOWED_RETURN_EVIDENCE_MIME_TYPES,
      allowedExtensions: ALLOWED_RETURN_EVIDENCE_EXTENSIONS,
      mimeToExt: RETURN_EVIDENCE_MIME_TO_EXT,
    })

    return NextResponse.json(result)
  } catch (error) {
    console.error("[R2 returns evidence] Error:", error)
    return NextResponse.json({ error: "Erro ao gerar URL de upload" }, { status: 500 })
  }
}
