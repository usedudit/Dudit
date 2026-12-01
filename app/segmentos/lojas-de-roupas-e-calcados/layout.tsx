import type { Metadata } from "next";

export const metadata: Metadata = {
    title: "Vitrine Online e Canal de Vendas para Lojas de Roupas e Calçados | Dudit",
    description: "Venda roupas e calçados na sua cidade e em todo o Brasil com 0% de comissão, sem trocar seu sistema. Integra com Tiny ERP e Bling — e inclui grade, etiquetas e PDV se precisar.",
    openGraph: {
        title: "Vitrine Online e Canal de Vendas para Lojas de Roupas e Calçados | Dudit",
        description: "Venda roupas e calçados na sua cidade e em todo o Brasil com 0% de comissão, sem trocar seu sistema. Integra com Tiny ERP e Bling — e inclui grade, etiquetas e PDV se precisar.",
        url: "https://dudit.com.br/segmentos/lojas-de-roupas-e-calcados",
        siteName: "Dudit",
        images: [
            {
                url: "https://dudit.com.br/og-image.png",
                width: 1200,
                height: 630,
                alt: "Dudit para Lojas de Roupas e Calçados",
            },
        ],
        locale: "pt_BR",
        type: "website",
    },
    twitter: {
        card: "summary_large_image",
        title: "Vitrine Online e Canal de Vendas para Lojas de Roupas e Calçados | Dudit",
        description: "Mais um canal de vendas com 0% de comissão, integração com Tiny ERP e Bling, e grade/etiquetas inclusas se precisar.",
        images: ["https://dudit.com.br/og-image.png"],
    },
    alternates: {
        canonical: "https://dudit.com.br/segmentos/lojas-de-roupas-e-calcados",
    },
};

export default function LojasDeRoupasLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return <>{children}</>;
}

