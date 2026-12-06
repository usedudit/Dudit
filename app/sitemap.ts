import { MetadataRoute } from 'next'
import { getAdminClient } from "@/lib/supabase/admin"
import { getStoreUrl, getProductUrl, getServiceUrl, getPlanUrl } from "@/lib/utils/url-generator"
import { getProductDisplayImages, PLACEHOLDER } from "@/lib/utils/product-display-images"
import { CATEGORY_SLUG_MAP } from "@/components/marketplace/explorar-constants"
import { helpCategories } from "@/lib/help-data"
import { BLOG_CATEGORIES } from "@/lib/blog/categories"
import { getPublishedBlogSlugs } from "@/lib/blog/queries"

export const revalidate = 86400

function escapeXmlUrl(url: string): string {
    return url
        .trim()
        .replace(/&(?!(?:amp|lt|gt|quot|apos);)/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;")
}

function sanitizeSitemap(entries: MetadataRoute.Sitemap): MetadataRoute.Sitemap {
    return entries.map((entry) => ({
        ...entry,
        url: escapeXmlUrl(entry.url),
        ...(entry.images?.length
            ? { images: entry.images.map((img) => escapeXmlUrl(img)) }
            : {}),
    }))
}

const CATEGORY_SLUGS = Object.keys(CATEGORY_SLUG_MAP)

const NORMALIZED_CATEGORY_TO_SLUG = new Map<string, string>()
for (const [slug, label] of Object.entries(CATEGORY_SLUG_MAP)) {
    const normLabel = label
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
    NORMALIZED_CATEGORY_TO_SLUG.set(slug, slug)
    if (normLabel) NORMALIZED_CATEGORY_TO_SLUG.set(normLabel, slug)
}

function resolveCategorySlug(raw: unknown): string | null {
    if (typeof raw !== "string" || !raw.trim()) return null
    const norm = raw
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
    return NORMALIZED_CATEGORY_TO_SLUG.get(norm) || null
}

function toCitySlug(city?: string | null, state?: string | null): string | null {
    if (!city || !state) return null
    const normalizedCity = city
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9\s-]/g, "")
        .trim()
        .replace(/\s+/g, "-")
    const stateCode = state.trim().toLowerCase()
    if (!normalizedCity || stateCode.length !== 2) return null
    return `${normalizedCity}-${stateCode}`
}

const ESTADOS = [
    "ac", "al", "ap", "am", "ba", "ce", "df", "es", "go", "ma",
    "mt", "ms", "mg", "pa", "pb", "pr", "pe", "pi", "rj", "rn",
    "rs", "ro", "rr", "sc", "sp", "se", "to",
]

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    let supabase: ReturnType<typeof getAdminClient> | null = null
    try {
        supabase = getAdminClient()
    } catch (error) {
        console.warn("Sitemap: Supabase admin client unavailable:", error)
    }

    const now = new Date()

    // --- Static institutional & hub pages ---
    const staticUrls: MetadataRoute.Sitemap = [
        { url: "https://dudit.com.br", lastModified: now, changeFrequency: "daily", priority: 1 },
        { url: "https://dudit.com.br/explorar", lastModified: now, changeFrequency: "daily", priority: 0.9 },
        { url: "https://dudit.com.br/ferramentas", lastModified: now, changeFrequency: "daily", priority: 0.9 },
        { url: "https://dudit.com.br/ajuda", lastModified: now, changeFrequency: "daily", priority: 0.9 },
        { url: "https://dudit.com.br/blog", lastModified: now, changeFrequency: "daily", priority: 0.9 },
        { url: "https://dudit.com.br/institucional/vender", lastModified: now, changeFrequency: "weekly", priority: 0.85 },
        { url: "https://dudit.com.br/institucional/sobre", lastModified: now, changeFrequency: "weekly", priority: 0.5 },
        { url: "https://dudit.com.br/institucional/planos", lastModified: now, changeFrequency: "weekly", priority: 0.8 },
        { url: "https://dudit.com.br/institucional/indique-e-ganhe", lastModified: now, changeFrequency: "weekly", priority: 0.7 },
        { url: "https://dudit.com.br/institucional/indique-e-ganhe/termos", lastModified: now, changeFrequency: "monthly", priority: 0.3 },
        { url: "https://dudit.com.br/institucional/segmentos", lastModified: now, changeFrequency: "weekly", priority: 0.8 },
        { url: "https://dudit.com.br/mapa-do-site", lastModified: now, changeFrequency: "weekly", priority: 0.8 },
        { url: "https://dudit.com.br/institucional/termos", lastModified: now, changeFrequency: "monthly", priority: 0.3 },
        { url: "https://dudit.com.br/institucional/privacidade", lastModified: now, changeFrequency: "monthly", priority: 0.3 },
        { url: "https://dudit.com.br/institucional/estatisticas", lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    ]

    // --- Public Tool Pages (Tool SEO) ---
    const toolUrls: MetadataRoute.Sitemap = [
        { url: "https://dudit.com.br/ferramentas/calculadora-taxas-marketplace", lastModified: now, changeFrequency: "weekly", priority: 0.85 },
        { url: "https://dudit.com.br/ferramentas/calculadora-margem-lucro-preco-venda", lastModified: now, changeFrequency: "weekly", priority: 0.85 },
        { url: "https://dudit.com.br/ferramentas/calculadora-ponto-equilibrio", lastModified: now, changeFrequency: "weekly", priority: 0.85 },
        { url: "https://dudit.com.br/ferramentas/gerador-link-whatsapp", lastModified: now, changeFrequency: "weekly", priority: 0.85 },
    ]

    // --- Segment Pages (Niche Verticals) ---
    const segmentUrls: MetadataRoute.Sitemap = [
        { url: "https://dudit.com.br/segmentos/oficinas-e-tecnicos", lastModified: now, changeFrequency: "weekly", priority: 0.85 },
        { url: "https://dudit.com.br/segmentos/assistencia-tecnica-celulares", lastModified: now, changeFrequency: "weekly", priority: 0.85 },
        { url: "https://dudit.com.br/segmentos/saloes-e-barbearias", lastModified: now, changeFrequency: "weekly", priority: 0.85 },
        { url: "https://dudit.com.br/segmentos/confeitarias-e-alimentacao", lastModified: now, changeFrequency: "weekly", priority: 0.85 },
        { url: "https://dudit.com.br/segmentos/lojas-de-roupas-e-calcados", lastModified: now, changeFrequency: "weekly", priority: 0.85 },
        { url: "https://dudit.com.br/segmentos/autonomos-e-prestadores-de-servicos", lastModified: now, changeFrequency: "weekly", priority: 0.85 },
    ]

    // --- Blog do Dino: index, categories and published posts ---
    const blogCategoryUrls: MetadataRoute.Sitemap = BLOG_CATEGORIES.map((category) => ({
        url: `https://dudit.com.br/blog/categoria/${category.id}`,
        lastModified: now,
        changeFrequency: "weekly",
        priority: 0.7,
    }))

    const blogSlugs = await getPublishedBlogSlugs()
    const blogPostUrls: MetadataRoute.Sitemap = blogSlugs.map((post) => ({
        url: `https://dudit.com.br/blog/${post.slug}`,
        lastModified: new Date(post.updated_at),
        changeFrequency: "weekly",
        priority: 0.8,
    }))

    // --- Help Center Categories & Articles (AEO / GEO) ---
    const helpUrls: MetadataRoute.Sitemap = []
    for (const cat of helpCategories) {
        helpUrls.push({
            url: `https://dudit.com.br/ajuda/${cat.id}`,
            lastModified: now,
            changeFrequency: "weekly",
            priority: 0.8,
        })
        for (const art of cat.articles) {
            helpUrls.push({
                url: `https://dudit.com.br/ajuda/${cat.id}/${art.slug}`,
                lastModified: now,
                changeFrequency: "weekly",
                priority: 0.8,
            })
        }
    }

    // --- State pages: /explorar/estado-{uf} ---
    const stateUrls: MetadataRoute.Sitemap = ESTADOS.map((uf) => ({
        url: `https://dudit.com.br/explorar/estado-${uf}`,
        lastModified: now,
        changeFrequency: "weekly",
        priority: 0.7,
    }))

    // --- Brazil category pages: /explorar/brasil/{categoria} ---
    const categoryUrls: MetadataRoute.Sitemap = CATEGORY_SLUGS.map((cat) => ({
        url: `https://dudit.com.br/explorar/brasil/${cat}`,
        lastModified: now,
        changeFrequency: "weekly",
        priority: 0.6,
    }))

    // Base sitemap before dynamic content
    const baseUrls = [
        ...staticUrls,
        ...toolUrls,
        ...segmentUrls,
        ...blogCategoryUrls,
        ...blogPostUrls,
        ...helpUrls,
        ...stateUrls,
        ...categoryUrls
    ]

    if (!supabase) return sanitizeSitemap(baseUrls)

    try {
        const [storesResponse, productsResponse, servicesResponse, plansResponse, citiesResponse] = await Promise.all([
            // Active stores (excluding admin showcase-suspended stores)
            supabase
                .from("stores")
                .select("id, short_id, name, slug, logo_url, updated_at, created_at, showcase_suspended_at, showcase_suspended_until, partners!inner(showcase_suspended_at, showcase_suspended_until, category:marketplace_partner_categories!category_id(name, slug, parent:marketplace_partner_categories!parent_id(name, slug))), addresses(city, state)")
                .eq("is_active", true)
                .is("showcase_suspended_at", null)
                .is("partners.showcase_suspended_at", null)
                .order("updated_at", { ascending: false, nullsFirst: false })
                .limit(5000),

            // Active public products in marketplace
            supabase
                .rpc("get_marketplace_products_public", { p_product_ids: null, p_store_id: null })
                .order("created_at", { ascending: false })
                .limit(2500),

            // Active services in marketplace
            supabase
                .rpc("get_marketplace_services_public", { p_service_ids: null, p_store_id: null })
                .order("created_at", { ascending: false })
                .limit(2500),

            // Active public recurring plans (assinaturas - menor prioridade que produtos/serviços/lojas)
            supabase
                .from("recurring_plans")
                .select("id, short_id, name, images, updated_at, created_at, stores!inner(id, is_active, showcase_suspended_at, addresses!store_id!left(city, state))")
                .eq("status", "active")
                .eq("show_in_marketplace", true)
                .eq("stores.is_active", true)
                .is("stores.showcase_suspended_at", null)
                .order("updated_at", { ascending: false, nullsFirst: false })
                .limit(1000),

            // Distinct cities from active stores
            supabase
                .from("stores")
                .select("addresses!store_id!left(city, state)")
                .eq("is_active", true)
                .not("addresses", "is", null)
                .limit(1000),
        ])

        if (storesResponse.error) console.error("Sitemap stores error:", storesResponse.error)
        if (productsResponse.error) console.error("Sitemap products error:", productsResponse.error)
        if (servicesResponse.error) console.error("Sitemap services error:", servicesResponse.error)
        if (plansResponse.error) console.error("Sitemap plans error:", plansResponse.error)
        if (citiesResponse.error) console.error("Sitemap cities error:", citiesResponse.error)

        // --- Products ---
        const products = productsResponse.data || []
        const productsSitemap: MetadataRoute.Sitemap = products.map((prod: any) => {
            const imgs = getProductDisplayImages(prod, "large").filter(
                (img) => img && img !== PLACEHOLDER && img.startsWith("http")
            )
            return {
                url: `https://dudit.com.br${getProductUrl(prod, {
                    id: prod.partner_id,
                    city: prod.store_city,
                    state: prod.store_state,
                    addresses: [{ city: prod.store_city, state: prod.store_state }],
                })}`,
                lastModified: new Date(prod.updated_at || prod.created_at),
                changeFrequency: "daily",
                priority: 0.8,
                ...(imgs.length > 0 ? { images: imgs.slice(0, 3) } : {}),
            }
        })

        // --- Services ---
        const services = servicesResponse.data || []
        const servicesSitemap: MetadataRoute.Sitemap = services.map((srv: any) => {
            const serviceWithPartner = {
                ...srv,
                partners: [{
                    city: srv.store_city,
                    state: srv.store_state,
                    addresses: [{ city: srv.store_city, state: srv.store_state }],
                }],
            }
            const imgs = (Array.isArray(srv.images) ? srv.images : []).filter(
                (img: any): img is string => typeof img === "string" && img.startsWith("http") && img !== PLACEHOLDER
            )
            return {
                url: `https://dudit.com.br${getServiceUrl(serviceWithPartner)}`,
                lastModified: new Date(srv.updated_at || srv.created_at),
                changeFrequency: "daily",
                priority: 0.8,
                ...(imgs.length > 0 ? { images: imgs.slice(0, 3) } : {}),
            }
        })

        // --- Stores ---
        const stores = storesResponse.data || []
        const storesSitemap: MetadataRoute.Sitemap = stores.map((s: any) => ({
            url: `https://dudit.com.br${getStoreUrl(s)}`,
            lastModified: new Date(s.updated_at || s.created_at),
            changeFrequency: "daily",
            priority: 0.7,
            ...(typeof s.logo_url === "string" && s.logo_url.startsWith("http")
                ? { images: [s.logo_url] }
                : {}),
        }))

        // --- Recurring Plans (Assinaturas) ---
        const plans = plansResponse.data || []
        const plansSitemap: MetadataRoute.Sitemap = plans.map((plan: any) => {
            const store = Array.isArray(plan.stores) ? plan.stores[0] : plan.stores
            const addr = Array.isArray(store?.addresses) ? store.addresses[0] : store?.addresses
            const imgs = (Array.isArray(plan.images) ? plan.images : []).filter(
                (img: any): img is string => typeof img === "string" && img.startsWith("http") && img !== PLACEHOLDER
            )
            return {
                url: `https://dudit.com.br${getPlanUrl(plan, {
                    city: addr?.city,
                    state: addr?.state,
                    addresses: addr ? [addr] : [],
                })}`,
                lastModified: new Date(plan.updated_at || plan.created_at),
                changeFrequency: "weekly",
                priority: 0.6,
                ...(imgs.length > 0 ? { images: imgs.slice(0, 2) } : {}),
            }
        })

        // --- City pages from DB: /explorar/{cidade-uf} ---
        const seenCities = new Set<string>()
        const citiesSitemap: MetadataRoute.Sitemap = []
        const seenCityCategories = new Set<string>()
        const cityCategorySitemap: MetadataRoute.Sitemap = []

        const registerCityCategory = (citySlug: string | null, rawCategory: unknown) => {
            if (!citySlug) return
            const catSlug = resolveCategorySlug(rawCategory)
            if (!catSlug) return
            const key = `${citySlug}/${catSlug}`
            if (seenCityCategories.has(key)) return
            seenCityCategories.add(key)
            cityCategorySitemap.push({
                url: `https://dudit.com.br/explorar/${citySlug}/${catSlug}`,
                lastModified: now,
                changeFrequency: "daily",
                priority: 0.75,
            })
        }

        const citiesData = (citiesResponse.data || []) as any[]
        for (const store of citiesData) {
            const addr = Array.isArray(store.addresses) ? store.addresses[0] : store.addresses
            const citySlug = toCitySlug(addr?.city, addr?.state)
            if (citySlug && !seenCities.has(citySlug)) {
                seenCities.add(citySlug)
                citiesSitemap.push({
                    url: `https://dudit.com.br/explorar/${citySlug}`,
                    lastModified: now,
                    changeFrequency: "daily",
                    priority: 0.8,
                })
            }
        }

        // Derive active local city × category pages (e.g. /explorar/lucelia-sp/alimentacao)
        for (const prod of products) {
            const citySlug = toCitySlug(prod.store_city, prod.store_state)
            registerCityCategory(citySlug, prod.category_name || prod.marketplace_category_name || prod.category)
        }
        for (const srv of services) {
            const citySlug = toCitySlug(srv.store_city, srv.store_state)
            registerCityCategory(citySlug, srv.category_name || srv.marketplace_category_name || srv.category || srv.service_category)
        }
        for (const s of stores as any[]) {
            const addr = Array.isArray(s.addresses) ? s.addresses[0] : s.addresses
            const citySlug = toCitySlug(addr?.city, addr?.state)
            const partner = Array.isArray(s.partners) ? s.partners[0] : s.partners
            const cat = Array.isArray(partner?.category) ? partner.category[0] : partner?.category
            const parentCat = Array.isArray(cat?.parent) ? cat.parent[0] : cat?.parent
            registerCityCategory(citySlug, cat?.slug || cat?.name)
            registerCityCategory(citySlug, parentCat?.slug || parentCat?.name)
        }

        const completeSitemap: MetadataRoute.Sitemap = [
            ...baseUrls,
            ...productsSitemap,
            ...servicesSitemap,
            ...storesSitemap,
            ...plansSitemap,
            ...citiesSitemap,
            ...cityCategorySitemap,
        ]

        return sanitizeSitemap(completeSitemap)
    } catch (error) {
        console.error("Erro gerando sitemap:", error)
        return sanitizeSitemap(baseUrls)
    }
}
