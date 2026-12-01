import { createDuditOgImage, OG_CONTENT_TYPE, OG_SIZE } from "@/lib/seo/og-image";

export const alt = "Dudit - Vitrine online para vender com 0% de comissão";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function Image() {
    return createDuditOgImage({
        eyebrow: "VITRINE ONLINE",
        title: "Vitrine online para vender",
        highlight: "com 0% de comissão",
        subtitle: "Link na bio, pedidos no WhatsApp e sistema de gestão no mesmo lugar.",
        pills: ["A partir de R$ 0/mês", "Pedidos no WhatsApp", "Entrega local e Brasil"],
        urlPath: "dudit.com.br",
    });
}
