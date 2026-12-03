import type { Metadata } from "next";

export const metadata: Metadata = {
    title: {
        absolute: "Sistema para Oficina Mecânica e Auto Center | Dudit",
    },
    description: "Sistema para oficina mecânica simples de usar no celular. Faça orçamentos pelo WhatsApp, abra ordens de serviço com fotos e controle peças e caixa.",
    openGraph: {
        title: "Sistema para Oficina Mecânica e Auto Center | Dudit",
        description: "Sistema para oficina mecânica no celular: orçamentos pelo WhatsApp, ordens de serviço com fotos e controle de peças.",
        url: "https://dudit.com.br/segmentos/oficinas-e-tecnicos",
        siteName: "Dudit",
        locale: "pt_BR",
        type: "website",
    },
    twitter: {
        card: "summary_large_image",
        title: "Sistema para Oficina Mecânica e Auto Center | Dudit",
        description: "Sistema para oficina mecânica no celular com OS, orçamentos e controle de peças.",
    },
    alternates: { canonical: "https://dudit.com.br/segmentos/oficinas-e-tecnicos" },
};

export default function OficinasETecnicosLayout({ children }: { children: React.ReactNode }) {
    return <>{children}</>;
}
