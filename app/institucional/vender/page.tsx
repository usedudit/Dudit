"use client";

import { useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/reusable/Button';
import { motion } from 'framer-motion';
import {
    ArrowRight,
    TrendingUp,
    ShoppingBag,
    Store,
    CheckCircle2,
    Calendar,
    Search,
    ChevronDown,
} from 'lucide-react';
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
                            Vitrine online grátis para vender com <span className="text-brand-green">0% de comissão.</span>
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
                            className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-inactive-text hover:text-brand-green transition-colors cursor-pointer"
                        >
                            Quer comprar? <span className="underline">Explorar</span>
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
                                <div className="bg-white dark:bg-dark-surface px-3 py-1 rounded text-[10px] text-brand-inactive-text flex-1 text-center font-mono border border-gray-100 dark:border-dark-border">dudit.com.br/sualoja</div>
                                <span className="text-[10px] font-semibold uppercase tracking-wider text-brand-green bg-brand-green/10 px-2 py-0.5 rounded-full shrink-0">
                                    Exemplo ilustrativo
                                </span>
                            </div>
                            <div className="p-6 space-y-3">
                                <div className="flex items-center gap-3 p-3 bg-green-50 dark:bg-green-950/40 rounded-lg border border-green-100 dark:border-green-900/50">
                                    <div className="w-8 h-8 bg-green-100 dark:bg-green-900/40 rounded-lg flex items-center justify-center">
                                        <Store className="w-4 h-4 text-green-600 dark:text-green-400" />
                                    </div>
                                    <div>
                                        <div className="text-sm font-bold text-brand-dark dark:text-dark-heading">Vitrine online</div>
                                        <div className="text-xs text-brand-inactive-text">Link na bio, pedidos no WhatsApp e entregas</div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3 p-3 bg-purple-50 dark:bg-purple-950/40 rounded-lg border border-purple-100 dark:border-purple-900/50">
                                    <div className="w-8 h-8 bg-purple-100 dark:bg-purple-900/40 rounded-lg flex items-center justify-center">
                                        <CheckCircle2 className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                                    </div>
                                    <div>
                                        <div className="text-sm font-bold text-brand-dark dark:text-dark-heading">Sistema de gestão</div>
                                        <div className="text-xs text-brand-inactive-text">Caixa, estoque, agenda, ordem de serviço, Tiny e Bling</div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3 p-3 bg-blue-50 dark:bg-blue-950/40 rounded-lg border border-blue-100 dark:border-blue-900/50">
                                    <div className="w-8 h-8 bg-blue-100 dark:bg-blue-900/40 rounded-lg flex items-center justify-center">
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
                            className="absolute -right-4 md:-right-8 -bottom-6 w-48 bg-white dark:bg-dark-surface rounded-2xl p-4 border border-gray-100 dark:border-dark-border shadow-lg hidden md:block"
                            animate={{ y: [0, -10, 0] }}
                            transition={{ repeat: Infinity, duration: 4, ease: "easeInOut" }}
                        >
                            <div className="flex items-center gap-2 mb-2">
                                <div className="w-8 h-8 bg-brand-green/20 rounded-full flex items-center justify-center">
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

const BentoFeaturesComoAjuda = () => {
    const cards = [
        {
            title: "Vitrine online e WhatsApp",
            subtitle: "VENDAS NO INSTAGRAM E WHATSAPP",
            description: "Pedidos espalhados na conversa? Com o link na bio, o cliente escolhe tudo e o pedido chega pronto com itens, valor e endereço.",
            type: "store"
        },
        {
            title: "Caixa, estoque e integrações",
            subtitle: "CONTROLE NO CADERNO OU SISTEMA",
            description: "Já usa Tiny ou Bling? Sincronize no plano Crescer sem trocar de sistema. Se ainda usa caderno, caixa, estoque e financeiro estão aqui.",
            type: "erp"
        },
        {
            title: "Agenda e ordem de serviço",
            subtitle: "AGENDA E ORÇAMENTOS SOLTOS",
            description: "Deixe o cliente marcar horário online, envie orçamentos em PDF e acompanhe cada ordem de serviço (OS) com fotos.",
            type: "schedule"
        },
        {
            title: "Descoberta de novos clientes",
            subtitle: "DIFÍCIL SER ENCONTRADO",
            description: "Sua loja aparece nas buscas da Dudit para quem procura produtos ou serviços na sua cidade e no Brasil.",
            type: "buy"
        }
    ];

    return (
        <section className="py-24 bg-white dark:bg-dark-surface relative border-t border-gray-100 dark:border-dark-border">
            <GridLines />
            <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
                <SectionHeader
                    subtitle="PROBLEMA → SOLUÇÃO"
                    title="Menos improviso, mais tempo para vender"
                />
                <p className="text-brand-inactive-text max-w-2xl mb-16 text-lg -mt-8">
                    Comece pela vitrine. Quando quiser, organize o resto aqui mesmo.
                </p>

                <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
                    {cards.map((card, idx) => (
                        <motion.div
                            key={idx}
                            initial={{ opacity: 0, y: 20 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            transition={{ delay: idx * 0.1 }}
                            viewport={{ once: true }}
                            className="group flex flex-col justify-between"
                        >
                            <div aria-hidden="true" className="bg-brand-slate dark:bg-dark-border/30 border border-gray-100 dark:border-dark-border h-64 rounded-xl overflow-hidden relative p-6 flex items-center justify-center">
                                {card.type === 'store' && (
                                    <div className="bg-white dark:bg-dark-surface p-4 w-full max-w-[220px] rounded-lg border border-gray-100 dark:border-dark-border text-xs">
                                        <div className="flex items-center gap-2 mb-3 pb-2 border-b border-gray-50 dark:border-dark-border">
                                            <Store className="w-4 h-4 text-brand-dark dark:text-dark-heading" />
                                            <span className="text-[10px] font-bold text-brand-dark dark:text-dark-heading">Sua Vitrine Online</span>
                                        </div>
                                        <div className="bg-gray-50 dark:bg-dark-border/30 p-2 rounded text-[9px] font-mono text-brand-inactive-text mb-2 text-center">
                                            dudit.com.br/sualoja
                                        </div>
                                        <div className="bg-brand-green/10 text-brand-green text-[9px] font-bold py-1 rounded text-center">
                                            Entrega local e frete nacional
                                        </div>
                                    </div>
                                )}

                                {card.type === 'erp' && (
                                    <div className="bg-white dark:bg-dark-surface p-4 w-full max-w-[220px] rounded-lg border border-gray-100 dark:border-dark-border text-xs">
                                        <div className="flex justify-between mb-3 border-b border-gray-50 dark:border-dark-border pb-2">
                                            <span className="text-[10px] font-bold text-brand-inactive-text uppercase">Gestão & ERP</span>
                                            <div className="bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300 px-1.5 py-0.5 rounded text-[8px] font-bold">Sincronizado</div>
                                        </div>
                                        <div className="space-y-1.5 text-[10px]">
                                            <div className="flex justify-between bg-gray-50 dark:bg-dark-border/30 p-1.5 rounded">
                                                <span className="font-medium text-brand-dark dark:text-dark-heading">Caixa e Estoque</span>
                                                <span className="text-brand-green font-bold">Ativo</span>
                                            </div>
                                            <div className="flex justify-between bg-gray-50 dark:bg-dark-border/30 p-1.5 rounded">
                                                <span className="font-medium text-brand-dark dark:text-dark-heading">Tiny / Bling</span>
                                                <span className="text-blue-600 dark:text-blue-400 font-bold">Integrado</span>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {card.type === 'schedule' && (
                                    <div className="bg-white dark:bg-dark-surface p-4 w-full max-w-[220px] rounded-lg border border-gray-100 dark:border-dark-border text-xs">
                                        <div className="flex justify-between items-center mb-3 border-b border-gray-50 dark:border-dark-border pb-2">
                                            <span className="text-[10px] font-bold text-brand-inactive-text uppercase">Agenda Hoje</span>
                                            <Calendar size={12} className="text-brand-inactive-text" />
                                        </div>
                                        <div className="space-y-1.5">
                                            <div className="flex justify-between items-center bg-blue-50 dark:bg-blue-950/40 p-1.5 rounded text-[10px]">
                                                <span className="font-bold text-blue-800 dark:text-blue-300">14:00 - Corte</span>
                                                <span className="text-blue-600 dark:text-blue-400 font-semibold text-[8px]">Confirmado</span>
                                            </div>
                                            <div className="flex justify-between items-center bg-gray-50 dark:bg-dark-border/30 p-1.5 rounded text-[10px]">
                                                <span className="font-bold text-brand-dark dark:text-dark-heading">16:30 - Revisão</span>
                                                <span className="text-brand-green font-semibold text-[8px]">OS aberta</span>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {card.type === 'buy' && (
                                    <div className="bg-white dark:bg-dark-surface p-4 w-full max-w-[220px] rounded-lg border border-gray-100 dark:border-dark-border text-xs">
                                        <div className="flex items-center gap-2 mb-3 pb-2 border-b border-gray-50 dark:border-dark-border">
                                            <Search className="w-3.5 h-3.5 text-brand-green" />
                                            <span className="text-[10px] font-bold text-brand-dark dark:text-dark-heading">Buscar na Dudit</span>
                                        </div>
                                        <div className="space-y-2">
                                            <div className="bg-gray-50 dark:bg-dark-border/30 p-2 rounded flex items-center justify-between">
                                                <span className="text-[10px] text-brand-dark dark:text-dark-heading font-medium">Bolo Caseiro</span>
                                                <span className="text-[8px] text-brand-green font-bold">600m</span>
                                            </div>
                                            <div className="bg-gray-50 dark:bg-dark-border/30 p-2 rounded flex items-center justify-between">
                                                <span className="text-[10px] text-brand-dark dark:text-dark-heading font-medium">Oficina Mecânica</span>
                                                <span className="text-[8px] text-blue-600 dark:text-blue-400 font-bold">1.2 km</span>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                            <div className="pt-5">
                                <span className="text-xs font-bold text-brand-green block mb-1">{card.subtitle}</span>
                                <h3 className="text-lg font-bold text-brand-dark dark:text-dark-heading mb-1">{card.title}</h3>
                                <p className="text-brand-inactive-text text-sm leading-relaxed">{card.description}</p>
                            </div>
                        </motion.div>
                    ))}
                </div>
            </div>
        </section>
    );
};

const ComoFunciona = () => {
    const steps = [
        {
            num: "01",
            title: "Crie sua vitrine",
            desc: "Cadastre o nome do seu negócio, horários e formas de entrega em poucos minutos, sem cartão de crédito.",
        },
        {
            num: "02",
            title: "Adicione produtos ou serviços",
            desc: "Coloque fotos, preços e variações, ou puxe seu catálogo direto do Tiny ou do Bling.",
        },
        {
            num: "03",
            title: "Compartilhe e receba pedidos",
            desc: "Use o link no Instagram e no WhatsApp. Atenda na sua cidade ou ative frete pelos Correios no plano Escalar.",
        },
    ];

    return (
        <section className="py-20 bg-brand-slate/60 dark:bg-dark-border/20 relative border-t border-gray-100 dark:border-dark-border">
            <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
                    <div>
                        <span className="text-sm font-medium tracking-wider uppercase mb-3 block text-brand-inactive-text">
                            COMO A DUDIT FUNCIONA
                        </span>
                        <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-brand-dark dark:text-dark-heading">
                            Do cadastro à primeira venda em 3 passos
                        </h2>
                    </div>
                    <Button asChild variant="outline">
                        <Link
                            href="/institucional/planos"
                            prefetch={false}
                            onClick={() => trackEvent("cta_clicked", { source: "vender_steps", target: "pricing", ...getAcquisitionContext() })}
                        >
                            Ver planos a partir de R$ 0
                        </Link>
                    </Button>
                </div>

                <div className="grid md:grid-cols-3 gap-6">
                    {steps.map((step) => (
                        <div
                            key={step.num}
                            className="bg-white dark:bg-dark-surface p-6 rounded-2xl border border-gray-100 dark:border-dark-border"
                        >
                            <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-brand-green/15 text-brand-green font-bold text-xs mb-4">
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

const ParaQuemVende = () => {
    const [openIndex, setOpenIndex] = useState<number | null>(0);

    const items = [
        {
            num: "01",
            title: "Mais uma vitrine",
            desc: "Chegue até mais pessoas da sua cidade e de todo o Brasil. Sua loja aparece para quem procura o que você vende.",
        },
        {
            num: "02",
            title: "Contato direto",
            desc: "Clientes chamam no WhatsApp ou compram direto na sua vitrine, falando direto com a sua loja.",
        },
        {
            num: "03",
            title: "Mensalidade fixa",
            desc: "Você usa o plano gratuito ou paga apenas uma mensalidade fixa, sem porcentagem sobre os pedidos.",
        },
        {
            num: "04",
            title: "Link na bio",
            desc: "Tenha um catálogo limpo para compartilhar nas redes sociais e usar no Instagram.",
        },
    ];

    return (
        <section className="relative py-24 bg-white dark:bg-dark-surface overflow-hidden border-t border-gray-100 dark:border-dark-border">
            <GridLines />
            <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
                    <motion.div
                        initial={{ opacity: 0, x: -30 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.5 }}
                        className="relative"
                    >
                        <div className="bg-[#eaf7f0] dark:bg-dark-border/40 rounded-3xl p-6 md:p-10">
                            <div className="overflow-hidden">
                                <img
                                    src="https://img.dudit.com.br/static/mascots/MaisUmaVitrine.png"
                                    alt="Seu negócio também pode ser encontrado na Dudit"
                                    className="w-full h-auto object-cover aspect-[4/5]"
                                    onError={(e) => {
                                        const target = e.target as HTMLImageElement;
                                        target.style.display = 'none';
                                        const parent = target.parentElement;
                                        if (parent) {
                                            parent.innerHTML = '<div class="w-full bg-[#eaf7f0] dark:bg-dark-border/40 flex items-center justify-center"></div>';
                                        }
                                    }}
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
                        <span className="text-sm font-medium tracking-wider uppercase mb-4 block text-brand-inactive-text">
                            MAIS UMA PORTA ABERTA
                        </span>
                        <h2 className="text-4xl md:text-5xl font-bold tracking-tight text-brand-dark dark:text-dark-heading mb-6">
                            Seu negócio também pode ser encontrado na Dudit
                        </h2>
                        <p className="text-brand-inactive-text text-lg leading-relaxed mb-10">
                            Você já usa Instagram e WhatsApp? Continue usando. A Dudit é mais uma vitrine para seus produtos e serviços chegarem até mais pessoas.
                        </p>

                        <div className="space-y-0">
                            {items.map((item, idx) => {
                                const isOpen = openIndex === idx;
                                return (
                                    <motion.div
                                        key={idx}
                                        initial={{ opacity: 0, y: 10 }}
                                        whileInView={{ opacity: 1, y: 0 }}
                                        viewport={{ once: true }}
                                        transition={{ delay: idx * 0.08 }}
                                        className={`border-t border-gray-200 dark:border-dark-border ${idx === items.length - 1 ? 'border-b' : ''}`}
                                    >
                                        <button
                                            type="button"
                                            aria-expanded={isOpen}
                                            aria-controls={`home-vende-panel-${idx}`}
                                            onClick={() => setOpenIndex(isOpen ? null : idx)}
                                            className="w-full flex items-center gap-4 py-5 text-left group cursor-pointer"
                                        >
                                            <span className="text-sm font-medium text-brand-inactive-text w-8 shrink-0">
                                                {item.num}.
                                            </span>
                                            <span className={`text-lg font-bold flex-1 transition-colors ${isOpen ? 'text-brand-dark dark:text-dark-heading' : 'text-brand-dark dark:text-dark-heading group-hover:text-brand-green'}`}>
                                                {item.title}
                                            </span>
                                            <ChevronDown
                                                className={`w-5 h-5 text-brand-inactive-text transition-transform duration-300 shrink-0 ${isOpen ? 'rotate-180' : ''}`}
                                            />
                                        </button>
                                        <div
                                            id={`home-vende-panel-${idx}`}
                                            className={`grid transition-[grid-template-rows,opacity] duration-300 ease-in-out ${isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}
                                        >
                                            <div className="overflow-hidden">
                                                <p className="text-brand-inactive-text text-sm leading-relaxed pb-5 pl-12 pr-8">
                                                    {item.desc}
                                                </p>
                                            </div>
                                        </div>
                                    </motion.div>
                                );
                            })}
                        </div>
                    </motion.div>
                </div>
            </div>
        </section>
    );
};

const GlobalScale = () => {
    const planCards = [
        {
            title: "Grátis — R$ 0/mês",
            desc: "Até 15 itens e 25 pedidos/mês. Vitrine, pedidos no WhatsApp, caixa presencial, agenda, orçamentos em PDF e estoque.",
        },
        {
            title: "Crescer — R$ 29,90/mês",
            desc: "Até 100 itens e 150 pedidos/mês. Mercado Pago, integração Tiny e Bling, entrega local configurada, OS e visão de lucro.",
        },
        {
            title: "Escalar — R$ 49,90/mês",
            desc: "Itens e pedidos ilimitados. Frete nacional pelos Correios e transportadoras, fluxo de caixa e DRE (resumo do resultado do mês).",
        },
    ];

    return (
        <section className="py-24 bg-white dark:bg-dark-surface relative border-t border-gray-100 dark:border-dark-border">
            <GridLines />
            <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
                <div className="flex flex-col lg:flex-row min-h-[600px] rounded-3xl overflow-hidden shadow-xl">
                    <div className="flex-1 bg-brand-dark p-12 lg:p-16 flex flex-col justify-center relative z-10">
                        <div className="absolute inset-0 pointer-events-none z-0 flex justify-center w-full h-full opacity-20">
                            <div className="w-px h-full bg-white/10 mx-auto hidden md:block" />
                            <div className="w-px h-full bg-white/10 mx-auto hidden md:block" />
                            <div className="w-px h-full bg-white/10 mx-auto hidden md:block" />
                        </div>

                        <div className="relative z-10 text-white">
                            <span className="text-brand-green text-xs uppercase tracking-widest font-bold mb-4 block">SUA VENDA, SUA MARGEM.</span>
                            <h2 className="text-4xl md:text-5xl font-bold mb-6 leading-tight">Você vende. <br />Você recebe. <br />0% de comissão.</h2>
                            <p className="text-gray-300 text-lg mb-6 max-w-md leading-relaxed">
                                Muitos marketplaces cobram um percentual sobre cada pedido e apertam sua margem. Na Dudit você usa o plano gratuito ou paga uma mensalidade fixa quando o negócio crescer.
                            </p>

                            <div className="mb-6">
                                <Link
                                    href="/ferramentas/calculadora-taxas-marketplace"
                                    prefetch={false}
                                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-green hover:underline"
                                >
                                    Simule na Calculadora de Taxas
                                    <ArrowRight className="w-4 h-4" />
                                </Link>
                            </div>

                            <div className="flex gap-12 pt-4">
                                <div>
                                    <div className="text-3xl font-bold text-brand-green mb-1">0%</div>
                                    <div className="text-gray-300 text-xs">de comissão da Dudit</div>
                                </div>
                                <div>
                                    <div className="text-3xl font-bold text-brand-green mb-1">R$ 0</div>
                                    <div className="text-gray-300 text-xs">para começar no plano grátis</div>
                                </div>
                            </div>
                            <p className="text-gray-400 text-[11px] mt-6 max-w-md">
                                Em pagamentos online pelo Mercado Pago, valem apenas as taxas do meio de pagamento.
                            </p>
                        </div>
                    </div>

                    <div className="flex-1 bg-brand-green relative overflow-hidden flex items-center justify-center p-10 lg:p-12">
                        <div className="absolute inset-0 pointer-events-none">
                            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] border border-white/20 rounded-full opacity-30"></div>
                            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[700px] border border-white/20 rounded-full opacity-30"></div>
                        </div>

                        <div className="relative z-10 w-full max-w-md space-y-4">
                            {planCards.map((plan) => (
                                <div
                                    key={plan.title}
                                    className="bg-white dark:bg-dark-surface rounded-2xl p-4 shadow-sm"
                                >
                                    <h3 className="text-base font-bold text-brand-dark dark:text-dark-heading mb-1">
                                        {plan.title}
                                    </h3>
                                    <p className="text-xs text-brand-inactive-text leading-relaxed">
                                        {plan.desc}
                                    </p>
                                </div>
                            ))}
                            <div className="pt-2">
                                <Link
                                    href="/institucional/planos"
                                    prefetch={false}
                                    className="inline-flex items-center gap-1.5 text-sm font-bold text-white hover:underline"
                                >
                                    Comparar todos os planos
                                    <ArrowRight className="w-4 h-4" />
                                </Link>
                            </div>
                        </div>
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
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
                    <div>
                        <span className="text-sm font-medium tracking-wider uppercase mb-3 block text-brand-inactive-text">
                            SEGMENTOS ATENDIDOS
                        </span>
                        <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-brand-dark dark:text-dark-heading">
                            Feita para diferentes tipos de negócio
                        </h2>
                    </div>
                    <Button asChild variant="outline">
                        <Link href="/institucional/segmentos" prefetch={false}>
                            Ver todos os segmentos
                        </Link>
                    </Button>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {segments.map((segment) => (
                        <Link
                            key={segment.href}
                            href={segment.href}
                            prefetch={false}
                            className="group bg-white dark:bg-dark-surface border border-gray-100 dark:border-dark-border rounded-2xl p-5 flex items-center justify-between hover:border-brand-green/40 transition-colors"
                        >
                            <span className="font-semibold text-sm text-brand-dark dark:text-dark-heading group-hover:text-brand-green transition-colors">
                                {segment.title}
                            </span>
                            <ArrowRight className="w-4 h-4 text-brand-inactive-text group-hover:text-brand-green transition-colors shrink-0" />
                        </Link>
                    ))}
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
                            Coloque sua loja no ar hoje
                        </h2>
                        <p className="text-white/70 text-base md:text-lg leading-relaxed mb-6">
                            Monte sua vitrine em minutos, compartilhe o link na bio e organize seus pedidos sem dividir sua margem.
                        </p>
                        <div className="flex flex-wrap items-center gap-3 justify-center md:justify-start">
                            <Button asChild className="h-11">
                                <Link
                                    href="/auth/login?mode=partner"
                                    prefetch={false}
                                    onClick={() => trackEvent("cta_clicked", { source: "vender_cta", target: "start_selling", ...getAcquisitionContext() })}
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
                            alt="Venda na Dudit"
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
                <BentoFeaturesComoAjuda />
                <ComoFunciona />
                <ParaQuemVende />
                <GlobalScale />
                <SegmentosResumo />
                {/* TODO: adicionar depoimentos e números reais de lojistas quando disponíveis */}
                <FaqSection title="Dúvidas frequentes" items={VENDER_FAQ} />
                <CtaFinal />
            </main>
            <Footer />
        </div>
    );
}
