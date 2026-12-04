import { createDuditOgImage, OG_CONTENT_TYPE, OG_SIZE } from "@/lib/seo/og-image";

export const alt = "Termos do programa Indique e Ganhe da Dudit";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function Image() {
    return createDuditOgImage({
        eyebrow: "PROGRAMA DE INDICAÇÃO",
        title: "Termos do programa",
        highlight: "Indique e Ganhe",
        subtitle: "Regras de participação, indicações, comissões e pagamentos por Pix.",
        pills: ["Participação", "Comissões", "Pagamento"],
        urlPath: "dudit.com.br/institucional/indique-e-ganhe/termos",
    });
}
