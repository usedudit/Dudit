import type { Metadata } from "next";

const title = "Indique e Ganhe: 20% de comissão recorrente | Dudit";
const description =
    "Indique lojistas e prestadores de serviço para a Dudit. Eles ganham 15 dias grátis no primeiro plano pago e você recebe 20% de comissão recorrente.";
const url = "https://dudit.com.br/institucional/indique-e-ganhe";

export const metadata: Metadata = {
    title: { absolute: title },
    description,
    openGraph: { title, description, url, siteName: "Dudit", locale: "pt_BR", type: "website" },
    twitter: { card: "summary_large_image", title, description },
    alternates: { canonical: url },
};

export default function IndiqueEGanheLayout({ children }: { children: React.ReactNode }) {
    return children;
}
