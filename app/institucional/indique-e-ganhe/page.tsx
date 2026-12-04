import { REFERRAL_FAQ, getInstitutionalFaqJsonLd } from "@/lib/constants/institutional-faq";
import { safeJsonLdStringify } from "@/lib/utils/safe-json-ld";
import IndiqueEGanheContent from "./IndiqueEGanheContent";

const url = "https://dudit.com.br/institucional/indique-e-ganhe";
const title = "Programa de afiliados Dudit: indique e ganhe 20% | Dudit";
const description = "Indique lojistas e prestadores de serviço à Dudit. Ganhe 20% de comissão recorrente e ofereça 15 dias grátis no primeiro plano pago elegível.";

const referralJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
        {
            "@type": "WebPage",
            "@id": `${url}#webpage`,
            url,
            name: title,
            description,
            inLanguage: "pt-BR",
            isPartOf: { "@id": "https://dudit.com.br/#website" },
            about: { "@id": "https://dudit.com.br/#organization" },
        },
        {
            "@type": "BreadcrumbList",
            "@id": `${url}#breadcrumb`,
            itemListElement: [
                { "@type": "ListItem", position: 1, name: "Início", item: "https://dudit.com.br" },
                { "@type": "ListItem", position: 2, name: "Para quem vende", item: "https://dudit.com.br/institucional/vender" },
                { "@type": "ListItem", position: 3, name: "Indique e Ganhe", item: url },
            ],
        },
        getInstitutionalFaqJsonLd(REFERRAL_FAQ, `${url}#faq`),
    ],
};

export default function IndiqueEGanhePage() {
    return (
        <>
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(referralJsonLd) }} />
            <IndiqueEGanheContent />
        </>
    );
}
