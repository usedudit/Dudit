import type { Metadata } from "next";

export const metadata: Metadata = {
    title: {
        absolute: "Sistema para Confeitaria, Doceria e Alimentação | Dudit",
    },
    description: "Sistema e cardápio digital para confeitaria, doceria e marmitaria. Receba encomendas prontas no WhatsApp com sabores, adicionais e 0% de comissão.",
    openGraph: {
        title: "Sistema para Confeitaria, Doceria e Alimentação | Dudit",
        description: "Sistema e cardápio digital com sabores, tamanhos e adicionais para receber encomendas no WhatsApp com 0% de comissão.",
        url: "https://dudit.com.br/segmentos/confeitarias-e-alimentacao",
        siteName: "Dudit",
        locale: "pt_BR",
        type: "website",
    },
    twitter: {
        card: "summary_large_image",
        title: "Sistema para Confeitaria, Doceria e Alimentação | Dudit",
        description: "Sistema e cardápio digital na bio com pedidos prontos no WhatsApp.",
    },
    alternates: { canonical: "https://dudit.com.br/segmentos/confeitarias-e-alimentacao" },
};

export default function ConfeitariasEAlimentacaoLayout({ children }: { children: React.ReactNode }) {
    return <>{children}</>;
}
