import { notFound, redirect } from "next/navigation"
import type { Metadata } from 'next'
import { PlanDetailsPageClient } from "@/components/marketplace/PlanDetailsPage"
import { getMarketplaceRecurringPlanAction } from "@/app/actions/marketplace/recurring-subscriptions"
import { getPlanUrl } from "@/lib/utils/url-generator"
import { getCurrentUser } from "@/lib/auth/authorization"
import { safeJsonLdStringify } from "@/lib/utils/safe-json-ld"
import { absoluteAsset } from "@/lib/assets/static-assets"
import { getUserSessionData } from "@/lib/data/user"
import { getSponsoredAdsForSlot } from "@/app/actions/marketplace/ads"
import MarketplaceFooter from "@/components/marketplace/MarketplaceFooter"

export const dynamic = 'force-dynamic'
export const dynamicParams = true

export async function generateMetadata({ params }: { params: Promise<{ slug: string; cidadeUf: string; id: string }> }): Promise<Metadata> {
    const { id } = await params
    const plan = await getMarketplaceRecurringPlanAction(id)

    if (!plan) {
        return { title: 'Assinatura não encontrada' }
    }

    const p = plan.partners || {}
    const storeAddress = (plan as any)?.stores?.addresses?.[0] || p?.addresses?.[0] || {}
    const city = (p as any)?.city || storeAddress?.city || "Brasil"
    const state = (p as any)?.state || storeAddress?.state || ""
    const locationLabel = city !== "Brasil" && state ? `${city}, ${state}` : city

    const planUrl = `https://dudit.com.br${getPlanUrl(plan)}`

    const title = `${plan.name} | Assinatura em ${locationLabel} | Dudit`
    const description = `${plan.description || `Assine ${plan.name} em ${locationLabel}. Cancele a qualquer momento na Dudit!`}`.slice(0, 160)

    const imgUrl = (plan.images && plan.images[0]) || p?.store_image_url || absoluteAsset('/images/Logo.png')

    return {
        title,
        description,
        keywords: [
            plan.name,
            `assinatura ${plan.name}`,
            `${plan.name} em ${city}`,
            `assinaturas em ${city}`,
            "dudit",
        ],
        robots: {
            index: true,
            follow: true,
            googleBot: {
                index: true,
                follow: true,
                "max-image-preview": "large",
                "max-snippet": -1,
                "max-video-preview": -1,
            },
        },
        alternates: { canonical: planUrl },
        openGraph: {
            title,
            description,
            url: planUrl,
            siteName: 'Dudit',
            images: [
                {
                    url: imgUrl,
                    width: 1200,
                    height: 630,
                    alt: `Assinatura ${plan.name} em ${city}`,
                },
            ],
            locale: 'pt_BR',
            type: 'website',
        },
        twitter: {
            card: 'summary_large_image',
            title,
            description,
            images: [imgUrl],
        },
    }
}

export default async function PlanDetailsPage({
    params,
}: {
    params: Promise<{ slug: string; cidadeUf: string; id: string }>
}) {
    const { id, slug: currentSlug, cidadeUf: currentCidadeUf } = await params

    const [user, plan] = await Promise.all([
        getCurrentUser(),
        getMarketplaceRecurringPlanAction(id),
    ])

    if (!plan) {
        notFound()
    }

    const sessionData = user ? await getUserSessionData(user.id) : null
    const userProfile = sessionData?.profile ? {
        full_name: sessionData.profile.full_name,
        address: sessionData.profile.city ? `${sessionData.profile.city} - ${sessionData.profile.state}` : null,
        latitude: sessionData.profile.latitude,
        longitude: sessionData.profile.longitude,
        city: sessionData.profile.city,
        state: sessionData.profile.state,
        avatar_url: sessionData.profile.avatar_url || null
    } : null
    const cartCount = sessionData?.cartCount || 0

    // Canonical URL redirect
    const correctUrl = getPlanUrl(plan)
    const currentPath = `/${currentCidadeUf}/${currentSlug}/sub/${id}`
    if (currentPath !== correctUrl) {
        const isCurrentlyDetailed = currentCidadeUf !== 'vitrine' && currentCidadeUf !== 'brasil'
        const isNewOneGeneric = correctUrl.includes('/vitrine/sub/') || correctUrl.includes('/brasil/sub/')
        if (!(isCurrentlyDetailed && isNewOneGeneric)) {
            redirect(correctUrl)
        }
    }

    const partner = plan.partners || {}

    const detailAds = await getSponsoredAdsForSlot("detail", {
        lat: userProfile?.latitude ?? null,
        lng: userProfile?.longitude ?? null,
        citySlug: currentCidadeUf,
        city: userProfile?.city ?? null,
        state: userProfile?.state ?? currentCidadeUf.split("-").pop()?.toUpperCase() ?? null,
    })
    const detailAd = detailAds[0] ?? null

    // Schema.org JSON-LD for Product/Service/Plan
    const storeAddr = (plan as any)?.stores?.addresses?.[0] || partner?.addresses?.[0] || {}
    const planCity = (partner as any)?.city || storeAddr?.city || "Brasil"
    const planState = (partner as any)?.state || storeAddr?.state || ""
    const planStoreName = (plan as any)?.stores?.name || partner?.store_name || "Dudit"

    const schemaJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: plan.name,
        description: plan.description || `Plano de assinatura ${plan.name} disponível em ${planCity} na Dudit.`,
        image: (plan.images && plan.images[0]) || partner?.store_image_url || absoluteAsset('/images/Logo.png'),
        keywords: `${plan.name}, assinatura em ${planCity}, planos em ${planCity}, dudit`,
        offers: {
            '@type': 'Offer',
            url: `https://dudit.com.br${getPlanUrl(plan)}`,
            priceCurrency: 'BRL',
            price: plan.price,
            availability: 'https://schema.org/InStock',
            areaServed: planCity === 'Brasil'
                ? { '@type': 'Country', name: 'Brasil' }
                : { '@type': 'City', name: planState ? `${planCity}, ${planState}` : planCity },
            seller: {
                '@type': 'Organization',
                name: planStoreName,
            },
        },
    }

    return (
        <div className="bg-white min-h-screen font-sans text-brand-dark flex flex-col">
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(schemaJsonLd) }}
            />

            <PlanDetailsPageClient
                plan={plan}
                currentUserId={user?.id || null}
                userProfile={userProfile}
                cartCount={cartCount}
                sponsoredAd={detailAd}
                orderFlow={plan.orderFlow}
            />

            <MarketplaceFooter />
        </div>
    )
}
