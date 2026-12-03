import { r2PublicConfig } from "@/lib/r2/r2-public"

/**
 * Assets estáticos da aplicação (logos, mascotes, ícones de pagamento, banners
 * padrão etc.) que antes eram servidos pelo CDN/R2 em `img.dudit.com.br/static`.
 *
 * Eles agora vivem em `public/images/` e são servidos pelo próprio app.
 * Conteúdo enviado por usuários (produtos, lojas, anexos) continua no R2 e
 * deve passar por `getR2ImageUrl`.
 */

const FALLBACK_SITE_URL = "https://dudit.com.br"

export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL?.trim() || FALLBACK_SITE_URL
).replace(/\/+$/, "")

/** Garante que o caminho aponte para um asset local em `/images/...`. */
export function asset(path: string): string {
  if (!path) return "/images/Placeholder.png"
  // Já é caminho local, URL absoluta ou data URI: não mexe.
  if (path.startsWith("/") || path.startsWith("data:")) return path
  if (/^https?:\/\//i.test(path)) return path
  return `/images/${path}`
}

/** URL absoluta — obrigatória em e-mails, JSON-LD, OpenGraph e `metadata`. */
export function absoluteAsset(path: string): string {
  const local = asset(path)
  if (/^https?:\/\//i.test(local)) return local
  return `${SITE_URL}${local}`
}

/**
 * Reescreve URLs antigas do R2 (`.../static/...`) para o caminho local.
 *
 * Útil para valores gravados no banco/Redis que ainda apontam para o CDN.
 * Se a URL não for de um asset estático, retorna o valor original.
 */
export function rewriteLegacyStaticUrl<T extends string | null | undefined>(
  url: T,
): T {
  if (!url || typeof url !== "string") return url
  // Caminho rápido: a maioria das chamadas são chaves do R2 (`products/...`).
  if (!url.includes("/static/")) return url
  if (!/^https?:\/\//i.test(url)) return url

  const cdnHost = r2PublicConfig.cdnUrl
    ? safeHostname(r2PublicConfig.cdnUrl)
    : null

  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return url
  }

  const isKnownHost =
    parsed.hostname === "img.dudit.com.br" ||
    (cdnHost !== null && parsed.hostname === cdnHost)

  if (!isKnownHost) return url

  const match = parsed.pathname.match(
    /^\/(?:cdn-cgi\/image\/[^/]+\/)?static\/(.+)$/,
  )
  if (!match) return url

  return (`/images/${match[1]}` as unknown) as T
}

function safeHostname(value: string): string | null {
  try {
    return new URL(value.startsWith("http") ? value : `https://${value}`).hostname
  } catch {
    return null
  }
}

/** Assets recorrentes, centralizados para evitar strings soltas pelo código. */
export const ASSETS = {
  logo: "/images/Logo.png",
  icon: "/images/Icon.png",
  placeholder: "/images/Placeholder.png",
  map: "/images/Map.png",
  mapLarge: "/images/MapLarge.png",
  pointer: "/images/Pointer.png",
  wavesPattern: "/images/banners/WavesPattern.png",
  offline: {
    logo: "/images/Logo.png",
    ops: "/images/mascots/Ops.png",
  },
  mascots: {
    notFound: "/images/mascots/NaoEncontrado.png",
    ops: "/images/mascots/Ops.png",
    emptyOrders: "/images/mascots/SemPedidos.png",
    wait: "/images/mascots/Aguarde.png",
    happyDino: "/images/mascots/HappyDino.png",
  },
} as const
