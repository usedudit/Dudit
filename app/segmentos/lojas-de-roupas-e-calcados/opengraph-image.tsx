import { createDuditOgImage, OG_CONTENT_TYPE, OG_SIZE } from "@/lib/seo/og-image";

export const alt = "Dudit para Lojas de Roupas e Calçados";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function Image() {
    return createDuditOgImage({
        eyebrow: "LOJAS DE ROUPAS E CALÇADOS",
        title: "Vitrine na bio e grade",
        highlight: "de cor e tamanho",
        subtitle: "Vitrine na bio, grade de cor e tamanho, etiquetas e caixa no celular.",
        pills: ["0% de comissão", "Grade P/M/G", "Vitrine + Caixa"],
        urlPath: "dudit.com.br/segmentos",
    });
}
