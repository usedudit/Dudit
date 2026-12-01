import type { Metadata } from "next";
import { SEGMENTOS_FAQ, getInstitutionalFaqJsonLd } from "@/lib/constants/institutional-faq";
import { safeJsonLdStringify } from "@/lib/utils/safe-json-ld";

export const metadata: Metadata = {
    title: {
        absolute: "Soluções por Segmento para Pequenos Negócios | Dudit",
    },
    description: "A Dudit é um marketplace com vitrine online e sistema de gestão para pequenos negócios. Veja soluções para lojas, salões, oficinas e autônomos.",
    openGraph: {
        title: "Soluções por Segmento para Pequenos Negócios | Dudit",
        description: "A Dudit é um marketplace com vitrine online e sistema de gestão para pequenos negócios. Veja soluções para lojas, salões, oficinas e autônomos.",
        url: "https://dudit.com.br/institucional/segmentos",
        siteName: "Dudit",
        locale: "pt_BR",
        type: "website",
    },
    twitter: {
        card: "summary_large_image",
        title: "Soluções por Segmento para Pequenos Negócios | Dudit",
        description: "A Dudit é um marketplace com vitrine online e sistema de gestão para pequenos negócios. Veja soluções para lojas, salões, oficinas e autônomos.",
    },
    alternates: {
        canonical: "https://dudit.com.br/institucional/segmentos",
    },
};

const segmentosJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
        {
            "@type": "CollectionPage",
            "@id": "https://dudit.com.br/institucional/segmentos#webpage",
            url: "https://dudit.com.br/institucional/segmentos",
            name: "Soluções por Segmento para Pequenos Negócios | Dudit",
            description: "A Dudit é um marketplace com vitrine online e sistema de gestão para pequenos negócios. Veja soluções para lojas, salões, oficinas e autônomos.",
            inLanguage: "pt-BR",
            isPartOf: { "@id": "https://dudit.com.br/#website" },
            about: { "@id": "https://dudit.com.br/#organization" },
        },
        {
            "@type": "BreadcrumbList",
            "@id": "https://dudit.com.br/institucional/segmentos#breadcrumb",
            itemListElement: [
                { "@type": "ListItem", position: 1, name: "Início", item: "https://dudit.com.br" },
                { "@type": "ListItem", position: 2, name: "Segmentos", item: "https://dudit.com.br/institucional/segmentos" },
            ],
        },
        {
            "@type": "ItemList",
            "@id": "https://dudit.com.br/institucional/segmentos#list",
            name: "Segmentos atendidos pela Dudit",
            itemListElement: [
                { "@type": "ListItem", position: 1, name: "Lojas de roupas e calçados", url: "https://dudit.com.br/segmentos/lojas-de-roupas-e-calcados" },
                { "@type": "ListItem", position: 2, name: "Salões de beleza e barbearias", url: "https://dudit.com.br/segmentos/saloes-e-barbearias" },
                { "@type": "ListItem", position: 3, name: "Oficinas mecânicas e auto centers", url: "https://dudit.com.br/segmentos/oficinas-e-tecnicos" },
                { "@type": "ListItem", position: 4, name: "Assistência técnica de celulares", url: "https://dudit.com.br/segmentos/assistencia-tecnica-celulares" },
                { "@type": "ListItem", position: 5, name: "Confeitarias, docerias e marmitas", url: "https://dudit.com.br/segmentos/confeitarias-e-alimentacao" },
                { "@type": "ListItem", position: 6, name: "Autônomos e prestadores de serviço", url: "https://dudit.com.br/segmentos/autonomos-e-prestadores-de-servicos" },
            ],
        },
        getInstitutionalFaqJsonLd(SEGMENTOS_FAQ, "https://dudit.com.br/institucional/segmentos#faq"),
    ],
};

export default function InstitucionalSegmentosLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(segmentosJsonLd) }}
            />
            {children}
        </>
    );
}
