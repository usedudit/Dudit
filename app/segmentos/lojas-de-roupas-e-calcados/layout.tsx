import type { Metadata } from "next";

export const metadata: Metadata = {
    title: {
        absolute: "Vitrine e Grade para Lojas de Roupas e Calçados | Dudit",
    },
    description: "Catálogo na bio, grade de cor e tamanho, etiquetas com código de barras e integração com Tiny e Bling. Venda na cidade e no Brasil com 0% de comissão.",
    openGraph: {
        title: "Vitrine e Grade para Lojas de Roupas e Calçados | Dudit",
        description: "Catálogo na bio, grade de cor e tamanho, etiquetas com código de barras e integração com Tiny e Bling.",
        url: "https://dudit.com.br/segmentos/lojas-de-roupas-e-calcados",
        siteName: "Dudit",
        locale: "pt_BR",
        type: "website",
    },
    twitter: {
        card: "summary_large_image",
        title: "Vitrine e Grade para Lojas de Roupas e Calçados | Dudit",
        description: "Catálogo na bio, grade de cor e tamanho e venda com 0% de comissão.",
    },
    alternates: { canonical: "https://dudit.com.br/segmentos/lojas-de-roupas-e-calcados" },
};

export default function LojasDeRoupasLayout({ children }: { children: React.ReactNode }) {
    return <>{children}</>;
}
