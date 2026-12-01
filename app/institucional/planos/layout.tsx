import type { Metadata } from "next";
import { PLANOS_FAQ, getInstitutionalFaqJsonLd } from "@/lib/constants/institutional-faq";
import { safeJsonLdStringify } from "@/lib/utils/safe-json-ld";

export const metadata: Metadata = {
    title: {
        absolute: "Planos e Preços Dudit: Comece Grátis com 0% de Comissão",
    },
    description: "A Dudit é um marketplace com vitrine online e sistema de gestão para pequenos negócios. Planos de R$ 0 a R$ 49,90/mês com 0% de comissão.",
    openGraph: {
        title: "Planos e Preços Dudit: Comece Grátis com 0% de Comissão",
        description: "A Dudit é um marketplace com vitrine online e sistema de gestão para pequenos negócios. Planos de R$ 0 a R$ 49,90/mês com 0% de comissão.",
        url: "https://dudit.com.br/institucional/planos",
        siteName: "Dudit",
        locale: "pt_BR",
        type: "website",
    },
    twitter: {
        card: "summary_large_image",
        title: "Planos e Preços Dudit: Comece Grátis com 0% de Comissão",
        description: "A Dudit é um marketplace com vitrine online e sistema de gestão para pequenos negócios. Planos de R$ 0 a R$ 49,90/mês com 0% de comissão.",
    },
    alternates: {
        canonical: "https://dudit.com.br/institucional/planos",
    },
};

const planosJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
        {
            "@type": "SoftwareApplication",
            "@id": "https://dudit.com.br/institucional/planos#software",
            name: "Dudit",
            applicationCategory: "BusinessApplication",
            operatingSystem: "Web, Android, iOS",
            url: "https://dudit.com.br/institucional/planos",
            description: "A Dudit é um marketplace com vitrine online e sistema de gestão para pequenos negócios.",
            publisher: { "@id": "https://dudit.com.br/#organization" },
            offers: [
                {
                    "@type": "Offer",
                    name: "Plano Grátis",
                    price: "0.00",
                    priceCurrency: "BRL",
                    availability: "https://schema.org/InStock",
                    url: "https://dudit.com.br/auth/login?mode=partner&plan=free",
                },
                {
                    "@type": "Offer",
                    name: "Plano Crescer",
                    price: "29.90",
                    priceCurrency: "BRL",
                    availability: "https://schema.org/InStock",
                    url: "https://dudit.com.br/auth/login?mode=partner&plan=crescer",
                },
                {
                    "@type": "Offer",
                    name: "Plano Escalar",
                    price: "49.90",
                    priceCurrency: "BRL",
                    availability: "https://schema.org/InStock",
                    url: "https://dudit.com.br/auth/login?mode=partner&plan=escalar",
                },
            ],
        },
        {
            "@type": "BreadcrumbList",
            "@id": "https://dudit.com.br/institucional/planos#breadcrumb",
            itemListElement: [
                { "@type": "ListItem", position: 1, name: "Início", item: "https://dudit.com.br" },
                { "@type": "ListItem", position: 2, name: "Planos", item: "https://dudit.com.br/institucional/planos" },
            ],
        },
        getInstitutionalFaqJsonLd(PLANOS_FAQ, "https://dudit.com.br/institucional/planos#faq"),
    ],
};

export default function InstitucionalPlanosLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(planosJsonLd) }}
            />
            {children}
        </>
    );
}
