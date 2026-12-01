import type { Metadata } from "next";
import { getInstitutionalFaqJsonLd } from "@/lib/constants/institutional-faq";
import { safeJsonLdStringify } from "@/lib/utils/safe-json-ld";

export const metadata: Metadata = {
    title: {
        absolute: "Sobre a Dudit | Marketplace e Canal de Vendas com 0% de Comissão",
    },
    description: "Conheça a Dudit: marketplace e vitrine online com 0% de comissão para vender na sua cidade ou em todo o Brasil sem precisar trocar de sistema. Agenda, OS e ERP inclusos se precisar.",
    openGraph: {
        title: "Sobre a Dudit | Marketplace e Canal de Vendas com 0% de Comissão",
        description: "Conheça a Dudit: marketplace e vitrine online com 0% de comissão para vender na sua cidade ou em todo o Brasil sem precisar trocar de sistema. Agenda, OS e ERP inclusos se precisar.",
        url: "https://dudit.com.br/institucional/sobre",
        siteName: "Dudit",
        images: [
            {
                url: "https://dudit.com.br/og-image.png",
                width: 1200,
                height: 630,
                alt: "Sobre a Dudit - Marketplace e Canal de Vendas com 0% de Comissão",
            },
        ],
        locale: "pt_BR",
        type: "website",
    },
    twitter: {
        card: "summary_large_image",
        title: "Sobre a Dudit | Marketplace e Canal de Vendas com 0% de Comissão",
        description: "Conheça a Dudit: marketplace e vitrine online com 0% de comissão para vender na sua cidade ou em todo o Brasil sem precisar trocar de sistema. Agenda, OS e ERP inclusos se precisar.",
        images: ["https://dudit.com.br/og-image.png"],
    },
    alternates: {
        canonical: "https://dudit.com.br/institucional/sobre",
    },
};

export default function InstitucionalSobreLayout({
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
