import { createDuditOgImage, OG_CONTENT_TYPE, OG_SIZE } from "@/lib/seo/og-image";

export const alt = "Segmentos atendidos pela Dudit";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function Image() {
    return createDuditOgImage({
        eyebrow: "SEGMENTOS",
        title: "Vitrine online e gestão",
        highlight: "feitas para o seu ramo",
        subtitle: "Lojas de roupas, salões, barbearias, oficinas, confeitarias e autônomos.",
        pills: ["Comércios e serviços", "0% de comissão", "Comece grátis"],
        urlPath: "dudit.com.br/institucional/segmentos",
    });
}
