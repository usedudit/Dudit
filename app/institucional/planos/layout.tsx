import type { Metadata } from "next";
import { safeJsonLdStringify } from "@/lib/utils/safe-json-ld";

export const metadata: Metadata = {
    title: "Planos e Preços - Canal de Vendas com 0% de Comissão",
    description: "Planos Dudit: Começar (R$ 0), Crescer (R$ 29,90/mês) e Escalar (R$ 49,90/mês). Vitrine online com 0% de comissão, sem trocar de sistema. Integra com Tiny ERP e Bling e inclui agenda, OS e gestão opcional.",
    openGraph: {
        title: "Planos e Preços - Canal de Vendas com 0% de Comissão",
        description: "Planos Dudit: Começar (R$ 0), Crescer (R$ 29,90/mês) e Escalar (R$ 49,90/mês). Vitrine online com 0% de comissão, sem trocar de sistema. Integra com Tiny ERP e Bling e inclui agenda, OS e gestão opcional.",
        url: "https://dudit.com.br/institucional/planos",
        siteName: "Dudit",
        images: [
            {
                url: "https://dudit.com.br/og-image.png",
                width: 1200,
                height: 630,
                alt: "Planos e Preços Dudit",
            },
        ],
        locale: "pt_BR",
        type: "website",
    },
    twitter: {
        card: "summary_large_image",
        title: "Planos e Preços - Canal de Vendas com 0% de Comissão",
        description: "Planos a partir de R$ 0/mês. Vitrine online com 0% de comissão sem trocar seu sistema — e agenda, OS e gestão inclusos se precisar.",
        images: ["https://dudit.com.br/og-image.png"],
    },
    alternates: {
        canonical: "https://dudit.com.br/institucional/planos",
    },
};

const softwareApplicationJsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Dudit",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    url: "https://dudit.com.br/institucional/planos",
    offers: [
        {
            "@type": "Offer",
            name: "Plano Começar",
            price: "0.00",
            priceCurrency: "BRL",
            availability: "https://schema.org/InStock",
        },
        {
            "@type": "Offer",
            name: "Plano Crescer",
            price: "29.90",
            priceCurrency: "BRL",
            availability: "https://schema.org/InStock",
        },
        {
            "@type": "Offer",
            name: "Plano Escalar",
            price: "49.90",
            priceCurrency: "BRL",
            availability: "https://schema.org/InStock",
        },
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
                dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(softwareApplicationJsonLd) }}
            />
            {children}
        </>
    );
}

