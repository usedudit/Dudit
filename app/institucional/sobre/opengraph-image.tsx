import { createDuditOgImage, OG_CONTENT_TYPE, OG_SIZE } from "@/lib/seo/og-image";

export const alt = "Sobre a Dudit - Marketplace e gestão para pequenos negócios";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function Image() {
    return createDuditOgImage({
        eyebrow: "SOBRE A DUDIT",
        title: "Marketplace e gestão",
        highlight: "para pequenos negócios",
        subtitle: "Vitrine online com mensalidade fixa, contato direto e 0% de comissão.",
        pills: ["0% de comissão", "Contato direto", "Sem fidelidade"],
        urlPath: "dudit.com.br/institucional/sobre",
    });
}
