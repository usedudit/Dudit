import type { Metadata } from "next";

export const metadata: Metadata = {
    title: {
        absolute: "Sistema para Assistência Técnica de Celulares | Dudit",
    },
    description: "Sistema para assistência técnica de celulares e informática. Registre entrada com fotos, envie orçamento no WhatsApp e controle peças e garantia.",
    openGraph: {
        title: "Sistema para Assistência Técnica de Celulares | Dudit",
        description: "Sistema para assistência técnica de celulares: ordem de serviço com fotos, orçamento no WhatsApp e estoque de peças.",
        url: "https://dudit.com.br/segmentos/assistencia-tecnica-celulares",
        siteName: "Dudit",
        locale: "pt_BR",
        type: "website",
    },
    twitter: {
        card: "summary_large_image",
        title: "Sistema para Assistência Técnica de Celulares | Dudit",
        description: "Sistema para assistência técnica com fotos na entrada, orçamento no WhatsApp e peças.",
    },
    alternates: { canonical: "https://dudit.com.br/segmentos/assistencia-tecnica-celulares" },
};

export default function AssistenciaTecnicaLayout({ children }: { children: React.ReactNode }) {
    return <>{children}</>;
}
