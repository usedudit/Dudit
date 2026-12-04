"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRightIcon, ChevronDownIcon, GiftIcon, LinkIcon, DigitalWalletIcon } from "@/lib/icons";
import { Button } from "@/components/reusable/Button";
import { FaqSection, Footer, GridLines, Navbar, SectionHeader } from "@/components/InstitucionalShared";
import { REFERRAL_FAQ } from "@/lib/constants/institutional-faq";

const steps = [
    {
        number: "01",
        title: "Pegue seu link",
        description: "Acesse o programa na sua conta Dudit e copie seu link exclusivo de indicação.",
        icon: LinkIcon,
    },
    {
        number: "02",
        title: "Compartilhe com outro negócio",
        description: "Envie o link para lojistas e prestadores de serviço que possam aproveitar a Dudit.",
        icon: GiftIcon,
    },
    {
        number: "03",
        title: "Receba pelas assinaturas",
        description: "Quando a pessoa indicada paga uma assinatura elegível, você recebe 20% do valor da cobrança.",
        icon: DigitalWalletIcon,
    },
];

const details = [
    {
        title: "20% de comissão recorrente",
        description: "Você recebe 20% de cada cobrança de assinatura elegível concluída pelo parceiro indicado. Cobranças canceladas ou estornadas não geram comissão válida.",
    },
    {
        title: "15 dias grátis para quem você indicar",
        description: "O novo parceiro recebe 15 dias grátis uma única vez, na primeira assinatura paga elegível. A indicação precisa estar registrada antes da primeira compra paga na Dudit.",
    },
    {
        title: "Pagamento por Pix",
        description: "As comissões aparecem como pendentes enquanto são conferidas. Depois de validadas, são pagas à chave Pix cadastrada. Não há valor mínimo nem calendário fixo de pagamento.",
    },
    {
        title: "Indicação de verdade",
        description: "Compartilhe seu link de forma honesta com quem possa se interessar. Autoindicações, contas duplicadas, spam e promessas em nome da Dudit não são permitidos.",
    },
];

export default function IndiqueEGanhePage() {
    const [openIndex, setOpenIndex] = useState<number | null>(0);

    return (
        <div className="min-h-screen bg-white dark:bg-dark-surface">
            <Navbar />
            <main>
                <section className="relative flex flex-col justify-center overflow-hidden bg-white pb-20 pt-32 dark:bg-dark-surface">
                    <GridLines />
                    <div className="relative z-10 mx-auto grid w-full max-w-[1400px] items-center gap-12 px-4 lg:grid-cols-2">
                        <motion.div
                            initial={{ opacity: 0, y: 30 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.6 }}
                        >
                            <nav aria-label="Você está aqui" className="mb-6 text-sm text-brand-inactive-text">
                                <Link href="/" className="hover:text-brand-green">Início</Link>
                                <span aria-hidden="true" className="px-2">/</span>
                                <Link href="/institucional/vender" className="hover:text-brand-green">Para quem vende</Link>
                                <span aria-hidden="true" className="px-2">/</span>
                                <span aria-current="page" className="text-brand-dark dark:text-dark-heading">Indique e Ganhe</span>
                            </nav>
                            <span className="mb-4 block text-sm font-medium uppercase tracking-wider text-brand-inactive-text">
                                Programa de afiliados por indicação
                            </span>
                            <h1 className="mb-6 text-4xl font-bold leading-tight text-brand-dark dark:text-dark-heading md:text-5xl">
                                Indique a Dudit e ganhe <span className="text-brand-green">20% de comissão recorrente.</span>
                            </h1>
                            <p className="mb-8 max-w-xl text-lg leading-relaxed text-brand-inactive-text">
                                Compartilhe seu link com lojistas e prestadores de serviço. Eles ganham 15 dias grátis no primeiro plano pago elegível, e você recebe comissão pelas assinaturas pagas.
                            </p>
                            <div className="mb-4 flex flex-wrap gap-3">
                                <Button asChild size="lg">
                                    <Link href="/auth/login?mode=partner" prefetch={false}>Acessar meu programa <ArrowRightIcon className="h-4 w-4" /></Link>
                                </Button>
                                <Button asChild variant="outline" size="lg">
                                    <Link href="#como-funciona">Como funciona</Link>
                                </Button>
                            </div>
                            <p className="text-xs leading-relaxed text-brand-inactive-text">
                                Veja os <Link className="underline underline-offset-2 hover:text-brand-green" href="/institucional/indique-e-ganhe/termos">termos completos do programa</Link>.
                            </p>
                        </motion.div>

                        <motion.div
                            initial={{ opacity: 0, x: 40 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ duration: 0.7, delay: 0.15 }}
                            className="relative mx-auto w-full max-w-lg"
                        >
                            <div className="w-full overflow-hidden rounded-3xl bg-[#eaf7f0] p-4 dark:bg-dark-border/40 md:p-6">
                                <img
                                    src="/images/mascots/IndiqueEGanhe.png"
                                    alt="Mascote da Dudit apresentando o programa Indique e Ganhe"
                                    width={720}
                                    height={720}
                                    className="aspect-square h-auto w-full object-contain"
                                    fetchPriority="high"
                                />
                            </div>
                        </motion.div>
                    </div>
                </section>

                <section id="como-funciona" className="relative border-t border-brand-border bg-brand-gray py-24 dark:border-dark-border dark:bg-dark-background">
                    <GridLines />
                    <div className="relative z-10 mx-auto w-full max-w-[1400px] px-4">
                        <SectionHeader subtitle="Simples assim" title="Indique, ajude e ganhe junto" />
                        <div className="grid gap-6 md:grid-cols-3">
                            {steps.map(({ number, title, description, icon: Icon }, idx) => (
                                <motion.article
                                    key={number}
                                    initial={{ opacity: 0, y: 20 }}
                                    whileInView={{ opacity: 1, y: 0 }}
                                    transition={{ delay: idx * 0.08 }}
                                    viewport={{ once: true }}
                                    className="flex min-h-60 flex-col rounded-xl border border-brand-border bg-white p-6 dark:border-dark-border dark:bg-dark-surface md:p-8"
                                >
                                    <div className="mb-6 flex items-center justify-between">
                                        <span className="text-sm font-bold tracking-widest text-brand-green">{number}</span>
                                        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-green/10 text-brand-green"><Icon className="h-5 w-5" /></span>
                                    </div>
                                    <h3 className="mb-3 text-xl font-bold text-brand-dark dark:text-dark-heading">{title}</h3>
                                    <p className="text-sm leading-relaxed text-brand-inactive-text">{description}</p>
                                </motion.article>
                            ))}
                        </div>
                    </div>
                </section>

                <section className="relative overflow-hidden border-t border-brand-border bg-white py-24 dark:border-dark-border dark:bg-dark-surface">
                    <GridLines />
                    <div className="relative z-10 mx-auto grid w-full max-w-[1400px] grid-cols-1 items-center gap-12 px-4 lg:grid-cols-2 lg:gap-16">
                        <motion.div
                            initial={{ opacity: 0, x: -30 }}
                            whileInView={{ opacity: 1, x: 0 }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.5 }}
                        >
                            <div className="rounded-3xl bg-[#eaf7f0] p-6 dark:bg-dark-border/40 md:p-10">
                                <div className="mx-auto w-full max-w-[420px] overflow-hidden rounded-2xl">
                                    <img
                                        src="/images/mascots/Convites.png"
                                        alt="Convide um negócio para conhecer a Dudit e compartilhe seu link de indicação"
                                        className="aspect-square h-auto w-full object-contain"
                                        loading="lazy"
                                    />
                                </div>
                            </div>
                        </motion.div>

                        <motion.div
                            initial={{ opacity: 0, x: 30 }}
                            whileInView={{ opacity: 1, x: 0 }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.5, delay: 0.1 }}
                        >
                            <span className="mb-4 block text-sm font-medium tracking-wider text-brand-inactive-text">
                                ANTES DE COMPARTILHAR
                            </span>
                            <h2 className="mb-6 text-4xl font-bold tracking-tight text-brand-dark dark:text-dark-heading md:text-5xl">
                                O que vale saber sobre o programa
                            </h2>
                            <p className="mb-6 text-lg leading-relaxed text-brand-inactive-text">
                                A indicação precisa ser legítima e registrada pelo seu link antes da primeira assinatura paga do novo parceiro. Veja os pontos principais:
                            </p>

                            <div className="space-y-0">
                                {details.map((item, idx) => {
                                    const isOpen = openIndex === idx;
                                    return (
                                        <div key={item.title} className={`border-t border-gray-200 dark:border-dark-border ${idx === details.length - 1 ? "border-b" : ""}`}>
                                            <button
                                                type="button"
                                                aria-expanded={isOpen}
                                                aria-controls={`referral-detail-panel-${idx}`}
                                                onClick={() => setOpenIndex(isOpen ? null : idx)}
                                                className="group flex w-full cursor-pointer items-center gap-4 py-5 text-left"
                                            >
                                                <span className="w-8 shrink-0 text-sm font-medium text-brand-inactive-text">{String(idx + 1).padStart(2, "0")}.</span>
                                                <span className="flex-1 text-lg font-bold text-brand-dark transition-colors group-hover:text-brand-green dark:text-dark-heading">{item.title}</span>
                                                <ChevronDownIcon className={`h-5 w-5 shrink-0 text-brand-inactive-text transition-transform duration-300 ${isOpen ? "rotate-180" : ""}`} />
                                            </button>
                                            <div id={`referral-detail-panel-${idx}`} className={`grid transition-[grid-template-rows,opacity] duration-300 ease-in-out ${isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
                                                <div className="overflow-hidden">
                                                    <p className="pb-5 pl-12 pr-8 text-sm leading-relaxed text-brand-inactive-text">{item.description}</p>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                            <Link href="/institucional/indique-e-ganhe/termos" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-brand-green hover:underline">
                                Leia os termos completos <ArrowRightIcon className="h-4 w-4" />
                            </Link>
                        </motion.div>
                    </div>
                </section>

                <FaqSection
                    title="Dúvidas frequentes sobre o programa de afiliados Dudit"
                    description="Entenda quem pode participar, como funciona a comissão e quando o indicado recebe os dias grátis."
                    items={REFERRAL_FAQ}
                />

                <section className="relative bg-white py-10 dark:bg-dark-background">
                    <div className="relative mx-auto max-w-[1400px] px-4">
                        <div className="relative flex flex-col items-center gap-8 overflow-hidden rounded-3xl bg-brand-dark p-8 md:flex-row md:gap-12 md:p-10">
                            <div className="relative z-10 flex-1 text-center md:text-left">
                                <h2 className="mb-3 text-2xl font-bold leading-tight text-white md:text-[32px]">
                                    Conhece alguém que pode aproveitar a Dudit?
                                </h2>
                                <p className="mb-6 text-base leading-relaxed text-white/70 md:text-lg">
                                    Pegue seu link de indicação e compartilhe com quem empreende.
                                </p>
                                <Button asChild size="lg">
                                    <Link href="/auth/login?mode=partner" prefetch={false}>Acessar meu programa <ArrowRightIcon className="h-4 w-4" /></Link>
                                </Button>
                            </div>
                            <div className="relative z-10 flex w-[160px] shrink-0 items-center justify-center md:w-[220px]">
                                <img src="/images/mascots/Carousel2.png" alt="Compartilhe a Dudit com outros negócios" className="h-auto w-full select-none object-contain" loading="lazy" />
                            </div>
                        </div>
                    </div>
                </section>
            </main>
            <Footer />
        </div>
    );
}
