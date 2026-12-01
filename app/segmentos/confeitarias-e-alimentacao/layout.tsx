import type { Metadata } from "next";

export const metadata: Metadata = {
    title: {
        absolute: "Cardápio Digital no WhatsApp para Confeitarias | Dudit",
    },
    description: "Monte seu cardápio digital na bio com sabores, tamanhos e adicionais e receba pedidos prontos no WhatsApp com 0% de comissão.",
    openGraph: {
        title: "Cardápio Digital no WhatsApp para Confeitarias | Dudit",
        description: "Cardápio digital com sabores, tamanhos e adicionais para pedidos organizados no WhatsApp com 0% de comissão.",
        url: "https://dudit.com.br/segmentos/confeitarias-e-alimentacao",
        siteName: "Dudit",
        locale: "pt_BR",
        type: "website",
    },
    twitter: {
        card: "summary_large_image",
        title: "Cardápio Digital no WhatsApp para Confeitarias | Dudit",
        description: "Cardápio digital na bio e pedidos no WhatsApp com 0% de comissão.",
    },
    alternates: { canonical: "https://dudit.com.br/segmentos/confeitarias-e-alimentacao" },
};

export default function ConfeitariasEAlimentacaoLayout({ children }: { children: React.ReactNode }) {
    return <>{children}</>;
}
