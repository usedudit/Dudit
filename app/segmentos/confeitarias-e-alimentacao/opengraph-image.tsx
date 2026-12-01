import { createDuditOgImage, OG_CONTENT_TYPE, OG_SIZE } from "@/lib/seo/og-image";

export const alt = "Dudit para Confeitarias, Docerias e Marmitas";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function Image() {
    return createDuditOgImage({
        eyebrow: "CONFEITARIAS E ALIMENTAÇÃO",
        title: "Cardápio digital na bio",
        highlight: "e pedidos no WhatsApp",
        subtitle: "Sabores, tamanhos e adicionais organizados com 0% de comissão.",
        pills: ["Cardápio digital", "0% de comissão", "Sem fidelidade"],
        urlPath: "dudit.com.br/segmentos",
    });
}
