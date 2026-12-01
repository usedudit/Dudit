import { createDuditOgImage, OG_CONTENT_TYPE, OG_SIZE } from "@/lib/seo/og-image";

export const alt = "Dudit para Autônomos e Prestadores de Serviços";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function Image() {
    return createDuditOgImage({
        eyebrow: "AUTÔNOMOS E SERVIÇOS",
        title: "Orçamentos em PDF",
        highlight: "e agenda no celular",
        subtitle: "Vitrine de serviços, propostas no WhatsApp e histórico de clientes.",
        pills: ["Orçamento PDF", "Agenda online", "0% de comissão"],
        urlPath: "dudit.com.br/segmentos",
    });
}
