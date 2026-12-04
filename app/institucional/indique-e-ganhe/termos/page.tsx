import Link from "next/link";
import type { Metadata } from "next";
import { Footer, Navbar } from "@/components/InstitucionalShared";

const termsUrl = "https://dudit.com.br/institucional/indique-e-ganhe/termos";

export const metadata: Metadata = {
    title: { absolute: "Termos do programa Indique e Ganhe | Dudit" },
    description: "Consulte as regras de participação, indicação, comissão e pagamento do programa Indique e Ganhe da Dudit.",
    alternates: { canonical: termsUrl },
    openGraph: {
        title: "Termos do programa Indique e Ganhe | Dudit",
        description: "Regras de participação, comissão e pagamento do programa de indicação da Dudit.",
        url: termsUrl,
        siteName: "Dudit",
        locale: "pt_BR",
        type: "website",
    },
    twitter: {
        card: "summary_large_image",
        title: "Termos do programa Indique e Ganhe | Dudit",
        description: "Regras de participação, comissão e pagamento do programa de indicação da Dudit.",
    },
};

const sections = [
    {
        title: "1. Quem pode participar",
        paragraphs: [
            "Pode participar quem possui uma conta Dudit e acesso ao programa de indicações. Para receber pagamentos, o participante deve manter seus dados atualizados, informar uma chave Pix válida de sua titularidade e cumprir estes termos e os Termos de Uso da Dudit.",
            "A Dudit poderá limitar ou encerrar a participação de uma conta que viole estes termos, os Termos de Uso, a legislação aplicável ou que apresente indícios razoáveis de fraude, abuso ou tentativa de obter benefícios indevidos.",
        ],
    },
    {
        title: "2. Como registrar uma indicação",
        paragraphs: [
            "Cada participante recebe um link exclusivo dentro da plataforma. A indicação deve usar esse link e ser registrada quando o novo parceiro criar sua conta, antes de concluir qualquer compra paga de assinatura na Dudit. O sistema registra a indicação quando consegue associar o cadastro ao código válido.",
            "Não são aceitas autoindicações, indicações entre contas controladas pela mesma pessoa ou negócio, contas duplicadas, cadastros fictícios ou qualquer arranjo criado principalmente para gerar comissão ou benefício sem uma indicação legítima.",
        ],
    },
    {
        title: "3. Benefício para o novo parceiro",
        paragraphs: [
            "O parceiro indicado recebe 15 dias grátis uma única vez, aplicados à sua primeira assinatura paga elegível. O benefício depende de a indicação estar registrada, de a conta ainda não ter concluído uma compra paga de assinatura e da disponibilidade técnica do benefício no fluxo de contratação.",
            "O período grátis não é dinheiro, não pode ser transferido, convertido ou acumulado com outra vantagem, salvo quando a Dudit informar expressamente o contrário. A assinatura e eventuais cobranças após o período grátis seguem as condições exibidas no momento da contratação.",
        ],
    },
    {
        title: "4. Comissão de indicação",
        paragraphs: [
            "A comissão vigente é de 20% sobre o valor de cada cobrança de assinatura elegível efetivamente concluída pelo parceiro indicado. A comissão é recorrente enquanto houver cobranças elegíveis associadas à indicação e a participação do indicador estiver ativa.",
            "Não geram comissão cobranças de teste grátis, malsucedidas, pendentes, canceladas ou estornadas. Se uma cobrança que gerou comissão pendente for cancelada ou estornada, a comissão correspondente também será cancelada. A comissão é calculada individualmente por cobrança e pode ser consultada no painel do programa.",
            "A participação não garante quantidade de indicações, contratação, permanência de assinaturas ou valor mínimo de comissão. A Dudit poderá atualizar a taxa para indicações futuras, informando a nova condição nesta página; comissões já registradas permanecem sujeitas às regras vigentes quando a respectiva cobrança elegível foi concluída.",
        ],
    },
    {
        title: "5. Validação e pagamento",
        paragraphs: [
            "As comissões aparecem como pendentes até a validação dos dados da indicação e da cobrança. Depois de aprovadas, são pagas por Pix à chave cadastrada pelo participante. A Dudit poderá solicitar confirmação de titularidade ou dados adicionais necessários para realizar o pagamento.",
            "É responsabilidade do participante manter a chave Pix correta e de sua titularidade. Erros ou dados incompletos podem impedir ou atrasar o pagamento até que sejam corrigidos. O programa não estabelece um valor mínimo para saque nem um calendário fixo de pagamento; a Dudit informa o estado de cada comissão no painel e poderá atualizar o procedimento de pagamento nesta página.",
            "O participante é responsável por verificar e cumprir as obrigações fiscais que se apliquem aos valores recebidos. Se uma comissão for cancelada por erro ou fraude comprovados após o pagamento, a Dudit poderá buscar a correção pelos meios permitidos em lei, com informação ao participante.",
        ],
    },
    {
        title: "6. Divulgação responsável",
        paragraphs: [
            "Compartilhe seu link de forma honesta, respeitosa e apenas com pessoas que possam ter interesse. Não envie mensagens em massa sem autorização, não publique conteúdo enganoso, não compre anúncios usando a marca Dudit sem autorização e não prometa funcionalidades, descontos ou resultados que não estejam descritos nos canais oficiais.",
            "O participante não é representante, empregado ou agente da Dudit e não pode assumir obrigações ou falar em nome da empresa. A divulgação deve deixar claro que se trata de uma indicação e que o participante pode receber comissão.",
        ],
    },
    {
        title: "7. Dados pessoais",
        paragraphs: [
            "A Dudit utiliza os dados necessários para registrar indicações, administrar o programa, prevenir fraudes, calcular comissões, conferir pagamentos e cumprir obrigações legais. A chave Pix é usada para processar o pagamento das comissões. Os dados são tratados conforme a Política de Privacidade da Dudit e a legislação aplicável.",
            "O participante deve compartilhar seu próprio link e não fornecer à Dudit dados de terceiros sem base adequada. A pessoa indicada pode consultar seus direitos e os canais de contato na Política de Privacidade.",
        ],
    },
    {
        title: "8. Alterações e encerramento",
        paragraphs: [
            "A Dudit poderá atualizar estes termos para refletir mudanças operacionais, de segurança ou legais. A versão vigente e sua data de atualização ficarão disponíveis nesta página. Alterações relevantes serão comunicadas por meios adequados, e novos aceites serão solicitados quando necessário.",
            "O participante pode deixar de divulgar seu link a qualquer momento. A Dudit poderá encerrar o programa ou suspender uma participação, observando a legislação e preservando a análise de comissões elegíveis já registradas, exceto quando houver fraude, erro ou outra causa legítima para revisão.",
        ],
    },
    {
        title: "9. Disposições gerais",
        paragraphs: [
            "Estes termos complementam os Termos de Uso e a Política de Privacidade da Dudit. Aplicam-se as leis da República Federativa do Brasil. Se alguma disposição for considerada inválida, as demais continuam válidas na medida permitida por lei.",
            "Em caso de dúvida sobre uma indicação ou pagamento, fale com o suporte da Dudit pelos canais disponíveis na plataforma.",
        ],
    },
];

export default function ReferralTermsPage() {
    return (
        <div className="min-h-screen bg-white dark:bg-dark-surface">
            <Navbar />
            <main className="px-4 pb-24 pt-32 sm:px-6">
                <header className="mx-auto mb-12 max-w-4xl">
                    <Link href="/institucional/indique-e-ganhe" className="mb-6 inline-flex text-sm font-semibold text-brand-green hover:underline">← Voltar para Indique e Ganhe</Link>
                    <p className="mb-4 text-xs font-bold uppercase tracking-widest text-brand-inactive-text">Dudit · Programa de indicação</p>
                    <h1 className="mb-5 text-4xl font-bold leading-tight text-brand-dark dark:text-dark-heading md:text-5xl">Termos do programa Indique e Ganhe</h1>
                    <p className="text-brand-inactive-text">Última atualização: 4 de dezembro de 2026</p>
                    <p className="mt-6 rounded-r-xl border-l-4 border-brand-green bg-brand-gray px-5 py-4 leading-relaxed text-brand-dark dark:bg-dark-border/40 dark:text-dark-heading">
                        Estes termos explicam como participar, quando uma indicação é válida, como as comissões são calculadas e como o pagamento funciona. Ao participar do programa, você concorda com estas condições.
                    </p>
                </header>

                <div className="mx-auto max-w-4xl space-y-10">
                    {sections.map((section) => (
                        <section key={section.title} className="border-b border-brand-border pb-8 last:border-b-0 dark:border-dark-border">
                            <h2 className="mb-4 text-2xl font-bold text-brand-dark dark:text-dark-heading">{section.title}</h2>
                            <div className="space-y-4 text-base leading-relaxed text-brand-inactive-text">
                                {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                            </div>
                        </section>
                    ))}
                    <div className="rounded-2xl border border-brand-border bg-brand-gray p-6 text-sm leading-relaxed text-brand-inactive-text dark:border-dark-border dark:bg-dark-border/30">
                        Consulte também os <Link href="/institucional/termos" className="font-semibold text-brand-green underline underline-offset-2">Termos de Uso</Link> e a <Link href="/institucional/privacidade" className="font-semibold text-brand-green underline underline-offset-2">Política de Privacidade</Link> da Dudit.
                    </div>
                </div>
            </main>
            <Footer />
        </div>
    );
}
