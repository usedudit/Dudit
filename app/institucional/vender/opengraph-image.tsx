import { createDuditOgImage, OG_CONTENT_TYPE, OG_SIZE } from "@/lib/seo/og-image";

export const alt = "Dudit - Vitrine online grátis com 0% de comissão";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function Image() {
    return createDuditOgImage({
        eyebrow: "PARA QUEM VENDE",
        title: "Vitrine online grátis",
        highlight: "com 0% de comissão",
        subtitle: "Link na bio, pedidos no WhatsApp e gestão do dia a dia em um só lugar.",
        pills: ["Planos a partir de R$ 0", "Pedidos no WhatsApp", "Caixa, estoque e agenda"],
        urlPath: "dudit.com.br/institucional/vender",
    });
}
