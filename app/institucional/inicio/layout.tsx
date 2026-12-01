import type { Metadata } from "next";
import { getInstitutionalFaqJsonLd } from "@/lib/constants/institutional-faq";
import { safeJsonLdStringify } from "@/lib/utils/safe-json-ld";

export const metadata: Metadata = {
    title: {
        absolute: "Dudit | Mais um Canal de Vendas com 0% de Comissão (Local e Nacional)",
    },
    description: "Use a Dudit como vitrine online e marketplace com 0% de comissão, sem precisar trocar seu sistema atual. Integra com Tiny ERP e Bling, e inclui agenda, OS e gestão opcional.",
    openGraph: {
        title: "Dudit | Mais um Canal de Vendas com 0% de Comissão (Local e Nacional)",
        description: "Use a Dudit como vitrine online e marketplace com 0% de comissão, sem precisar trocar seu sistema atual. Integra com Tiny ERP e Bling, e inclui agenda, OS e gestão opcional.",
        url: "https://dudit.com.br/institucional/inicio",
        siteName: "Dudit",
        images: [
            {
                url: "https://dudit.com.br/og-image.png",
                width: 1200,
                height: 630,
                alt: "Dudit - Marketplace, Vitrine Online e Canal de Vendas com 0% de Comissão",
            },
        ],
        locale: "pt_BR",
        type: "website",
    },
    twitter: {
        card: "summary_large_image",
        title: "Dudit | Mais um Canal de Vendas com 0% de Comissão (Local e Nacional)",
        description: "Use a Dudit como vitrine online e marketplace com 0% de comissão, sem precisar trocar seu sistema atual. Integra com Tiny ERP e Bling, e inclui agenda, OS e gestão opcional.",
        images: ["https://dudit.com.br/og-image.png"],
    },
    alternates: {
        canonical: "https://dudit.com.br/institucional/inicio",
    },
};

export default function InstitucionalInicioLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const faqJsonLd = getInstitutionalFaqJsonLd();

    return (
        <>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(faqJsonLd) }}
            />
            {children}
        </>
    );
}
