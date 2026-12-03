import type { Metadata } from "next";

export const metadata: Metadata = {
    title: {
        absolute: "Sistema para Salão de Beleza e Barbearia | Dudit",
    },
    description: "Sistema de agendamento para salão de beleza e barbearia. Agenda online 24h na bio, controle de equipe, comissões e venda de produtos no caixa.",
    openGraph: {
        title: "Sistema para Salão de Beleza e Barbearia | Dudit",
        description: "Sistema de agendamento online 24h, controle de equipe, comissões e caixa para salões e barbearias.",
        url: "https://dudit.com.br/segmentos/saloes-e-barbearias",
        siteName: "Dudit",
        locale: "pt_BR",
        type: "website",
    },
    twitter: {
        card: "summary_large_image",
        title: "Sistema para Salão de Beleza e Barbearia | Dudit",
        description: "Sistema de agendamento online 24h para salões de beleza e barbearias.",
    },
    alternates: { canonical: "https://dudit.com.br/segmentos/saloes-e-barbearias" },
};

export default function SaloesEBarbeariasLayout({ children }: { children: React.ReactNode }) {
    return <>{children}</>;
}
