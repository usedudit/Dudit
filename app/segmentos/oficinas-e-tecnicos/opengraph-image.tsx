import { createDuditOgImage, OG_CONTENT_TYPE, OG_SIZE } from "@/lib/seo/og-image";

export const alt = "Dudit para Oficinas Mecânicas e Auto Centers";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function Image() {
    return createDuditOgImage({
        eyebrow: "OFICINAS E AUTO CENTERS",
        title: "Ordem de serviço e orçamentos",
        highlight: "sem papelada no celular",
        subtitle: "Aprovação pelo WhatsApp, controle de peças e comissões da equipe.",
        pills: ["OS digital", "Aprovação WhatsApp", "Controle de peças"],
        urlPath: "dudit.com.br/segmentos",
    });
}
