import { cache } from "react"
import type { Metadata } from 'next'
import { redirect, permanentRedirect, notFound } from 'next/navigation'
import { isValidCitySlug } from '@/lib/validation/city'
import { searchMarketplaceDirect } from '@/app/actions/marketplace/search'
import ExplorarPage from '@/app/explorar/[[...slug]]/page'
import { getStoreBySlug } from '@/app/actions/marketplace/stores'
import { buildStoreCitySlug } from '@/app/actions/marketplace/stores-utils'
import { resolveCityAndStateFromSlug } from '@/app/actions/marketplace/products'
import { CATEGORY_SLUG_MAP } from '@/components/marketplace/explorar-constants'
import { StorePage, generateStoreMetadata } from './store-page'

const revalidate = 86400

type Props = {
  params: Promise<{ cidadeUf: string; slug: string }>
}

function isStoreInCity(store: any, cidadeUf: string): boolean {
  const storeCitySlug = buildStoreCitySlug(store)
  if (!storeCitySlug) return true
  return storeCitySlug === cidadeUf.toLowerCase()
}

const getStoreForPage = cache(async (slug: string, cidadeUf: string) => {
  const store = await getStoreBySlug(slug)
  if (!store) return null
  if (!isStoreInCity(store, cidadeUf)) return null
  return store
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { cidadeUf, slug } = await params

  if (!isValidCitySlug(cidadeUf) && cidadeUf.length !== 2) {
    return {
      title: "Página não encontrada",
      robots: { index: false, follow: false },
    }
  }

  const store = await getStoreForPage(slug, cidadeUf)
  if (store) {
    return generateStoreMetadata(store, cidadeUf)
  }

  const resolvedCity = await resolveCityAndStateFromSlug(cidadeUf)
  const cityFormatted = resolvedCity?.city || cidadeUf.split('-').slice(0, -1).join(' ').replace(/\b\w/g, l => l.toUpperCase())
  const stateFormatted = resolvedCity?.state || cidadeUf.split('-').pop()?.toUpperCase() || ''
  const termFormatted = CATEGORY_SLUG_MAP[slug] || slug.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase())

  const query = slug.replace(/-/g, ' ')
  const results = await searchMarketplaceDirect(query, 'tudo', { geral: 1 })
  const hasResults = Boolean(CATEGORY_SLUG_MAP[slug]) || (results && results.length > 0)

  return {
    title: `${termFormatted} em ${cityFormatted} - ${stateFormatted} | Dudit`,
    description: `Encontre ${termFormatted} em ${cityFormatted} (${stateFormatted}): produtos, serviços, lojas, vitrines e assinaturas locais na Dudit.`,
    keywords: [
      `${termFormatted} em ${cityFormatted}`,
      `${termFormatted} em ${cityFormatted} ${stateFormatted}`,
      `comprar ${termFormatted} em ${cityFormatted}`,
      `lojas de ${termFormatted} em ${cityFormatted}`,
      `serviços de ${termFormatted} em ${cityFormatted}`,
      "dudit",
    ],
    robots: {
      index: hasResults,
      follow: true,
      googleBot: {
        index: hasResults,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
    },
    alternates: {
      canonical: CATEGORY_SLUG_MAP[slug]
        ? `https://dudit.com.br/explorar/${cidadeUf.toLowerCase()}/${slug.toLowerCase()}`
        : `https://dudit.com.br/${cidadeUf.toLowerCase()}/${slug.toLowerCase()}`,
    },
    openGraph: {
      title: `${termFormatted} em ${cityFormatted} | Dudit`,
      description: `Compre produtos, agende serviços e encontre lojas de ${termFormatted} em ${cityFormatted} pela Dudit.`,
      url: `https://dudit.com.br/${cidadeUf.toLowerCase()}/${slug.toLowerCase()}`,
      type: 'website',
    }
  }
}

const RESERVED_ROOT_ROUTES = new Set([
  "ajuda", "institucional", "banned", "mapa", "mapa-do-site", "blog", "ferramentas",
  "segmentos", "explorar", "sacola", "pedidos", "perfil", "favoritos", "checkout",
  "auth", "assinaturas", "colecoes", "services", "vitrine", "produto", "ddt-admin",
  "erp", "api", "invite", "os", "quote", "payment", "reembolso", "print"
])

export default async function CityTermPage({ params }: Props) {
  const { cidadeUf, slug } = await params

  // Evitar que rotas reservadas ou do sistema sejam capturadas pela rota dinâmica de cidade/termo
  if (RESERVED_ROOT_ROUTES.has(cidadeUf?.toLowerCase())) {
    notFound()
  }

  if (slug === "banned") {
    notFound()
  }

  if (cidadeUf.length === 2) {
    permanentRedirect(`/${slug}-${cidadeUf}`)
  }

  if (!isValidCitySlug(cidadeUf)) {
    if (cidadeUf.includes('.') || slug.includes('.') || slug === 'banned') {
      notFound()
    }
    redirect(`/explorar?q=${slug}`)
  }

  if (cidadeUf !== cidadeUf.toLowerCase() || slug !== slug.toLowerCase()) {
    permanentRedirect(`/${cidadeUf.toLowerCase()}/${slug.toLowerCase()}`)
  }

  const store = await getStoreForPage(slug, cidadeUf)
  if (store) {
    return <StorePage storeData={store} />
  }

  const categoryName = CATEGORY_SLUG_MAP[slug]

  const overrideParams = {
    slug: [cidadeUf, categoryName ? slug : ""].filter(Boolean)
  }

  const overrideSearchParams = {
    ...(categoryName ? {} : { q: slug.replace(/-/g, ' ') }),
    type: "tudo" as const
  }

  return <ExplorarPage params={Promise.resolve(overrideParams)} searchParams={Promise.resolve(overrideSearchParams)} />
}
