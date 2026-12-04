import { createDuditOgImage, OG_CONTENT_TYPE, OG_SIZE } from "@/lib/seo/og-image";

export const alt = "Programa de afiliados Dudit: 20% de comissão recorrente por indicação";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function Image() {
    return createDuditOgImage({
        eyebrow: "PROGRAMA DE INDICAÇÃO",
        title: "Indique e Ganhe",
        highlight: "20% de comissão recorrente",
        subtitle: "Indique lojistas e prestadores de serviço. Quem chega ganha 15 dias grátis no primeiro plano pago elegível.",
        pills: ["Link exclusivo", "15 dias grátis", "Pagamento por Pix"],
        urlPath: "dudit.com.br/institucional/indique-e-ganhe",
    });
}
