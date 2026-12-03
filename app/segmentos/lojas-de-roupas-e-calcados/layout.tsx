import type { Metadata } from "next";

export const metadata: Metadata = {
    title: {
        absolute: "Sistema para Loja de Roupas e Calçados | Dudit",
    },
    description: "Sistema para loja de roupas e calçados com vitrine online, grade de cor e tamanho, etiquetas com código de barras, caixa no celular e 0% de comissão.",
    openGraph: {
        title: "Sistema para Loja de Roupas e Calçados | Dudit",
        description: "Sistema para loja de roupas e calçados: catálogo na bio, grade de cor e tamanho, etiquetas e caixa no celular.",
        url: "https://dudit.com.br/segmentos/lojas-de-roupas-e-calcados",
        siteName: "Dudit",
        locale: "pt_BR",
        type: "website",
    },
    twitter: {
        card: "summary_large_image",
        title: "Sistema para Loja de Roupas e Calçados | Dudit",
        description: "Sistema para loja de roupas com vitrine na bio, grade de tamanhos e caixa no celular.",
    },
    alternates: { canonical: "https://dudit.com.br/segmentos/lojas-de-roupas-e-calcados" },
};

export default function LojasDeRoupasLayout({ children }: { children: React.ReactNode }) {
    return <>{children}</>;
}
