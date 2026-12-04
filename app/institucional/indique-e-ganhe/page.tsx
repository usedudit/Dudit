import Link from "next/link";
import { ArrowRight, Check, Gift, Link2, Wallet } from "lucide-react";
import { Footer, Navbar, SectionHeader } from "@/components/InstitucionalShared";

const steps = [
    {
        number: "01",
        title: "Pegue seu link",
        description: "Acesse o programa na sua conta Dudit e copie seu link exclusivo de indicação.",
        icon: Link2,
    },
    {
        number: "02",
        title: "Compartilhe com outro negócio",
        description: "Envie o link para lojistas e prestadores de serviço que possam aproveitar a Dudit.",
        icon: Gift,
    },
    {
        number: "03",
        title: "Receba pelas assinaturas",
        description: "Quando a pessoa indicada pagar uma assinatura elegível, você recebe 20% do valor pago.",
        icon: Wallet,
    },
];

const faqs = [
    {
        question: "Quem pode participar?",
        answer: "Usuários com uma conta Dudit podem acessar seu link de indicação. Para receber comissões, mantenha sua conta e participação no programa em situação regular e cadastre uma chave Pix válida.",
    },
    {
        question: "Quando a pessoa indicada ganha os 15 dias?",
        answer: "O benefício é aplicado uma vez, na primeira assinatura paga elegível da nova conta. A indicação precisa estar registrada antes da primeira compra concluída de assinatura.",
    },
    {
        question: "Como é calculada minha comissão?",
        answer: "A comissão atual é de 20% sobre cada cobrança de assinatura elegível efetivamente concluída. Testes grátis, cobranças não concluídas e valores estornados ou cancelados não geram comissão válida.",
    },
    {
        question: "Como e quando recebo?",
        answer: "As comissões aparecem no painel do programa como pendentes enquanto são conferidas. Após a validação, o pagamento é feito por Pix para a chave cadastrada. A Dudit poderá entrar em contato se precisar confirmar dados do pagamento.",
    },
    {
        question: "Posso indicar minha própria conta?",
        answer: "Não. Autoindicações, contas duplicadas e cadastros feitos para gerar benefício artificial não são elegíveis. A Dudit poderá revisar indicações com sinais de fraude ou abuso.",
    },
];

export default function IndiqueEGanhePage() {
    return (
        <div className="min-h-screen bg-white dark:bg-dark-surface">
            <Navbar />
            <main>
                <section className="relative overflow-hidden bg-white pt-32 pb-20 dark:bg-dark-surface md:pb-24">
                    <div className="pointer-events-none absolute -right-20 top-20 h-80 w-80 rounded-full bg-brand-green/10 blur-3xl" />
                    <div className="relative mx-auto grid w-full max-w-[1400px] items-center gap-12 px-4 lg:grid-cols-[1.15fr_.85fr]">
                        <div className="max-w-2xl">
                            <span className="mb-5 inline-flex rounded-full border border-brand-border bg-brand-gray px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-brand-dark dark:border-dark-border dark:bg-dark-border/40 dark:text-dark-heading">
                                Programa de indicação Dudit
                            </span>
                            <h1 className="mb-6 text-4xl font-bold leading-tight text-brand-dark dark:text-dark-heading md:text-6xl">
                                Conhece um negócio que combina com a Dudit? <span className="text-brand-green">Indique e ganhe.</span>
                            </h1>
                            <p className="mb-8 max-w-xl text-lg leading-relaxed text-brand-inactive-text md:text-xl">
                                Seu amigo ganha 15 dias grátis no primeiro plano pago. E você recebe 20% de comissão recorrente pelas assinaturas elegíveis que ele pagar.
                            </p>
                            <div className="flex flex-wrap gap-3">
                                <Link href="/auth/login?mode=partner" prefetch={false} className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-brand-green px-6 font-semibold text-brand-dark transition hover:brightness-95">
                                    Acessar meu programa <ArrowRight className="h-4 w-4" />
                                </Link>
                                <Link href="#como-funciona" className="inline-flex h-12 items-center justify-center rounded-lg border border-brand-border px-6 font-semibold text-brand-dark transition hover:bg-brand-gray dark:border-dark-border dark:text-dark-heading dark:hover:bg-dark-border/40">
                                    Como funciona
                                </Link>
                            </div>
                            <p className="mt-4 text-xs leading-relaxed text-brand-inactive-text">
                                Participação sujeita aos <Link className="underline underline-offset-2 hover:text-brand-green" href="/institucional/indique-e-ganhe/termos">termos do programa</Link>.
                            </p>
                        </div>

                        <div className="relative mx-auto w-full max-w-md">
                            <div className="rounded-2xl border border-brand-border bg-white p-6 shadow-xl dark:border-dark-border dark:bg-dark-surface md:p-8">
                                <div className="mb-7 flex items-center justify-between gap-3">
                                    <div>
                                        <p className="text-sm font-medium text-brand-inactive-text">Seu benefício</p>
                                        <p className="mt-1 text-4xl font-bold text-brand-dark dark:text-dark-heading">20%</p>
                                    </div>
                                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-green/15 text-brand-green">
                                        <Wallet className="h-7 w-7" />
                                    </div>
                                </div>
                                <div className="space-y-3 border-t border-brand-border pt-5 dark:border-dark-border">
                                    <div className="flex gap-3 text-sm text-brand-dark dark:text-dark-heading"><Check className="h-5 w-5 shrink-0 text-brand-green" /><span>Comissão recorrente sobre cobranças elegíveis</span></div>
                                    <div className="flex gap-3 text-sm text-brand-dark dark:text-dark-heading"><Check className="h-5 w-5 shrink-0 text-brand-green" /><span>15 dias grátis para o negócio que você indicar</span></div>
                                    <div className="flex gap-3 text-sm text-brand-dark dark:text-dark-heading"><Check className="h-5 w-5 shrink-0 text-brand-green" /><span>Pagamento das comissões validadas via Pix</span></div>
                                </div>
                                <div className="mt-6 rounded-xl bg-brand-gray p-4 text-sm leading-relaxed text-brand-inactive-text dark:bg-dark-border/40">
                                    A indicação precisa ser registrada antes da primeira assinatura paga do novo parceiro.
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                <section id="como-funciona" className="border-t border-brand-border bg-brand-gray py-20 dark:border-dark-border dark:bg-dark-background md:py-24">
                    <div className="mx-auto w-full max-w-[1400px] px-4">
                        <SectionHeader subtitle="Simples assim" title="Indique, ajude e ganhe junto" />
                        <div className="grid gap-5 md:grid-cols-3">
                            {steps.map(({ number, title, description, icon: Icon }) => (
                                <article key={number} className="rounded-2xl border border-brand-border bg-white p-6 dark:border-dark-border dark:bg-dark-surface md:p-8">
                                    <div className="mb-6 flex items-center justify-between">
                                        <span className="text-sm font-bold tracking-widest text-brand-green">{number}</span>
                                        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-green/10 text-brand-green"><Icon className="h-5 w-5" /></span>
                                    </div>
                                    <h3 className="mb-3 text-xl font-bold text-brand-dark dark:text-dark-heading">{title}</h3>
                                    <p className="text-sm leading-relaxed text-brand-inactive-text">{description}</p>
                                </article>
                            ))}
                        </div>
                    </div>
                </section>

                <section className="border-t border-brand-border bg-white py-20 dark:border-dark-border dark:bg-dark-surface md:py-24">
                    <div className="mx-auto grid w-full max-w-[1400px] gap-12 px-4 lg:grid-cols-[.8fr_1.2fr]">
                        <div>
                            <SectionHeader subtitle="Sem letra miúda" title="O que vale saber" />
                            <p className="-mt-6 max-w-md leading-relaxed text-brand-inactive-text">
                                A indicação vale para um novo parceiro que se cadastra pela primeira vez usando seu link, antes de ter uma assinatura paga concluída na Dudit.
                            </p>
                            <Link href="/institucional/indique-e-ganhe/termos" className="mt-6 inline-flex items-center gap-2 font-semibold text-brand-green hover:underline">
                                Ler os termos completos <ArrowRight className="h-4 w-4" />
                            </Link>
                        </div>
                        <div className="space-y-4">
                            {[
                                ["Comissão", "20% do valor de cada cobrança elegível concluída; comissões pendentes de cobranças estornadas ou canceladas são canceladas."],
                                ["Benefício para quem chega", "15 dias grátis uma única vez, na primeira assinatura paga elegível, para uma nova conta indicada."],
                                ["Pagamento", "As comissões são conferidas e pagas via Pix para uma chave válida cadastrada no painel. O saldo fica identificado como pendente até a validação."],
                                ["Uso responsável", "Nada de autoindicação, spam, contas duplicadas ou promessas em nome da Dudit. Compartilhe com transparência e só com quem possa se interessar."],
                            ].map(([title, body]) => (
                                <div key={title} className="rounded-xl border border-brand-border p-5 dark:border-dark-border">
                                    <h3 className="mb-2 font-bold text-brand-dark dark:text-dark-heading">{title}</h3>
                                    <p className="text-sm leading-relaxed text-brand-inactive-text">{body}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                <section className="border-t border-brand-border bg-brand-gray py-20 dark:border-dark-border dark:bg-dark-background md:py-24">
                    <div className="mx-auto w-full max-w-3xl px-4">
                        <SectionHeader subtitle="Ainda ficou alguma dúvida?" title="Perguntas frequentes" />
                        <div className="space-y-3">
                            {faqs.map((item) => (
                                <details key={item.question} className="group rounded-xl border border-brand-border bg-white p-5 open:shadow-sm dark:border-dark-border dark:bg-dark-surface">
                                    <summary className="cursor-pointer list-none pr-6 font-semibold text-brand-dark marker:hidden dark:text-dark-heading">{item.question}</summary>
                                    <p className="pt-3 text-sm leading-relaxed text-brand-inactive-text">{item.answer}</p>
                                </details>
                            ))}
                        </div>
                    </div>
                </section>

                <section className="bg-white px-4 py-10 dark:bg-dark-surface">
                    <div className="relative mx-auto flex max-w-[1400px] flex-col items-center justify-between gap-6 overflow-hidden rounded-3xl bg-brand-dark p-8 text-center md:flex-row md:p-10 md:text-left">
                        <div className="relative z-10 max-w-2xl">
                            <h2 className="mb-3 text-2xl font-bold text-white md:text-3xl">Tem alguém que pode aproveitar?</h2>
                            <p className="leading-relaxed text-white/70">Acesse sua conta, copie seu link e compartilhe com quem empreende.</p>
                        </div>
                        <Link href="/auth/login?mode=partner" prefetch={false} className="relative z-10 inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-lg bg-brand-green px-6 font-semibold text-brand-dark transition hover:brightness-95">
                            Acessar o programa <ArrowRight className="h-4 w-4" />
                        </Link>
                    </div>
                </section>
            </main>
            <Footer />
        </div>
    );
}
