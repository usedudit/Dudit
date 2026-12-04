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

export const REFERRAL_FAQ: InstitutionalFaqItem[] = [
    {
        question: "Como funciona o programa de afiliados e indicação da Dudit?",
        answer: "Você compartilha seu link exclusivo com lojistas e prestadores de serviço. Quando um novo parceiro cria a conta pelo link e paga uma assinatura elegível, você recebe 20% de comissão sobre a cobrança concluída. A pessoa indicada ganha 15 dias grátis na primeira assinatura paga elegível.",
    },
    {
        question: "Quem pode participar do programa Indique e Ganhe?",
        answer: "Quem tem uma conta Dudit pode acessar o programa e compartilhar seu link. Para receber comissões, é preciso manter a participação regular e cadastrar uma chave Pix válida de sua titularidade.",
    },
    {
        question: "Quando a pessoa indicada recebe os 15 dias grátis?",
        answer: "O benefício é aplicado uma única vez, na primeira assinatura paga elegível da nova conta. A indicação precisa estar registrada antes de o parceiro concluir a primeira compra paga de assinatura na Dudit.",
    },
    {
        question: "Como é calculada a comissão de afiliado da Dudit?",
        answer: "A comissão atual é de 20% sobre cada cobrança de assinatura elegível efetivamente concluída pelo parceiro indicado. Testes grátis, cobranças não concluídas e valores estornados ou cancelados não geram comissão válida.",
    },
    {
        question: "Como e quando a comissão é paga?",
        answer: "As comissões aparecem como pendentes enquanto são conferidas. Depois da validação, o pagamento é feito por Pix para a chave cadastrada. O programa não define um valor mínimo nem um calendário fixo de pagamento; o status de cada comissão fica disponível no painel.",
    },
    {
        question: "Posso indicar minha própria loja ou criar outra conta?",
        answer: "Não. Autoindicações, contas duplicadas e cadastros feitos para gerar comissão ou benefício artificial não são elegíveis. A Dudit pode revisar indicações com sinais de fraude ou abuso.",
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
