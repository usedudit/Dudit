import type { Metadata } from "next";
import { VENDER_FAQ, getInstitutionalFaqJsonLd } from "@/lib/constants/institutional-faq";
import { safeJsonLdStringify } from "@/lib/utils/safe-json-ld";

const VENDER_TITLE = "Vitrine Online Grátis com 0% de Comissão | Dudit";
const VENDER_DESCRIPTION =
    "Crie sua vitrine online grátis, receba pedidos no WhatsApp e organize caixa, agenda e estoque. 0% de comissão sobre vendas. Planos a partir de R$ 0.";
const VENDER_URL = "https://dudit.com.br/institucional/vender";

export const metadata: Metadata = {
    title: {
        absolute: VENDER_TITLE,
    },
    description: VENDER_DESCRIPTION,
    openGraph: {
        title: VENDER_TITLE,
        description: VENDER_DESCRIPTION,
        url: VENDER_URL,
        siteName: "Dudit",
        locale: "pt_BR",
        type: "website",
    },
    twitter: {
        card: "summary_large_image",
        title: VENDER_TITLE,
        description: VENDER_DESCRIPTION,
    },
    alternates: {
        canonical: VENDER_URL,
    },
};

const venderJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
        {
            "@type": "WebPage",
            "@id": `${VENDER_URL}#webpage`,
            url: VENDER_URL,
            name: VENDER_TITLE,
            description: VENDER_DESCRIPTION,
            inLanguage: "pt-BR",
            isPartOf: { "@id": "https://dudit.com.br/#website" },
            about: { "@id": "https://dudit.com.br/#organization" },
        },
        {
            "@type": "BreadcrumbList",
            "@id": `${VENDER_URL}#breadcrumb`,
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
                    name: "Para quem vende",
                    item: VENDER_URL,
                },
            ],
        },
        getInstitutionalFaqJsonLd(VENDER_FAQ, `${VENDER_URL}#faq`),
    ],
};

export default function InstitucionalVenderLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(venderJsonLd) }}
            />
            {children}
        </>
    );
}
