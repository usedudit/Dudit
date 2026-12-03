import type { Metadata } from "next";

export const metadata: Metadata = {
    title: {
        absolute: "Sistema para Autônomos e Prestadores de Serviços | Dudit",
    },
    description: "Sistema para autônomos e prestadores de serviços. Crie sua vitrine online, envie orçamentos em PDF pelo WhatsApp e organize sua agenda no celular.",
    openGraph: {
        title: "Sistema para Autônomos e Prestadores de Serviços | Dudit",
        description: "Sistema para autônomos e prestadores de serviços: vitrine online, orçamentos em PDF e agenda no celular.",
        url: "https://dudit.com.br/segmentos/autonomos-e-prestadores-de-servicos",
        siteName: "Dudit",
        locale: "pt_BR",
        type: "website",
    },
    twitter: {
        card: "summary_large_image",
        title: "Sistema para Autônomos e Prestadores de Serviços | Dudit",
        description: "Sistema para autônomos com vitrine de serviços, orçamentos em PDF e agenda online.",
    },
    alternates: { canonical: "https://dudit.com.br/segmentos/autonomos-e-prestadores-de-servicos" },
};

export default function AutonomosEPrestadoresLayout({ children }: { children: React.ReactNode }) {
    return <>{children}</>;
}
