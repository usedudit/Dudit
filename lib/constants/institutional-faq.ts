export interface InstitutionalFaqItem {
    question: string;
    answer: string;
}

export const INSTITUTIONAL_FAQ: InstitutionalFaqItem[] = [
    {
        question: "A Dudit atende apenas negócios locais ou funciona em todo o Brasil?",
        answer: "A Dudit opera em todo o território nacional. A plataforma foi desenvolvida tanto para vendas de proximidade (com retirada no balcão físico ou entrega local via motoboy) quanto para vendas e envios nacionais para qualquer estado e CEP do Brasil através de integrações com transportadoras e Correios com cálculo automático de frete."
    },
    {
        question: "A Dudit cobra comissão sobre as vendas realizadas?",
        answer: "Não. A Dudit opera com 0% de comissão por venda. Diferente dos marketplaces tradicionais que cobram percentuais sobre o seu faturamento, na Dudit a plataforma é remunerada apenas pela assinatura do plano. Caso você utilize pagamento online integrado, aplicam-se somente as taxas do meio de pagamento escolhido."
    },
    {
        question: "Já tenho sistema (ERP) na minha loja. Preciso trocar para vender na Dudit?",
        answer: "Não precisa trocar nem migrar nada. A Dudit funciona perfeitamente apenas como marketplace, vitrine online e mais um canal de vendas com 0% de comissão, somando ao sistema que você já usa no dia a dia. Se você utiliza Tiny ERP ou Bling, ainda pode conectar via integração nativa para sincronizar estoque e exportar pedidos automaticamente. As ferramentas de ERP da Dudit (PDV, estoque e financeiro) ficam inclusas como um bônus opcional, caso um dia você precise."
    },
    {
        question: "Como vender pelo WhatsApp usando a Dudit?",
        answer: "Ao criar sua loja gratuita na Dudit, você cadastra seus produtos ou serviços e recebe um link próprio de catálogo digital para compartilhar na bio do Instagram e no WhatsApp. O cliente escolhe itens, variações e entrega direto na vitrine e envia o pedido organizado no seu WhatsApp — ou finaliza pelo checkout integrado — mantendo o seu estoque atualizado automaticamente."
    },
    {
        question: "A Dudit é um marketplace ou um sistema de gestão (ERP)?",
        answer: "A Dudit é, antes de tudo, um marketplace e vitrine online com 0% de comissão para você vender na sua cidade e em todo o Brasil. Quem já tem sistema pode usar a Dudit só como mais um canal de vendas (inclusive integrando com Tiny ERP e Bling). Além disso, incluímos sem custo extra ferramentas que você só ativa se quiser: agenda online, orçamentos e ordens de serviço (muito usadas por prestadores de serviços), além de PDV, estoque e financeiro para quem ainda não tem sistema."
    },
    {
        question: "Como funciona a entrega local e o frete nacional na Dudit?",
        answer: "O lojista tem autonomia completa: pode habilitar a retirada no balcão físico, configurar entrega local com cálculo por distância e raio de atendimento, e ativar fretes nacionais com cálculo automático, geração de etiquetas e rastreio integrado via transportadoras e Correios."
    },
    {
        question: "A Dudit possui integração com sistemas de gestão e ERPs como Tiny ERP e Bling?",
        answer: "Sim! A Dudit possui integração nativa com Tiny ERP e Bling. Você pode conectar sua conta via API para sincronizar o estoque dos seus produtos em tempo real e exportar automaticamente os pedidos realizados na Dudit (com dados fiscais do cliente, itens e frete) direto para o seu ERP, facilitando a separação e a emissão de notas fiscais (NF-e) sem retrabalho manual e com 0% de comissão por venda."
    },
    {
        question: "Quais segmentos de negócios podem utilizar a Dudit?",
        answer: "A Dudit atende lojas de roupas, calçados, autopeças, cosméticos, eletrônicos, confeitarias e alimentação, assistências técnicas e oficinas mecânicas, salões de beleza, barbearias, prestadores de serviços e autônomos que desejam vender mais e gerenciar seu negócio sem burocracia."
    }
];

export function getInstitutionalFaqJsonLd() {
    return {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: INSTITUTIONAL_FAQ.map((item) => ({
            "@type": "Question",
            name: item.question,
            acceptedAnswer: {
                "@type": "Answer",
                text: item.answer,
            },
        })),
    };
}

