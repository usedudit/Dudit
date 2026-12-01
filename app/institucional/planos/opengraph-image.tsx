import { createDuditOgImage, OG_CONTENT_TYPE, OG_SIZE } from "@/lib/seo/og-image";

export const alt = "Planos e preços Dudit a partir de R$ 0/mês";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function Image() {
    return createDuditOgImage({
        eyebrow: "PLANOS E PREÇOS",
        title: "Planos a partir de R$ 0/mês",
        highlight: "com 0% de comissão",
        subtitle: "Grátis (R$ 0), Crescer (R$ 29,90) e Escalar (R$ 49,90). Sem fidelidade.",
        pills: ["Grátis · R$ 0", "Crescer · R$ 29,90", "Escalar · R$ 49,90"],
        urlPath: "dudit.com.br/institucional/planos",
    });
}
