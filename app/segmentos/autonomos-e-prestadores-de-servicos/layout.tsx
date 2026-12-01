import type { Metadata } from "next";

export const metadata: Metadata = {
    title: {
        absolute: "Orçamentos e Agenda para Autônomos e Serviços | Dudit",
    },
    description: "Monte sua vitrine de serviços, envie orçamentos em PDF pelo WhatsApp e organize sua agenda no celular com 0% de comissão.",
    openGraph: {
        title: "Orçamentos e Agenda para Autônomos e Serviços | Dudit",
        description: "Vitrine de serviços, orçamentos em PDF e agenda online para autônomos e prestadores de serviço.",
        url: "https://dudit.com.br/segmentos/autonomos-e-prestadores-de-servicos",
        siteName: "Dudit",
        locale: "pt_BR",
        type: "website",
    },
    twitter: {
        card: "summary_large_image",
        title: "Orçamentos e Agenda para Autônomos e Serviços | Dudit",
        description: "Orçamentos em PDF, agenda online e vitrine de serviços sem comissão.",
    },
    alternates: { canonical: "https://dudit.com.br/segmentos/autonomos-e-prestadores-de-servicos" },
};

export default function AutonomosEPrestadoresLayout({ children }: { children: React.ReactNode }) {
    return <>{children}</>;
}
