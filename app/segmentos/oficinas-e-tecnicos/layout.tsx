import type { Metadata } from "next";

export const metadata: Metadata = {
    title: {
        absolute: "Ordem de Serviço Digital para Oficinas Mecânicas | Dudit",
    },
    description: "Emita ordens de serviço no celular, envie orçamentos para aprovação no WhatsApp e controle o estoque de peças com 0% de comissão.",
    openGraph: {
        title: "Ordem de Serviço Digital para Oficinas Mecânicas | Dudit",
        description: "Ordens de serviço, orçamentos pelo WhatsApp e controle de peças para oficinas e auto centers.",
        url: "https://dudit.com.br/segmentos/oficinas-e-tecnicos",
        siteName: "Dudit",
        locale: "pt_BR",
        type: "website",
    },
    twitter: {
        card: "summary_large_image",
        title: "Ordem de Serviço Digital para Oficinas Mecânicas | Dudit",
        description: "Ordem de serviço, orçamentos e controle de peças no celular.",
    },
    alternates: { canonical: "https://dudit.com.br/segmentos/oficinas-e-tecnicos" },
};

export default function OficinasETecnicosLayout({ children }: { children: React.ReactNode }) {
    return <>{children}</>;
}
