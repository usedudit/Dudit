import type { Metadata } from "next";

export const metadata: Metadata = {
    title: {
        absolute: "Agenda Online para Salões e Barbearias | Dudit",
    },
    description: "Agenda online 24h no link da bio, controle de horários da equipe, comissões e venda de produtos no caixa com 0% de comissão.",
    openGraph: {
        title: "Agenda Online para Salões e Barbearias | Dudit",
        description: "Agenda online 24h, controle de equipe e venda de produtos no caixa para salões e barbearias.",
        url: "https://dudit.com.br/segmentos/saloes-e-barbearias",
        siteName: "Dudit",
        locale: "pt_BR",
        type: "website",
    },
    twitter: {
        card: "summary_large_image",
        title: "Agenda Online para Salões e Barbearias | Dudit",
        description: "Cliente marca horário online 24h direto pelo link da bio.",
    },
    alternates: { canonical: "https://dudit.com.br/segmentos/saloes-e-barbearias" },
};

export default function SaloesEBarbeariasLayout({ children }: { children: React.ReactNode }) {
    return <>{children}</>;
}
