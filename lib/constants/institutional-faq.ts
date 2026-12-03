export interface InstitutionalFaqItem {
    question: string;
    answer: string;
}

export const VENDER_FAQ: InstitutionalFaqItem[] = [
    {
        question: "Preciso ter CNPJ ou cartão de crédito para criar minha loja?",
        answer: "Não. Autônomos, MEIs e empresas podem abrir a vitrine sem cartão de crédito e sem contrato de fidelidade.",
    },
    {
        question: "A Dudit cobra comissão sobre as vendas?",
        answer: "Não. A Dudit cobra 0% de comissão sobre os pedidos. Você usa o plano gratuito ou paga apenas a mensalidade fixa do plano escolhido. Se ativar pagamento online pelo Mercado Pago, aplicam-se apenas as taxas do meio de pagamento.",
    },
    {
        question: "Já uso outro sistema. Preciso trocar para vender na Dudit?",
        answer: "Não precisa trocar de sistema. Você pode usar a Dudit só como vitrine online para vender mais e manter sua rotina atual.",
    },
    {
        question: "Como funciona a entrega na minha cidade e para todo o Brasil?",
        answer: "Você escolhe como quer atender: retirada no balcão, entrega na sua cidade ou envio pelos Correios e transportadoras para todo o Brasil.",
    },
    {
        question: "Posso cancelar ou mudar de plano quando quiser?",
        answer: "Sim. Não existe fidelidade nem multa. Você muda de plano ou cancela direto pelo painel, e seus dados continuam salvos.",
    },
];

export const HOME_FAQ: InstitutionalFaqItem[] = VENDER_FAQ;

export const SOBRE_FAQ: InstitutionalFaqItem[] = [
    {
        question: "Para quem a Dudit foi feita?",
        answer: "Para pequenos negócios, lojas físicas, prestadores de serviços e autônomos que querem vender online e organizar o dia a dia sem complicação.",
    },
    {
        question: "A Dudit funciona na minha cidade?",
        answer: "Sim, em qualquer cidade do Brasil. Você pode atender clientes da sua região por retirada ou entrega local e também vender para outras cidades.",
    },
    {
        question: "Preciso pagar para começar?",
        answer: "Não. Você pode começar no plano gratuito e mudar para um plano pago quando precisar de mais recursos.",
    },
    {
        question: "Como entrar em contato com a equipe da Dudit?",
        answer: "Você pode enviar uma mensagem pela nossa página de contato ou escrever para contato@dudit.com.br. Também mantemos tutoriais passo a passo na Central de Ajuda.",
    },
];

export const PLANOS_FAQ: InstitutionalFaqItem[] = [
    {
        question: "Tem taxa ou comissão sobre as vendas?",
        answer: "Não. A Dudit cobra 0% de comissão sobre os pedidos. Você paga só a mensalidade do plano escolhido, ou usa o plano Grátis. Se ativar pagamento online pelo Mercado Pago, aplicam-se apenas as taxas do meio de pagamento.",
    },
    {
        question: "Em qual plano entra o frete para todo o Brasil?",
        answer: "No plano Grátis você atende por retirada e combina a entrega no WhatsApp. A entrega local configurada entra no plano Crescer, e o frete automático pelos Correios e transportadoras entra no plano Escalar.",
    },
    {
        question: "Posso usar sem CNPJ e cancelar quando quiser?",
        answer: "Sim. Autônomos, MEIs e empresas podem usar qualquer plano sem contrato de fidelidade. Você pode mudar de plano ou cancelar a qualquer momento.",
    },
    {
        question: "Perco meus dados se mudar de plano?",
        answer: "Não. Seus produtos, clientes, pedidos e histórico continuam salvos se você subir ou descer de plano.",
    },
];

export const SEGMENTOS_FAQ: InstitutionalFaqItem[] = [
    {
        question: "Posso vender produtos e prestar serviços na mesma conta?",
        answer: "Sim. Você pode cadastrar produtos, serviços ou os dois juntos na mesma vitrine e controlar tudo no mesmo painel.",
    },
    {
        question: "Funciona no celular ou precisa de computador?",
        answer: "Funciona nos dois. Você pode acompanhar pedidos, enviar orçamentos, gerenciar sua agenda e usar o caixa direto pelo celular, tablet ou computador.",
    },
    {
        question: "A Dudit cobra comissão em algum segmento?",
        answer: "Não. Em todos os segmentos a Dudit cobra 0% de comissão sobre vendas e serviços. Se você ativar pagamento online, aplicam-se apenas as taxas do meio de pagamento.",
    },
    {
        question: "Posso começar só com a vitrine e usar a gestão depois?",
        answer: "Sim. Você coloca seus produtos ou serviços no ar primeiro e ativa caixa, estoque, agenda ou ordens de serviço quando precisar.",
    },
];

export const INSTITUTIONAL_FAQ: InstitutionalFaqItem[] = VENDER_FAQ;

export function getInstitutionalFaqJsonLd(
    items: InstitutionalFaqItem[] = VENDER_FAQ,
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
