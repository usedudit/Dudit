"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/reusable/Button';
import { motion } from 'framer-motion';
import {
    ArrowRight,
    Store,
    Calendar,
    Search,
    CheckCircle2,
} from 'lucide-react';
import { GridLines, SectionHeader, Navbar, Footer, CTA, FaqSection } from '../../../components/InstitucionalShared';
import { HOME_FAQ } from '@/lib/constants/institutional-faq';
import { trackEvent, getAcquisitionContext } from '@/lib/analytics';

const Hero = () => {
    return (
        <section className="relative bg-white dark:bg-dark-surface pt-32 pb-20 overflow-hidden flex flex-col justify-center">
            <GridLines />
            <div className="flex-1 flex flex-col max-w-[1400px] w-full mx-auto px-4">
                <div className="grid lg:grid-cols-2 gap-12 items-center">
                    <motion.div
                        initial={{ opacity: 0, y: 24 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.5 }}
                    >
                        <h1 className="text-4xl md:text-5xl font-bold text-brand-dark dark:text-dark-heading mb-6 leading-tight">
                            Vitrine online para vender com <span className="text-brand-green">0% de comissão*</span>
                        </h1>
                        <p className="text-brand-inactive-text text-lg md:text-xl mb-8 max-w-lg leading-relaxed">
                            Coloque o link na bio, receba pedidos no WhatsApp e venda na sua cidade ou para todo o país.
                        </p>
                        <div className="flex flex-wrap gap-4 mb-4">
                            <Button asChild>
                                <Link
                                    href="/auth/login?mode=partner"
                                    prefetch={false}
                                    onClick={() => trackEvent("cta_clicked", { source: "home_hero", target: "start_selling", ...getAcquisitionContext() })}
                                >
                                    Começar grátis
                                </Link>
                            </Button>
                            <Button asChild variant="outline">
                                <Link
                                    href="/institucional/planos"
                                    prefetch={false}
                                    onClick={() => trackEvent("cta_clicked", { source: "home_hero", target: "pricing", ...getAcquisitionContext() })}
                                >
                                    Ver planos
                                </Link>
                            </Button>
                        </div>
                        <div className="mb-4">
                            <Link
                                href="/explorar"
                                prefetch={false}
                                onClick={() => trackEvent("cta_clicked", { source: "home_hero", target: "explore", ...getAcquisitionContext() })}
                                className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-inactive-text hover:text-brand-green transition-colors"
                            >
                                Quer comprar? <span className="underline">Explorar</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                            </Link>
                        </div>
                        <p className="text-sm text-brand-dark/80 dark:text-dark-body">
                            *Em pagamentos online, valem apenas as taxas do meio de pagamento.
                        </p>
                    </motion.div>

                    <motion.div
                        initial={{ opacity: 0, x: 40 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.6, delay: 0.15 }}
                        aria-hidden="true"
                        className="relative"
                    >
                        <div className="bg-white dark:bg-dark-surface rounded-xl overflow-hidden border border-gray-100 dark:border-dark-border shadow-xl">
                            <div className="bg-gray-50 dark:bg-dark-border/30 p-3 border-b border-gray-100 dark:border-dark-border flex items-center justify-between gap-2">
                                <div className="flex gap-1.5">
                                    <div className="w-2.5 h-2.5 rounded-full bg-brand-red"></div>
                                    <div className="w-2.5 h-2.5 rounded-full bg-yellow-400"></div>
                                    <div className="w-2.5 h-2.5 rounded-full bg-brand-green"></div>
                                </div>
                                <div className="bg-white dark:bg-dark-surface px-3 py-1 rounded text-[10px] text-brand-inactive-text flex-1 text-center font-mono border border-gray-100 dark:border-dark-border">
                                    dudit.com.br/sualoja
                                </div>
                                <span className="text-[10px] font-semibold text-brand-inactive-text uppercase tracking-wider">
                                    Exemplo ilustrativo
                                </span>
                            </div>
                            <div className="p-6 space-y-4">
                                <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-dark-border">
                                    <div className="flex items-center gap-2.5">
                                        <div className="w-9 h-9 rounded-lg bg-brand-green/15 flex items-center justify-center">
                                            <Store className="w-4 h-4 text-brand-green" />
                                        </div>
                                        <div>
                                            <div className="text-sm font-bold text-brand-dark dark:text-dark-heading">Loja Modelo</div>
                                            <div className="text-xs text-brand-inactive-text">Atendimento local e envio nacional</div>
                                        </div>
                                    </div>
                                    <span className="text-xs font-semibold text-brand-green bg-brand-green/10 px-2.5 py-1 rounded-full">
                                        Aberta
                                    </span>
                                </div>
                                <div className="p-4 rounded-xl bg-brand-slate dark:bg-dark-border/30 border border-gray-100 dark:border-dark-border flex items-center justify-between gap-4">
                                    <div>
                                        <div className="text-xs text-brand-inactive-text mb-1">Produto de exemplo</div>
                                        <div className="text-sm font-bold text-brand-dark dark:text-dark-heading">Camiseta Algodão Pima</div>
                                        <div className="text-xs text-brand-inactive-text mt-1">Tamanhos P, M, G · Retirada ou entrega</div>
                                    </div>
                                    <div className="text-right shrink-0">
                                        <div className="text-base font-bold text-brand-green">R$ 79,90</div>
                                        <div className="text-[11px] text-brand-inactive-text mt-1">Pedir no WhatsApp</div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </motion.div>
                </div>
            </div>
        </section>
    );
};

const JeitosDeUsar = () => {
    const cards = [
        {
            title: "Vitrine online e pedidos no WhatsApp",
            description: "Monte seu catálogo, coloque o link na bio e receba pedidos prontos com itens, valor e endereço.",
            type: "store",
        },
        {
            title: "Seja encontrado por novos clientes",
            description: "Sua loja aparece nas buscas da Dudit para quem procura produtos ou serviços na sua cidade e no Brasil.",
            type: "search",
        },
        {
            title: "Agenda e orçamentos para serviços",
            description: "Deixe o cliente marcar horário online, envie orçamentos em PDF e acompanhe cada ordem de serviço (OS) com fotos.",
            type: "schedule",
        },
        {
            title: "Integra com Tiny e Bling, ou gerencie aqui",
            description: "Já usa Tiny ou Bling? Não precisa trocar de sistema. Se ainda usa caderno, caixa, estoque e financeiro estão aqui.",
            type: "erp",
        },
    ];

    return (
        <section className="py-20 bg-white dark:bg-dark-surface relative border-t border-gray-100 dark:border-dark-border">
            <GridLines />
            <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
                <SectionHeader
                    subtitle="JEITOS DE USAR"
                    title="Use do jeito que o seu negócio precisa"
                />
                <p className="text-brand-inactive-text max-w-2xl mb-12 text-lg -mt-8">
                    Comece pela vitrine. Quando quiser, organize o resto aqui mesmo.
                </p>

                <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
                    {cards.map((card, idx) => (
                        <div key={idx} className="flex flex-col justify-between">
                            <div aria-hidden="true" className="bg-brand-slate dark:bg-dark-border/30 border border-gray-100 dark:border-dark-border h-52 rounded-xl p-5 flex items-center justify-center">
                                {card.type === 'store' && (
                                    <div className="bg-white dark:bg-dark-surface p-4 w-full max-w-[220px] rounded-lg border border-gray-100 dark:border-dark-border text-xs">
                                        <div className="flex items-center gap-2 mb-2.5 pb-2 border-b border-gray-100 dark:border-dark-border">
                                            <Store className="w-4 h-4 text-brand-green" />
                                            <span className="font-bold text-brand-dark dark:text-dark-heading">Link na bio</span>
                                        </div>
                                        <div className="bg-gray-50 dark:bg-dark-border/30 p-2 rounded text-[10px] font-mono text-brand-inactive-text text-center mb-2">
                                            dudit.com.br/sualoja
                                        </div>
                                        <div className="bg-brand-green/10 text-brand-green text-[10px] font-semibold py-1 rounded text-center">
                                            Pedido pronto no WhatsApp
                                        </div>
                                    </div>
                                )}
                                {card.type === 'search' && (
                                    <div className="bg-white dark:bg-dark-surface p-4 w-full max-w-[220px] rounded-lg border border-gray-100 dark:border-dark-border text-xs">
                                        <div className="flex items-center gap-2 mb-2.5 pb-2 border-b border-gray-100 dark:border-dark-border">
                                            <Search className="w-3.5 h-3.5 text-brand-green" />
                                            <span className="font-bold text-brand-dark dark:text-dark-heading">Busca local e nacional</span>
                                        </div>
                                        <div className="space-y-1.5 text-[10px]">
                                            <div className="bg-gray-50 dark:bg-dark-border/30 p-2 rounded flex justify-between">
                                                <span className="font-medium text-brand-dark dark:text-dark-heading">Bolo Caseiro</span>
                                                <span className="text-brand-green font-bold">600m</span>
                                            </div>
                                            <div className="bg-gray-50 dark:bg-dark-border/30 p-2 rounded flex justify-between">
                                                <span className="font-medium text-brand-dark dark:text-dark-heading">Oficina Central</span>
                                                <span className="text-blue-600 dark:text-blue-400 font-bold">1,2 km</span>
                                            </div>
                                        </div>
                                    </div>
                                )}
                                {card.type === 'schedule' && (
                                    <div className="bg-white dark:bg-dark-surface p-4 w-full max-w-[220px] rounded-lg border border-gray-100 dark:border-dark-border text-xs">
                                        <div className="flex justify-between items-center mb-2.5 pb-2 border-b border-gray-100 dark:border-dark-border">
                                            <span className="font-bold text-brand-dark dark:text-dark-heading">Agenda</span>
                                            <Calendar className="w-3.5 h-3.5 text-brand-inactive-text" />
                                        </div>
                                        <div className="space-y-1.5 text-[10px]">
                                            <div className="flex justify-between bg-blue-50 dark:bg-blue-950/40 p-2 rounded">
                                                <span className="font-bold text-blue-800 dark:text-blue-300">14:00 - Corte</span>
                                                <span className="text-blue-600 dark:text-blue-400 font-semibold">Confirmado</span>
                                            </div>
                                            <div className="flex justify-between bg-gray-50 dark:bg-dark-border/30 p-2 rounded">
                                                <span className="font-bold text-brand-dark dark:text-dark-heading">16:30 - Revisão</span>
                                                <span className="text-brand-green font-semibold">OS aberta</span>
                                            </div>
                                        </div>
                                    </div>
                                )}
                                {card.type === 'erp' && (
                                    <div className="bg-white dark:bg-dark-surface p-4 w-full max-w-[220px] rounded-lg border border-gray-100 dark:border-dark-border text-xs">
                                        <div className="flex justify-between items-center mb-2.5 pb-2 border-b border-gray-100 dark:border-dark-border">
                                            <span className="font-bold text-brand-dark dark:text-dark-heading">Gestão</span>
                                            <CheckCircle2 className="w-3.5 h-3.5 text-brand-green" />
                                        </div>
                                        <div className="space-y-1.5 text-[10px]">
                                            <div className="flex justify-between bg-gray-50 dark:bg-dark-border/30 p-2 rounded">
                                                <span className="font-medium text-brand-dark dark:text-dark-heading">Tiny / Bling</span>
                                                <span className="text-blue-600 dark:text-blue-400 font-bold">Integrado</span>
                                            </div>
                                            <div className="flex justify-between bg-gray-50 dark:bg-dark-border/30 p-2 rounded">
                                                <span className="font-medium text-brand-dark dark:text-dark-heading">Caixa e Estoque</span>
                                                <span className="text-brand-green font-bold">No painel</span>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                            <div className="pt-5">
                                <h3 className="text-lg font-bold text-brand-dark dark:text-dark-heading mb-1.5">{card.title}</h3>
                                <p className="text-brand-inactive-text text-sm leading-relaxed">{card.description}</p>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </section>
    );
};

const ComoFunciona = () => {
    const steps = [
        {
            num: "1",
            title: "1. Crie sua vitrine",
            desc: "Cadastre o nome do seu negócio, horários e formas de entrega em poucos minutos.",
        },
        {
            num: "2",
            title: "2. Adicione produtos ou serviços",
            desc: "Coloque fotos, preços e variações, ou puxe seu catálogo direto do Tiny ou do Bling.",
        },
        {
            num: "3",
            title: "3. Compartilhe e receba pedidos",
            desc: "Use o link no Instagram e no WhatsApp. Atenda na sua cidade ou ative frete pelos Correios no plano Escalar.",
        },
    ];

    return (
        <section className="py-20 bg-brand-slate/60 dark:bg-dark-border/20 relative border-t border-gray-100 dark:border-dark-border">
            <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
                <div className="mb-12">
                    <span className="text-sm font-medium tracking-wider uppercase mb-3 block text-brand-inactive-text">
                        PASSO A PASSO
                    </span>
                    <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-brand-dark dark:text-dark-heading">
                        Do cadastro à primeira venda em 3 passos
                    </h2>
                </div>

                <div className="grid md:grid-cols-3 gap-6">
                    {steps.map((step) => (
                        <div
                            key={step.num}
                            className="bg-white dark:bg-dark-surface p-6 rounded-2xl border border-gray-100 dark:border-dark-border"
                        >
                            <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-brand-green/15 text-brand-green font-bold text-sm mb-4">
                                {step.num}
                            </span>
                            <h3 className="text-lg font-bold text-brand-dark dark:text-dark-heading mb-2">{step.title}</h3>
                            <p className="text-sm text-brand-inactive-text leading-relaxed">{step.desc}</p>
                        </div>
                    ))}
                </div>
            </div>
        </section>
    );
};

const FaixaPreco = () => {
    return (
        <section className="py-20 bg-white dark:bg-dark-surface relative border-t border-gray-100 dark:border-dark-border">
            <GridLines />
            <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
                <div className="flex flex-col lg:flex-row rounded-3xl overflow-hidden shadow-xl">
                    <div className="flex-1 bg-brand-dark p-10 lg:p-14 flex flex-col justify-center text-white">
                        <h2 className="text-3xl md:text-4xl font-bold mb-5 leading-tight">
                            Você vende. Você recebe. 0% de comissão
                        </h2>
                        <p className="text-gray-200 text-base md:text-lg mb-6 max-w-lg leading-relaxed">
                            Na Dudit você não paga porcentagem por pedido, só a taxa do meio de pagamento no checkout online. São R$ 0 para começar e mensalidade fixa quando o negócio crescer.
                        </p>
                        <div>
                            <Link
                                href="/ferramentas/calculadora-taxas-marketplace"
                                prefetch={false}
                                className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-green hover:underline"
                            >
                                Calcule sua economia na calculadora de taxas de marketplace
                                <ArrowRight className="w-4 h-4" />
                            </Link>
                        </div>
                    </div>

                    <div
                        aria-hidden="true"
                        className="flex-1 bg-brand-green p-10 lg:p-14 flex flex-col justify-center gap-4"
                    >
                        <span className="inline-block self-start text-[11px] font-bold uppercase tracking-wider text-white bg-black/20 px-3 py-1 rounded-full">
                            Exemplos ilustrativos
                        </span>
                        <div className="bg-white dark:bg-dark-surface rounded-2xl p-5 flex items-center justify-between gap-4 shadow-md">
                            <div>
                                <p className="text-xs text-brand-inactive-text">Oficina Exemplo</p>
                                <p className="text-base font-bold text-brand-dark dark:text-dark-heading">Troca de óleo</p>
                            </div>
                            <div className="text-brand-green font-bold text-lg">R$ 180,00</div>
                        </div>
                        <div className="bg-white dark:bg-dark-surface rounded-2xl p-5 flex items-center justify-between gap-4 shadow-md">
                            <div>
                                <p className="text-xs text-brand-inactive-text">Confeitaria Exemplo</p>
                                <p className="text-base font-bold text-brand-dark dark:text-dark-heading">Bolo de festa</p>
                            </div>
                            <div className="text-brand-green font-bold text-lg">R$ 120,00</div>
                        </div>
                    </div>
                </div>
                {/* TODO: adicionar faixa de prova social real (lojas ativas, cidades atendidas e depoimentos verificáveis) quando houver dados reais. */}
            </div>
        </section>
    );
};

const PreviaPlanos = () => {
    const plans = [
        {
            name: "Plano Grátis",
            price: "R$ 0/mês",
            desc: "Até 15 itens, 25 pedidos e 30 agendamentos por mês. Vitrine online, pedidos no WhatsApp e caixa básico.",
        },
        {
            name: "Plano Crescer",
            price: "R$ 29,90/mês",
            desc: "Até 100 itens e 150 pedidos por mês. Pagamento online, entregas locais, ordem de serviço, variações e integração com Tiny e Bling.",
        },
        {
            name: "Plano Escalar",
            price: "R$ 49,90/mês",
            desc: "Itens, pedidos e agendamentos ilimitados. Frete nacional pelos Correios e transportadoras, fluxo de caixa, DRE (resultado do mês) e até 10 usuários.",
        },
    ];

    return (
        <section className="py-20 bg-brand-slate/60 dark:bg-dark-border/20 relative border-t border-gray-100 dark:border-dark-border">
            <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-12">
                    <div>
                        <h2 className="text-3xl md:text-4xl font-bold text-brand-dark dark:text-dark-heading mb-2">
                            Planos simples, sem fidelidade
                        </h2>
                        <p className="text-brand-inactive-text text-lg">
                            Mude de plano ou cancele quando quiser.
                        </p>
                    </div>
                    <Link
                        href="/institucional/planos"
                        prefetch={false}
                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-dark dark:text-dark-heading hover:text-brand-green underline underline-offset-4"
                    >
                        Comparar todos os recursos dos planos
                        <ArrowRight className="w-4 h-4" />
                    </Link>
                </div>

                <div className="grid md:grid-cols-3 gap-6">
                    {plans.map((plan) => (
                        <div
                            key={plan.name}
                            className="bg-white dark:bg-dark-surface p-6 rounded-2xl border border-gray-100 dark:border-dark-border flex flex-col justify-between"
                        >
                            <div>
                                <h3 className="text-lg font-bold text-brand-dark dark:text-dark-heading mb-1">
                                    {plan.name}
                                </h3>
                                <div className="text-2xl font-bold text-brand-green mb-3">{plan.price}</div>
                                <p className="text-sm text-brand-inactive-text leading-relaxed">{plan.desc}</p>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </section>
    );
};

const SegmentosResumo = () => {
    const segments = [
        {
            title: "Lojas de roupas e calçados",
            href: "/segmentos/lojas-de-roupas-e-calcados",
            desc: "Catálogo na bio, grade de cor e tamanho e etiquetas com código de barras.",
        },
        {
            title: "Salões de beleza e barbearias",
            href: "/segmentos/saloes-e-barbearias",
            desc: "Cliente marca horário online 24h, controle de equipe e fechamento de caixa.",
        },
        {
            title: "Oficinas mecânicas e auto centers",
            href: "/segmentos/oficinas-e-tecnicos",
            desc: "Ordem de serviço com fotos, aprovação no WhatsApp e controle de peças.",
        },
        {
            title: "Assistência técnica de celulares",
            href: "/segmentos/assistencia-tecnica-celulares",
            desc: "Ficha de entrada com fotos do aparelho, orçamento rápido e histórico de garantia.",
        },
        {
            title: "Confeitarias, docerias e marmitas",
            href: "/segmentos/confeitarias-e-alimentacao",
            desc: "Cardápio digital com sabores, tamanhos e adicionais direto no WhatsApp.",
        },
        {
            title: "Autônomos e prestadores de serviço",
            href: "/segmentos/autonomos-e-prestadores-de-servicos",
            desc: "Vitrine de serviços, orçamentos em PDF e agenda organizada no celular.",
        },
    ];

    return (
        <section className="py-20 bg-white dark:bg-dark-surface relative border-t border-gray-100 dark:border-dark-border">
            <GridLines />
            <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-12">
                    <div>
                        <h2 className="text-3xl md:text-4xl font-bold text-brand-dark dark:text-dark-heading mb-2">
                            Feita para comércios e prestadores de serviço
                        </h2>
                        <p className="text-brand-inactive-text text-lg">
                            Veja como a Dudit funciona no dia a dia do seu ramo.
                        </p>
                    </div>
                    <Link
                        href="/institucional/segmentos"
                        prefetch={false}
                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-dark dark:text-dark-heading hover:text-brand-green underline underline-offset-4"
                    >
                        Ver todos os segmentos atendidos
                        <ArrowRight className="w-4 h-4" />
                    </Link>
                </div>

                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {segments.map((seg) => (
                        <div
                            key={seg.href}
                            className="p-6 rounded-2xl border border-gray-100 dark:border-dark-border bg-brand-slate/40 dark:bg-dark-border/20"
                        >
                            <h3 className="text-lg font-bold text-brand-dark dark:text-dark-heading mb-2">
                                <Link href={seg.href} prefetch={false} className="hover:text-brand-green transition-colors">
                                    {seg.title}
                                </Link>
                            </h3>
                            <p className="text-sm text-brand-inactive-text leading-relaxed">{seg.desc}</p>
                        </div>
                    ))}
                </div>
            </div>
        </section>
    );
};

const ParaQuemCompra = () => {
    return (
        <section className="py-16 bg-brand-slate/60 dark:bg-dark-border/20 relative border-t border-gray-100 dark:border-dark-border">
            <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="max-w-2xl">
                    <h2 className="text-2xl md:text-3xl font-bold text-brand-dark dark:text-dark-heading mb-2">
                        Quer comprar ou contratar um serviço?
                    </h2>
                    <p className="text-brand-inactive-text text-base leading-relaxed">
                        Na Dudit você encontra lojas, produtos e profissionais perto de você ou com envio para todo o Brasil. Fale direto com quem vende, sem intermediários.
                    </p>
                </div>
                <Button asChild variant="outline" className="shrink-0">
                    <Link
                        href="/explorar"
                        prefetch={false}
                        onClick={() => trackEvent("cta_clicked", { source: "home_buyer_section", target: "explore", ...getAcquisitionContext() })}
                    >
                        Explorar lojas, produtos e serviços
                    </Link>
                </Button>
            </div>
        </section>
    );
};

export default function HomePage() {
    const router = useRouter();

    const onNavigate = (page: string) => {
        if (page === 'home') window.scrollTo({ top: 0, behavior: 'smooth' });
        else if (page === 'start-selling') router.push('/auth/login?mode=partner');
        else if (page === 'explore') router.push('/explorar');
        else if (page === 'segments') router.push('/institucional/segmentos');
        else if (page === 'pricing') router.push('/institucional/planos');
        else if (page === 'terms') router.push('/institucional/termos');
        else if (page === 'privacidade') router.push('/institucional/privacidade');
        else if (page === 'about') router.push('/institucional/sobre');
        else router.push('/');
    };

    return (
        <div className="min-h-screen bg-white dark:bg-dark-surface">
            <Navbar onNavigate={onNavigate} />
            <main>
                <Hero />
                <JeitosDeUsar />
                <ComoFunciona />
                <FaixaPreco />
                <PreviaPlanos />
                <SegmentosResumo />
                <ParaQuemCompra />
                <FaqSection
                    title="Perguntas frequentes"
                    items={HOME_FAQ}
                    footerLinks={[
                        { label: "Ver mais dúvidas na Central de Ajuda", href: "/ajuda" },
                        { label: "Ler guias práticos no Blog do Dino", href: "/blog" },
                        { label: "Conhecer a história da Dudit", href: "/institucional/sobre" },
                    ]}
                />
                <CTA
                    title="Coloque sua loja no ar hoje"
                    description="Monte sua vitrine em minutos, compartilhe o link na bio e receba pedidos organizados."
                    primaryLabel="Criar minha loja"
                    primaryHref="/auth/login?mode=partner"
                    secondaryLabel="Ver planos"
                    secondaryHref="/institucional/planos"
                />
            </main>
            <Footer onNavigate={onNavigate} />
        </div>
    );
}
