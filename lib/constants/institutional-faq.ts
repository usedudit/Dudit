export interface InstitutionalFaqItem {
    question: string;
    answer: string;
}

export const HOME_FAQ: InstitutionalFaqItem[] = [
    {
        question: "O que é a Dudit?",
        answer: "A Dudit é um marketplace com vitrine online e sistema de gestão para pequenos negócios. Você divulga produtos ou serviços, recebe pedidos e, quando quiser, organiza caixa, estoque, agenda e financeiro no mesmo lugar.",
    },
    {
        question: "A Dudit cobra comissão sobre as vendas?",
        answer: "Não. A Dudit cobra 0% de comissão sobre os pedidos. Você paga apenas a mensalidade fixa do plano escolhido, ou usa o plano gratuito. Se ativar pagamento online integrado, aplicam-se apenas as taxas do meio de pagamento.",
    },
    {
        question: "Já uso outro sistema. Preciso trocar para vender na Dudit?",
        answer: "Não precisa trocar de sistema. Você pode usar a Dudit só como vitrine online para vender mais. Quem usa Tiny ou Bling também pode sincronizar estoque e pedidos a partir do plano Crescer.",
    },
    {
        question: "A Dudit funciona só na minha cidade ou no Brasil inteiro?",
        answer: "Funciona nos dois. No plano gratuito você atende por retirada e combina a entrega no WhatsApp. A entrega local configurada entra no plano Crescer, e o frete automático pelos Correios e transportadoras entra no plano Escalar.",
    },
    {
        question: "Preciso ter CNPJ ou cartão de crédito para criar minha loja?",
        answer: "Não. Autônomos, MEIs e empresas podem abrir a vitrine sem cartão de crédito e sem contrato de fidelidade.",
    },
];

export const SOBRE_FAQ: InstitutionalFaqItem[] = [
    {
        question: "O que é a Dudit?",
        answer: "A Dudit é um marketplace com vitrine online e sistema de gestão para pequenos negócios. Ela ajuda comércios e autônomos a venderem pela internet e organizarem a rotina no mesmo lugar.",
    },
    {
        question: "Como a Dudit ganha dinheiro se cobra 0% de comissão?",
        answer: "A Dudit se sustenta pela mensalidade fixa dos planos pagos (Crescer e Escalar). Em pagamentos online integrados, aplicam-se apenas as taxas do meio de pagamento escolhido.",
    },
    {
        question: "A Dudit funciona na minha cidade?",
        answer: "Sim, em qualquer cidade do Brasil. No plano gratuito você atende por retirada e combina a entrega no WhatsApp. A entrega local configurada entra no plano Crescer, e o frete automático pelos Correios e transportadoras entra no plano Escalar.",
    },
    {
        question: "Como entrar em contato com a equipe da Dudit?",
        answer: "Você pode enviar uma mensagem pela nossa página de contato ou escrever para contato@dudit.com.br. Também mantemos tutoriais passo a passo na Central de Ajuda.",
    },
];

export const PLANOS_FAQ: InstitutionalFaqItem[] = [
    {
        question: "O que é a Dudit?",
        answer: "A Dudit é um marketplace com vitrine online e sistema de gestão para pequenos negócios. Você começa pela vitrine e ativa caixa, estoque, agenda e financeiro quando precisar.",
    },
    {
        question: "Tem taxa ou comissão sobre as vendas?",
        answer: "Não. A Dudit cobra 0% de comissão sobre os pedidos. Você paga só a mensalidade do plano escolhido, ou usa o plano Grátis. Se ativar pagamento online pelo Mercado Pago, aplicam-se apenas as taxas do meio de pagamento.",
    },
    {
        question: "Já uso outro sistema. Preciso trocar?",
        answer: "Não precisa trocar de sistema. Você pode usar a Dudit apenas como vitrine online, ou conectar Tiny e Bling a partir do plano Crescer para sincronizar estoque e pedidos.",
    },
    {
        question: "Em qual plano entra o frete para todo o Brasil?",
        answer: "No plano Grátis você atende por retirada e combina a entrega no WhatsApp. A entrega local configurada entra no plano Crescer, e o frete automático pelos Correios e transportadoras entra no plano Escalar.",
    },
    {
        question: "Posso usar sem CNPJ e cancelar quando quiser?",
        answer: "Sim. Autônomos, MEIs e empresas podem usar qualquer plano sem contrato de fidelidade. Você pode mudar de plano ou cancelar a qualquer momento.",
    },
];

export const SEGMENTOS_FAQ: InstitutionalFaqItem[] = [
    {
        question: "O que é a Dudit?",
        answer: "A Dudit é um marketplace com vitrine online e sistema de gestão para pequenos negócios. Ela atende tanto quem vende produtos quanto quem presta serviços.",
    },
    {
        question: "Todos os recursos dos segmentos estão no plano Grátis?",
        answer: "A vitrine online, os pedidos no WhatsApp, os orçamentos e a agenda básica entram no plano Grátis. Grade de estoque, ordem de serviço, entregas locais e Tiny ou Bling entram no plano Crescer. Frete pelos Correios e comissões da equipe entram no Escalar.",
    },
    {
        question: "A Dudit cobra comissão em algum segmento?",
        answer: "Não. Em todos os segmentos a Dudit cobra 0% de comissão sobre vendas e serviços. Se você ativar pagamento online, aplicam-se apenas as taxas do meio de pagamento.",
    },
    {
        question: "Já uso sistema na minha loja. Preciso trocar?",
        answer: "Não precisa trocar de sistema. Você pode usar a Dudit só como vitrine online, ou integrar Tiny e Bling a partir do plano Crescer.",
    },
];

export const INSTITUTIONAL_FAQ: InstitutionalFaqItem[] = HOME_FAQ;

export function getInstitutionalFaqJsonLd(
    items: InstitutionalFaqItem[] = HOME_FAQ,
    id?: string
) {
    return {
        "@type": "FAQPage",
        ...(id ? { "@id": id } : {}),
        mainEntity: items.map((item) => ({
            "@type": "Question",
            name: item.question,
            acceptedAnswer: {
                "@type": "Answer",
                text: item.answer,
            },
        })),
    };
}
