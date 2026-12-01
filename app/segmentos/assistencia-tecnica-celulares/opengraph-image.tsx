import { createDuditOgImage, OG_CONTENT_TYPE, OG_SIZE } from "@/lib/seo/og-image";

export const alt = "Dudit para Assistência Técnica de Celulares e TI";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function Image() {
    return createDuditOgImage({
        eyebrow: "ASSISTÊNCIA TÉCNICA",
        title: "Ordem de serviço com fotos",
        highlight: "na entrada da bancada",
        subtitle: "Orçamento pelo WhatsApp, baixa de peças e histórico de garantia.",
        pills: ["Fotos de entrada", "Orçamento WhatsApp", "Baixa de peças"],
        urlPath: "dudit.com.br/segmentos",
    });
}
