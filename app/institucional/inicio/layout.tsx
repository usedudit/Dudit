import type { Metadata } from "next";
import { HOME_FAQ, getInstitutionalFaqJsonLd } from "@/lib/constants/institutional-faq";
import { safeJsonLdStringify } from "@/lib/utils/safe-json-ld";

export const metadata: Metadata = {
    title: {
        absolute: "Vitrine Online Grátis com 0% de Comissão | Dudit",
    },
    description: "A Dudit é um marketplace com vitrine online e sistema de gestão para pequenos negócios. Venda no WhatsApp e no Brasil com 0% de comissão.",
    openGraph: {
        title: "Vitrine Online Grátis com 0% de Comissão | Dudit",
        description: "A Dudit é um marketplace com vitrine online e sistema de gestão para pequenos negócios. Venda no WhatsApp e no Brasil com 0% de comissão.",
        url: "https://dudit.com.br/institucional/inicio",
        siteName: "Dudit",
        locale: "pt_BR",
        type: "website",
    },
    twitter: {
        card: "summary_large_image",
        title: "Vitrine Online Grátis com 0% de Comissão | Dudit",
        description: "A Dudit é um marketplace com vitrine online e sistema de gestão para pequenos negócios. Venda no WhatsApp e no Brasil com 0% de comissão.",
    },
    alternates: {
        canonical: "https://dudit.com.br/institucional/inicio",
    },
};

const inicioJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
        {
            "@type": "WebPage",
            "@id": "https://dudit.com.br/institucional/inicio#webpage",
            url: "https://dudit.com.br/institucional/inicio",
            name: "Vitrine Online Grátis com 0% de Comissão | Dudit",
            description: "A Dudit é um marketplace com vitrine online e sistema de gestão para pequenos negócios. Venda no WhatsApp e no Brasil com 0% de comissão.",
            inLanguage: "pt-BR",
            isPartOf: { "@id": "https://dudit.com.br/#website" },
            about: { "@id": "https://dudit.com.br/#organization" },
        },
        getInstitutionalFaqJsonLd(HOME_FAQ, "https://dudit.com.br/institucional/inicio#faq"),
    ],
};

export default function InstitucionalInicioLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(inicioJsonLd) }}
            />
            {children}
        </>
    );
}
