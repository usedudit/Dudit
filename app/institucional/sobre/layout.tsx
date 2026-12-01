import type { Metadata } from "next";
import { SOBRE_FAQ, getInstitutionalFaqJsonLd } from "@/lib/constants/institutional-faq";
import { safeJsonLdStringify } from "@/lib/utils/safe-json-ld";

export const metadata: Metadata = {
    title: {
        absolute: "Sobre a Dudit: Marketplace e Gestão com 0% de Comissão",
    },
    description: "A Dudit é um marketplace com vitrine online e sistema de gestão para pequenos negócios. Conheça nossa história, valores e modelo de 0% de comissão.",
    openGraph: {
        title: "Sobre a Dudit: Marketplace e Gestão com 0% de Comissão",
        description: "A Dudit é um marketplace com vitrine online e sistema de gestão para pequenos negócios. Conheça nossa história, valores e modelo de 0% de comissão.",
        url: "https://dudit.com.br/institucional/sobre",
        siteName: "Dudit",
        locale: "pt_BR",
        type: "website",
    },
    twitter: {
        card: "summary_large_image",
        title: "Sobre a Dudit: Marketplace e Gestão com 0% de Comissão",
        description: "A Dudit é um marketplace com vitrine online e sistema de gestão para pequenos negócios. Conheça nossa história, valores e modelo de 0% de comissão.",
    },
    alternates: {
        canonical: "https://dudit.com.br/institucional/sobre",
    },
};

const sobreJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
        {
            "@type": "AboutPage",
            "@id": "https://dudit.com.br/institucional/sobre#webpage",
            url: "https://dudit.com.br/institucional/sobre",
            name: "Sobre a Dudit: Marketplace e Gestão com 0% de Comissão",
            description: "A Dudit é um marketplace com vitrine online e sistema de gestão para pequenos negócios. Conheça nossa história, valores e modelo de 0% de comissão.",
            inLanguage: "pt-BR",
            isPartOf: { "@id": "https://dudit.com.br/#website" },
            mainEntity: { "@id": "https://dudit.com.br/#organization" },
        },
        {
            "@type": "BreadcrumbList",
            "@id": "https://dudit.com.br/institucional/sobre#breadcrumb",
            itemListElement: [
                {
                    "@type": "ListItem",
                    position: 1,
                    name: "Início",
                    item: "https://dudit.com.br",
                },
                {
                    "@type": "ListItem",
                    position: 2,
                    name: "Sobre",
                    item: "https://dudit.com.br/institucional/sobre",
                },
            ],
        },
        getInstitutionalFaqJsonLd(SOBRE_FAQ, "https://dudit.com.br/institucional/sobre#faq"),
    ],
};

export default function InstitucionalSobreLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(sobreJsonLd) }}
            />
            {children}
        </>
    );
}
