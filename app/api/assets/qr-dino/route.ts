import { NextResponse } from "next/server"
import fs from "fs"
import path from "path"

/**
 * Whitelist de assets estáticos servidos por este endpoint.
 *
 * Os arquivos vivem em `public/images/` e são lidos do filesystem local — sem
 * depender do CDN antigo. O whitelist evita transformar a rota em proxy aberto.
 */
const MASCOTS: Record<string, string> = {
  qrdino: "mascots/QRDino.png",
  cavalete: "dino-cavalete.png",
  happydino: "mascots/HappyDino.png",
  vender: "mascots/PlanoVender.png",
  logo: "Logo.png",
  icon: "Icon.png",
}

const DEFAULT_MASCOT_KEY = "qrdino"

const CONTENT_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
}

export const revalidate = 3600

function resolveLocalAsset(relative: string): string | null {
  const root = path.join(process.cwd(), "public", "images")
  const target = path.resolve(root, relative)
  if (!target.startsWith(root + path.sep)) return null
  return target
}

/**
 * Same-origin image endpoint for the QR poster canvas.
 *
 * The source CDN intentionally does not expose CORS headers. Serving the fixed
 * whitelist locally keeps the canvas usable without creating an open proxy.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const mascotKey = (searchParams.get("mascot") || DEFAULT_MASCOT_KEY).toLowerCase()
  const relative = MASCOTS[mascotKey] || MASCOTS[DEFAULT_MASCOT_KEY]
  const localPath = resolveLocalAsset(relative)

  if (!localPath || !fs.existsSync(localPath)) {
    return NextResponse.json(
      { error: "Imagem do poster indisponível." },
      { status: 404 },
    )
  }

  try {
    const fileBuffer = await fs.promises.readFile(localPath)
    const contentType = CONTENT_TYPES[path.extname(localPath).toLowerCase()] || "image/png"

    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
        "X-Content-Type-Options": "nosniff",
      },
    })
  } catch {
    return NextResponse.json(
      { error: "Imagem do poster indisponível." },
      { status: 502 },
    )
  }
}
