import type { Metadata } from "next";

export const metadata: Metadata = {
    title: {
        absolute: "Ordem de Serviço com Fotos para Assistência | Dudit",
    },
    description: "Ficha de entrada com fotos do aparelho, orçamento com aprovação no WhatsApp e baixa automática de peças para assistências técnicas.",
    openGraph: {
        title: "Ordem de Serviço com Fotos para Assistência | Dudit",
        description: "Ordem de serviço com fotos, aprovação pelo WhatsApp e controle de peças para assistências técnicas.",
        url: "https://dudit.com.br/segmentos/assistencia-tecnica-celulares",
        siteName: "Dudit",
        locale: "pt_BR",
        type: "website",
    },
    twitter: {
        card: "summary_large_image",
        title: "Ordem de Serviço com Fotos para Assistência | Dudit",
        description: "Ficha de entrada com fotos, orçamento no WhatsApp e estoque de peças.",
    },
    alternates: { canonical: "https://dudit.com.br/segmentos/assistencia-tecnica-celulares" },
};

export default function AssistenciaTecnicaLayout({ children }: { children: React.ReactNode }) {
    return <>{children}</>;
}
