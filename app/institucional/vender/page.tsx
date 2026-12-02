"use client";

import Link from 'next/link';
import { motion } from 'framer-motion';
import {
    ArrowRight,
    TrendingUp,
    ShoppingBag,
    Store,
    CheckCircle2,
    MessageCircle,
    Calendar,
    Search,
    Boxes,
    Calculator,
} from 'lucide-react';
import { Button } from '@/components/reusable/Button';
import { GridLines, SectionHeader, Navbar, Footer, FaqSection } from '@/components/InstitucionalShared';
import { VENDER_FAQ } from '@/lib/constants/institutional-faq';
import { trackEvent, getAcquisitionContext } from '@/lib/analytics';

const Hero = () => {
    return (
        <section className="relative bg-white dark:bg-dark-surface pt-32 pb-20 overflow-hidden flex flex-col justify-center">
            <GridLines />
            <div className="flex-1 flex flex-col max-w-[1400px] w-full mx-auto px-4">
                <div className="grid lg:grid-cols-2 gap-12 items-center">
                    <motion.div
                        initial={{ opacity: 0, y: 30 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.6 }}
                    >
                        <h1 className="text-4xl md:text-5xl font-bold text-brand-dark dark:text-dark-heading mb-6 leading-tight">
                            Vitrine online grátis para vender com <span className="text-brand-green">0% de comissão</span>
                        </h1>
                        <p className="text-brand-inactive-text text-lg md:text-xl mb-8 max-w-lg leading-relaxed">
                            Coloque o link na bio, receba pedidos prontos no WhatsApp e organize o dia a dia do seu negócio em um só lugar.
                        </p>
                        <div className="flex flex-wrap gap-4 mb-5">
                            <Button asChild>
                                <Link
                                    href="/auth/login?mode=partner"
                                    prefetch={false}
                                    onClick={() => trackEvent("cta_clicked", { source: "vender_hero", target: "start_selling", ...getAcquisitionContext() })}
                                >
                                    Começar grátis
                                </Link>
                            </Button>
                            <Button asChild variant="outline">
                                <Link
                                    href="/institucional/planos"
                                    prefetch={false}
                                    onClick={() => trackEvent("cta_clicked", { source: "vender_hero", target: "pricing", ...getAcquisitionContext() })}
                                >
                                    Ver planos
                                </Link>
                            </Button>
                        </div>
                        <Link
                            href="/explorar"
                            prefetch={false}
                            onClick={() => trackEvent("cta_clicked", { source: "vender_hero", target: "explore", ...getAcquisitionContext() })}
                            className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-inactive-text hover:text-brand-green transition-colors"
                        >
                            Quer comprar? <span className="underline">Explorar lojas e produtos</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                    </motion.div>

                    <motion.div
                        initial={{ opacity: 0, x: 50 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.8, delay: 0.2 }}
                        className="relative"
                    >
                        <div className="bg-white dark:bg-dark-surface rounded-xl overflow-hidden border border-gray-100 dark:border-dark-border shadow-xl">
                            <div className="bg-gray-50 dark:bg-dark-border/30 p-3 border-b border-gray-100 dark:border-dark-border flex items-center gap-2">
                                <div className="flex gap-1.5">
                                    <div className="w-2.5 h-2.5 rounded-full bg-brand-red"></div>
                                    <div className="w-2.5 h-2.5 rounded-full bg-yellow-400"></div>
                                    <div className="w-2.5 h-2.5 rounded-full bg-brand-green"></div>
                                </div>
                                <div className="bg-white dark:bg-dark-surface px-3 py-1 rounded text-[10px] text-brand-inactive-text flex-1 text-center font-mono border border-gray-100 dark:border-dark-border">
                                    dudit.com.br/sualoja
                                </div>
                                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-brand-green/10 text-brand-green shrink-0">
                                    Exemplo ilustrativo
                                </span>
                            </div>
                            <div className="p-6 space-y-3">
                                <div className="flex items-center gap-3 p-3 bg-green-50 dark:bg-green-950/40 rounded-lg border border-green-100 dark:border-green-900/50">
                                    <div className="w-8 h-8 bg-green-100 dark:bg-green-900/40 rounded-lg flex items-center justify-center shrink-0">
                                        <Store className="w-4 h-4 text-green-600 dark:text-green-400" />
                                    </div>
                                    <div>
                                        <div className="text-sm font-bold text-brand-dark dark:text-dark-heading">Vitrine online</div>
                                        <div className="text-xs text-brand-inactive-text">Link na bio, pedidos no WhatsApp e entregas</div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3 p-3 bg-purple-50 dark:bg-purple-950/40 rounded-lg border border-purple-100 dark:border-purple-900/50">
                                    <div className="w-8 h-8 bg-purple-100 dark:bg-purple-900/40 rounded-lg flex items-center justify-center shrink-0">
                                        <CheckCircle2 className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                                    </div>
                                    <div>
                                        <div className="text-sm font-bold text-brand-dark dark:text-dark-heading">Sistema de gestão</div>
                                        <div className="text-xs text-brand-inactive-text">Caixa, estoque, agenda, ordem de serviço, Tiny e Bling</div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3 p-3 bg-blue-50 dark:bg-blue-950/40 rounded-lg border border-blue-100 dark:border-blue-900/50">
                                    <div className="w-8 h-8 bg-blue-100 dark:bg-blue-900/40 rounded-lg flex items-center justify-center shrink-0">
                                        <ShoppingBag className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                                    </div>
                                    <div>
                                        <div className="text-sm font-bold text-brand-dark dark:text-dark-heading">Mais visibilidade</div>
                                        <div className="text-xs text-brand-inactive-text">Sua loja encontrada por clientes na Dudit</div>
                                    </div>
                                </div>
                                <div className="pt-3 border-t border-gray-100 dark:border-dark-border flex items-center justify-between">
                                    <div className="text-center flex-1">
                                        <div className="text-xl font-bold text-brand-green">0%</div>
                                        <div className="text-[10px] text-brand-inactive-text">comissão da Dudit</div>
                                    </div>
                                    <div className="h-8 w-px bg-gray-100 dark:bg-dark-border/40"></div>
                                    <div className="text-center flex-1">
                                        <div className="text-xl font-bold text-brand-dark dark:text-dark-heading">R$ 0</div>
                                        <div className="text-[10px] text-brand-inactive-text">para começar</div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <motion.div
                            className="absolute -right-4 md:-right-8 -bottom-6 w-52 bg-white dark:bg-dark-surface rounded-2xl p-4 border border-gray-100 dark:border-dark-border shadow-lg hidden md:block"
                            animate={{ y: [0, -10, 0] }}
                            transition={{ repeat: Infinity, duration: 4, ease: "easeInOut" }}
                        >
                            <div className="flex items-center gap-2 mb-2">
                                <div className="w-8 h-8 bg-brand-green/20 rounded-full flex items-center justify-center shrink-0">
                                    <TrendingUp className="w-4 h-4 text-brand-dark dark:text-dark-heading" />
                                </div>
                                <div>
                                    <div className="text-xs font-bold text-brand-dark dark:text-dark-heading">Exemplo de venda</div>
                                    <div className="text-[9px] text-brand-inactive-text">Pedido R$ 150,00</div>
                                </div>
                            </div>
                            <div className="bg-brand-green/10 rounded-lg p-2 text-xs">
                                <div className="flex justify-between font-bold text-brand-dark dark:text-dark-heading">
                                    <span>Comissão Dudit</span>
                                    <span className="text-brand-green">R$ 0,00</span>
                                </div>
                            </div>
                        </motion.div>
                    </motion.div>
                </div>
            </div>
        </section>
    );
};

const ProblemaSolucao = () => {
    const cards = [
        {
            problem: "Vendas espalhadas no Instagram e WhatsApp",
            title: "Vitrine e pedidos no WhatsApp",
            description: "Com seu link na bio, o cliente escolhe tudo e você recebe o pedido pronto com itens, valor e endereço.",
            icon: MessageCircle,
        },
        {
            problem: "Estoque no caderno — ou já usa sistema",
            title: "Gestão simples ou integração",
            description: "Controle caixa, estoque e financeiro aqui. Já usa Tiny ou Bling? Sincronize no plano Crescer sem trocar de sistema.",
            icon: Boxes,
        },
        {
            problem: "Agenda no papel e orçamento solto",
            title: "Agendamento, orçamentos e OS",
            description: "Deixe o cliente marcar horário online, envie orçamentos em PDF e acompanhe cada ordem de serviço (OS) com fotos.",
            icon: Calendar,
        },
        {
            problem: "Difícil ser encontrado na sua cidade",
            title: "Mais visibilidade na Dudit",
            description: "Sua loja aparece nas buscas para quem procura produtos ou serviços perto de você ou em todo o Brasil.",
            icon: Search,
        },
    ];

    return (
        <section className="py-20 bg-white dark:bg-dark-surface relative border-t border-gray-100 dark:border-dark-border">
            <GridLines />
            <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
                <SectionHeader
                    subtitle="COMO A DUDIT RESOLVE"
                    title="Menos improviso, mais tempo para vender"
                />
                <p className="text-brand-inactive-text max-w-2xl mb-12 text-lg -mt-8">
                    Comece pela vitrine. Ative o resto quando o negócio pedir.
                </p>

                <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
                    {cards.map((card, idx) => {
                        const Icon = card.icon;
                        return (
                            <motion.div
                                key={idx}
                                initial={{ opacity: 0, y: 20 }}
                                whileInView={{ opacity: 1, y: 0 }}
                                transition={{ delay: idx * 0.08 }}
                                viewport={{ once: true }}
                                className="rounded-2xl border border-gray-100 dark:border-dark-border bg-brand-slate/60 dark:bg-dark-border/20 p-6 flex flex-col justify-between"
                            >
                                <div>
                                    <div className="w-10 h-10 rounded-xl bg-brand-green/10 text-brand-green flex items-center justify-center mb-4">
                                        <Icon className="w-5 h-5" />
                                    </div>
                                    <p className="text-xs font-semibold text-brand-inactive-text mb-2">
                                        {card.problem}
                                    </p>
                                    <h3 className="text-lg font-bold text-brand-dark dark:text-dark-heading mb-2">
                                        {card.title}
                                    </h3>
                                    <p className="text-brand-inactive-text text-sm leading-relaxed">
                                        {card.description}
                                    </p>
                                </div>
                            </motion.div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
};

const ComoFunciona = () => {
    const steps = [
        {
            title: "1. Crie sua conta",
            description: "Cadastre sua loja ou perfil profissional em poucos minutos, sem cartão de crédito.",
        },
        {
            title: "2. Cadastre produtos ou serviços",
            description: "Adicione fotos, preços, horários ou variações do jeito que você já vende.",
        },
        {
            title: "3. Divulgue e receba pedidos",
            description: "Coloque o link na bio, receba pedidos no WhatsApp ou pelo site e acompanhe tudo no painel.",
        },
    ];

    return (
        <section className="py-20 bg-white dark:bg-dark-surface relative border-t border-gray-100 dark:border-dark-border">
            <GridLines />
            <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
                <SectionHeader
                    subtitle="PASSO A PASSO"
                    title="Sua loja no ar em 3 passos"
                    center
                />

                <div className="grid md:grid-cols-3 gap-6">
                    {steps.map((step, idx) => (
                        <motion.div
                            key={idx}
                            initial={{ opacity: 0, y: 16 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            transition={{ delay: idx * 0.08 }}
                            viewport={{ once: true }}
                            className="rounded-2xl border border-gray-100 dark:border-dark-border bg-white dark:bg-dark-surface p-6"
                        >
                            <h3 className="text-lg font-bold text-brand-dark dark:text-dark-heading mb-2">
                                {step.title}
                            </h3>
                            <p className="text-brand-inactive-text text-sm leading-relaxed">
                                {step.description}
                            </p>
                        </motion.div>
                    ))}
                </div>
            </div>
        </section>
    );
};

const PlanosEComissao = () => {
    const plans = [
        {
            name: "Grátis — R$ 0/mês",
            summary: "Até 15 itens e 25 pedidos/mês. Vitrine online, pedidos no WhatsApp, caixa presencial, agenda, orçamentos em PDF e estoque.",
            highlight: false,
        },
        {
            name: "Crescer — R$ 29,90/mês",
            summary: "Até 100 itens e 150 pedidos/mês. Pagamento online (Mercado Pago), integração Tiny e Bling, entrega local configurada, OS e visão de lucro.",
            highlight: false,
        },
        {
            name: "Escalar — R$ 49,90/mês",
            summary: "Itens e pedidos ilimitados. Frete nacional automático pelos Correios e transportadoras, fluxo de caixa e DRE (resumo do que entrou, saiu e sobrou no mês).",
            highlight: true,
        },
    ];

    return (
        <section className="py-20 bg-white dark:bg-dark-surface relative border-t border-gray-100 dark:border-dark-border">
            <GridLines />
            <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10 space-y-10">
                <div className="rounded-3xl bg-brand-dark p-8 md:p-10 text-white flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                    <div className="max-w-2xl">
                        <span className="text-brand-green text-xs uppercase tracking-widest font-bold mb-2 block">
                            PLANOS E COMISSÃO
                        </span>
                        <h2 className="text-3xl md:text-4xl font-bold mb-3 leading-tight">
                            0% de comissão sobre as suas vendas
                        </h2>
                        <p className="text-gray-300 text-base leading-relaxed mb-3">
                            Muitos marketplaces cobram um percentual sobre cada pedido e apertam sua margem. Na Dudit você usa o plano gratuito ou paga uma mensalidade fixa quando quiser mais recursos.
                        </p>
                        <p className="text-gray-400 text-xs">
                            Se você ativar pagamento online pelo Mercado Pago, valem apenas as taxas do meio de pagamento.
                        </p>
                    </div>
                    <div className="shrink-0">
                        <Button asChild variant="outline" className="bg-white/10 border-white/20 text-white hover:bg-white/20 hover:text-white">
                            <Link href="/ferramentas/calculadora-taxas-marketplace" prefetch={false}>
                                <Calculator className="w-4 h-4" />
                                Simule na Calculadora de Taxas
                            </Link>
                        </Button>
                    </div>
                </div>

                <div>
                    <div className="grid md:grid-cols-3 gap-6">
                        {plans.map((plan, idx) => (
                            <div
                                key={idx}
                                className={`rounded-2xl p-6 border ${plan.highlight ? 'border-brand-green bg-brand-green/5 dark:bg-brand-green/10' : 'border-gray-100 dark:border-dark-border bg-white dark:bg-dark-surface'}`}
                            >
                                <h3 className="text-lg font-bold text-brand-dark dark:text-dark-heading mb-2">
                                    {plan.name}
                                </h3>
                                <p className="text-brand-inactive-text text-sm leading-relaxed">
                                    {plan.summary}
                                </p>
                            </div>
                        ))}
                    </div>

                    <div className="mt-6 flex flex-wrap items-center gap-6 text-sm font-semibold">
                        <Link href="/institucional/planos" prefetch={false} className="text-brand-green hover:underline inline-flex items-center gap-1.5">
                            Comparar todos os planos e limites
                            <ArrowRight className="w-4 h-4" />
                        </Link>
                    </div>
                </div>
            </div>
        </section>
    );
};

const SegmentosResumo = () => {
    const segments = [
        { title: "Lojas de roupas e calçados", href: "/segmentos/lojas-de-roupas-e-calcados" },
        { title: "Confeitarias e alimentação", href: "/segmentos/confeitarias-e-alimentacao" },
        { title: "Salões de beleza e barbearias", href: "/segmentos/saloes-e-barbearias" },
        { title: "Oficinas mecânicas e técnicos", href: "/segmentos/oficinas-e-tecnicos" },
        { title: "Assistência técnica de celulares", href: "/segmentos/assistencia-tecnica-celulares" },
        { title: "Autônomos e prestadores de serviços", href: "/segmentos/autonomos-e-prestadores-de-servicos" },
    ];

    return (
        <section className="py-20 bg-white dark:bg-dark-surface relative border-t border-gray-100 dark:border-dark-border">
            <GridLines />
            <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
                <SectionHeader
                    subtitle="PARA QUEM É"
                    title="Feita para diferentes tipos de negócio"
                />
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 -mt-4">
                    {segments.map((segment) => (
                        <Link
                            key={segment.href}
                            href={segment.href}
                            prefetch={false}
                            className="group rounded-2xl border border-gray-100 dark:border-dark-border p-5 flex items-center justify-between hover:border-brand-green transition-colors"
                        >
                            <span className="font-semibold text-sm text-brand-dark dark:text-dark-heading group-hover:text-brand-green transition-colors">
                                {segment.title}
                            </span>
                            <ArrowRight className="w-4 h-4 text-brand-inactive-text group-hover:text-brand-green transition-colors shrink-0" />
                        </Link>
                    ))}
                </div>
                <div className="mt-6">
                    <Link href="/institucional/segmentos" prefetch={false} className="text-sm font-semibold text-brand-green hover:underline inline-flex items-center gap-1.5">
                        Ver todos os segmentos
                        <ArrowRight className="w-4 h-4" />
                    </Link>
                </div>
            </div>
        </section>
    );
};

const CtaFinal = () => {
    return (
        <section className="py-10 bg-white dark:bg-dark-background relative">
            <div className="max-w-[1400px] mx-auto px-4 relative z-10">
                <div className="relative bg-brand-dark rounded-3xl p-8 md:p-10 flex flex-col md:flex-row items-center gap-8 md:gap-12 overflow-hidden">
                    <div className="absolute inset-0 opacity-10 pointer-events-none select-none">
                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] sm:w-[800px] sm:h-[800px] lg:w-[1000px] lg:h-[1000px] border border-white rounded-full" />
                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[400px] h-[400px] sm:w-[600px] sm:h-[600px] lg:w-[750px] lg:h-[750px] border border-white rounded-full" />
                    </div>

                    <div className="flex-1 text-center md:text-left relative z-10">
                        <h2 className="text-2xl md:text-[32px] font-black text-white mb-3 leading-tight">
                            Coloque seu negócio no ar hoje
                        </h2>
                        <p className="text-white/80 text-base md:text-lg leading-relaxed mb-6">
                            Monte sua vitrine em minutos e organize seus pedidos sem dividir sua margem.
                        </p>
                        <div className="flex flex-wrap items-center gap-3 justify-center md:justify-start">
                            <Button asChild className="h-11">
                                <Link
                                    href="/auth/login?mode=partner"
                                    prefetch={false}
                                    onClick={() => trackEvent("cta_clicked", { source: "vender_footer_cta", target: "start_selling", ...getAcquisitionContext() })}
                                >
                                    Comece grátis agora
                                </Link>
                            </Button>
                            <Button asChild variant="outline" className="h-11 bg-white/10 border-white/20 text-white hover:bg-white/20 hover:text-white">
                                <Link href="/institucional/contato" prefetch={false}>
                                    Falar com a equipe
                                </Link>
                            </Button>
                        </div>
                    </div>

                    <div className="w-[160px] md:w-[220px] shrink-0 flex items-center justify-center relative z-10">
                        <img
                            src="https://img.dudit.com.br/static/mascots/Carousel2.png"
                            alt="Mascote da Dudit convidando você a criar sua loja online"
                            className="w-full h-auto object-contain select-none"
                        />
                    </div>
                </div>
            </div>
        </section>
    );
};

export default function InstitucionalVenderPage() {
    return (
        <div className="min-h-screen bg-white dark:bg-dark-surface">
            <Navbar />
            <main>
                <Hero />
                <ProblemaSolucao />
                <ComoFunciona />
                <PlanosEComissao />
                <SegmentosResumo />
                {/* TODO: adicionar depoimentos e números reais de lojistas quando disponíveis */}
                <FaqSection title="Dúvidas frequentes" items={VENDER_FAQ} />
                <CtaFinal />
            </main>
            <Footer />
        </div>
    );
}
