import { createDuditOgImage, OG_CONTENT_TYPE, OG_SIZE } from "@/lib/seo/og-image";

export const alt = "Dudit para Salões de Beleza e Barbearias";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function Image() {
    return createDuditOgImage({
        eyebrow: "SALÕES E BARBEARIAS",
        title: "Agenda online 24h",
        highlight: "direto no link da bio",
        subtitle: "Cliente marca horário sozinho, controle de equipe e vendas no caixa.",
        pills: ["Agendamento 24h", "Caixa e produtos", "0% de comissão"],
        urlPath: "dudit.com.br/segmentos",
    });
}
