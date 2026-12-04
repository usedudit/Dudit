import type { Metadata } from "next";

const title = "Programa de afiliados Dudit: indique e ganhe 20%";
const description =
    "Indique lojistas e prestadores de serviço à Dudit. Ganhe 20% de comissão recorrente e ofereça 15 dias grátis no primeiro plano pago elegível.";
const url = "https://dudit.com.br/institucional/indique-e-ganhe";

export const metadata: Metadata = {
    title: { absolute: `${title} | Dudit` },
    description,
    openGraph: { title, description, url, siteName: "Dudit", locale: "pt_BR", type: "website" },
    twitter: { card: "summary_large_image", title, description },
    alternates: { canonical: url },
};

export default function IndiqueEGanheLayout({ children }: { children: React.ReactNode }) {
    return children;
}
