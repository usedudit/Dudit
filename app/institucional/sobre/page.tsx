"use client";

import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
    Search,
    Store,
    CheckCircle2,
} from 'lucide-react';
import { Button } from '@/components/reusable/Button';
import { GridLines, SectionHeader, Navbar, Footer, CTA, FaqSection } from '@/components/InstitucionalShared';
import { INSTITUTIONAL_FAQ } from '@/lib/constants/institutional-faq';
import { InstagramIcon, WhatsappIcon } from '@/lib/icons';
import { trackEvent, getAcquisitionContext } from '@/lib/analytics';

const SobreHero = ({ onNavigate }: { onNavigate: (page: string) => void }) => (
    <section className="relative bg-white dark:bg-dark-surface pt-32 pb-20 overflow-hidden flex flex-col justify-center">
        <GridLines />
        <div className="flex-1 flex flex-col max-w-[1400px] w-full mx-auto px-4 relative z-10">
            <div className="grid lg:grid-cols-2 gap-12 items-center">
                <motion.div
                    initial={{ opacity: 0, y: 30 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6 }}
                >
                    <h1 className="text-4xl md:text-5xl font-bold text-brand-dark dark:text-dark-heading mb-6 leading-tight">
                        Mais um canal de vendas para negócios locais e nacionais — com 0% de comissão.
                    </h1>
                    <p className="text-brand-inactive-text text-lg md:text-xl mb-8 max-w-lg leading-relaxed">
                        Use a Dudit como vitrine online e marketplace sem precisar trocar o sistema que você já usa. E para quem presta serviços ou ainda não tem sistema, agenda, ordens de serviço, orçamentos e gestão já vêm inclusos.
                    </p>
                    <div className="flex flex-wrap gap-4">
                        <Button onClick={() => { trackEvent("cta_clicked", { source: "sobre_hero", target: "start_selling", ...getAcquisitionContext() }); onNavigate('start-selling'); }}>Começar grátis</Button>
                        <Button variant="outline" onClick={() => { trackEvent("cta_clicked", { source: "sobre_hero", target: "explore", ...getAcquisitionContext() }); onNavigate('explore'); }}>Explorar Dudit</Button>
                    </div>
                </motion.div>

                <motion.div
                    initial={{ opacity: 0, x: 50 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.8, delay: 0.2 }}
                    className="relative h-[400px] lg:h-[500px] flex items-center justify-center"
                >
                    <div className="relative z-10 w-full max-w-[460px]">
                        <img
                            src="https://img.dudit.com.br/static/mascots/OndeVoceEsta.png"
                            alt="Mascote da Dudit representando vendas locais e entregas para todo o Brasil"
                            className="w-full h-auto object-contain"
                        />
                    </div>
                    <div className="absolute inset-0 bg-brand-gray/50 dark:bg-dark-border/30 rounded-[4rem] transform rotate-6 scale-90 -z-10"></div>
                    <div className="absolute inset-0 bg-brand-green/5 rounded-[4rem] transform -rotate-3 scale-95 -z-10"></div>
                </motion.div>
            </div>
        </div>
    </section>
);

const PorQueExiste = ({ onNavigate }: { onNavigate: (page: string) => void }) => {
    return (
        <section className="py-24 bg-white dark:bg-dark-surface relative border-t border-gray-100 dark:border-dark-border">
            <GridLines />
            <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
                <SectionHeader
                    subtitle="POR QUE CRIAMOS A DUDIT"
                    title="Vender e organizar um negócio não precisava ser tão caro nem tão espalhado"
                />

                <div className="grid md:grid-cols-2 gap-12 items-center">
                    <div>
                        <p className="text-brand-dark dark:text-dark-heading text-lg md:text-xl font-medium leading-relaxed mb-6">
                            A Dudit nasceu de uma dor muito real de quem empreende no Brasil: vender online sem abrir mão da própria margem.
                        </p>
                        <p className="text-brand-inactive-text text-base leading-relaxed mb-6">
                            Hoje, quem tem loja ou presta serviço acaba preso entre vender só no improviso do WhatsApp ou pagar de 12% a 20% por venda em marketplaces tradicionais. E quem já tem um sistema na loja não quer passar pela dor de cabeça de migrar de ERP só para abrir mais um canal online.
                        </p>
                        <p className="text-brand-inactive-text text-base leading-relaxed mb-6">
                            <strong className="text-brand-dark dark:text-dark-heading">Criamos a Dudit para ser antes de tudo uma vitrine e um canal de vendas a mais com 0% de comissão:</strong> funciona junto com o sistema que você já usa (com integração nativa a Tiny ERP e Bling), com entrega local e envio para todo o Brasil. E para quem presta serviços ou ainda não tem sistema, agenda, orçamentos, OS e ERP já vêm inclusos sem custo extra.
                        </p>
                    </div>

                    <div className="bg-brand-slate dark:bg-dark-border/30 border border-gray-100 dark:border-dark-border p-8 rounded-2xl relative">
                        <div className="space-y-4">
                            <div className="flex items-start gap-3.5 bg-white dark:bg-dark-surface p-4 rounded-xl border border-gray-100 dark:border-dark-border shadow-xs">
                                <div className="w-8 h-8 rounded-full bg-green-100 dark:bg-green-900/40 flex items-center justify-center text-green-700 dark:text-green-300 font-bold text-xs shrink-0 mt-0.5">1</div>
                                <div>
                                    <div className="text-sm text-brand-dark dark:text-dark-heading font-bold mb-1">Para quem vende e presta serviços</div>
                                    <div className="text-xs text-brand-inactive-text leading-relaxed">Vitrine online e marketplace com 0% de comissão, entrega local e envio nacional. Mantém seu ERP atual (integra com Tiny e Bling) e ainda traz agenda, OS, orçamentos, PDV e estoque inclusos como bônus.</div>
                                </div>
                            </div>
                            <div className="flex items-start gap-3.5 bg-white dark:bg-dark-surface p-4 rounded-xl border border-gray-100 dark:border-dark-border shadow-xs">
                                <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center text-blue-600 dark:text-blue-400 font-bold text-xs shrink-0 mt-0.5">2</div>
                                <div>
                                    <div className="text-sm text-brand-dark dark:text-dark-heading font-bold mb-1">Para quem compra</div>
                                    <div className="text-xs text-brand-inactive-text leading-relaxed">Descobre lojas, produtos e serviços por perto ou com entrega para todo o Brasil, compra direto no catálogo ou fala no WhatsApp sem intermediários.</div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
};

const BentoPillars = () => {
    const cards = [
        {
            title: "Vitrine e canal de vendas",
            subtitle: "MARKETPLACE · 0% DE COMISSÃO",
            description: "Receba pedidos na sua cidade ou envie para todo o Brasil sem pagar comissão por venda e sem abandonar sua rotina atual.",
            type: "sell"
        },
        {
            title: "Integra seu ERP ou inclui gestão",
            subtitle: "SEM TROCAR DE SISTEMA",
            description: "Já usa sistema? Conecte Tiny ERP ou Bling, ou use a Dudit só para vender. Para serviços, agenda, OS e orçamentos vêm prontos — e PDV, estoque e financeiro ficam de bônus se precisar.",
            type: "organize"
        },
        {
            title: "Descoberta para clientes",
            subtitle: "PARA QUEM COMPRA",
            description: "Clientes encontram lojas e prestadores por perto ou com envio nacional, agendam serviços e compram com contato direto.",
            type: "buy"
        }
    ];

    return (
        <section className="py-24 bg-white dark:bg-dark-surface relative border-t border-gray-100 dark:border-dark-border">
            <GridLines />
            <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
                <SectionHeader
                    subtitle="COMO A DUDIT FUNCIONA"
                    title="Uma vitrine para vender mais — com gestão opcional de bônus"
                />
                <p className="text-brand-inactive-text max-w-2xl mb-16 text-lg -mt-8">
                    Use só como canal de vendas se já tem sistema, ative agenda e OS se presta serviços ou aproveite o ERP incluso se ainda não tiver um.
                </p>

                <div className="grid md:grid-cols-3 gap-8">
                    {cards.map((card, idx) => (
                        <motion.div
                            key={idx}
                            initial={{ opacity: 0, y: 20 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            transition={{ delay: idx * 0.1 }}
                            viewport={{ once: true }}
                            className="group flex flex-col justify-between"
                        >
                            <div className="bg-brand-slate dark:bg-dark-border/30 border border-gray-100 dark:border-dark-border h-64 rounded-xl overflow-hidden relative p-6 flex items-center justify-center">
                                {card.type === 'buy' && (
                                    <div className="bg-white dark:bg-dark-surface p-4 w-full max-w-[240px] rounded-lg border border-gray-100 dark:border-dark-border text-xs">
                                        <div className="flex items-center gap-2 mb-3 pb-2 border-b border-gray-50 dark:border-dark-border">
                                            <Search className="w-4 h-4 text-brand-green" />
                                            <span className="text-[10px] font-bold text-brand-dark dark:text-dark-heading">O que você precisa hoje</span>
                                        </div>
                                        <div className="space-y-2 text-[10px]">
                                            <div className="bg-gray-50 dark:bg-dark-border/30 p-2 rounded flex justify-between font-medium">
                                                <span>Lojas e Mercados</span>
                                                <span className="text-brand-green font-bold">Perto de mim</span>
                                            </div>
                                            <div className="bg-gray-50 dark:bg-dark-border/30 p-2 rounded flex justify-between font-medium">
                                                <span>Envio Nacional</span>
                                                <span className="text-blue-600 dark:text-blue-400 font-bold">Todo o Brasil</span>
                                            </div>
                                        </div>
                                    </div>
                                )}
                                {card.type === 'sell' && (
                                    <div className="bg-white dark:bg-dark-surface p-4 w-full max-w-[240px] rounded-lg border border-gray-100 dark:border-dark-border text-xs">
                                        <div className="flex items-center gap-2 mb-3 pb-2 border-b border-gray-50 dark:border-dark-border">
                                            <Store className="w-4 h-4 text-brand-dark dark:text-dark-heading" />
                                            <span className="text-[10px] font-bold text-brand-dark dark:text-dark-heading">Vitrine Aberta</span>
                                        </div>
                                        <div className="text-center py-2">
                                            <div className="text-xs font-bold text-brand-dark dark:text-dark-heading">dudit.com.br/sualoja</div>
                                            <div className="text-[10px] text-brand-green font-semibold mt-1">0% de comissão sobre vendas</div>
                                        </div>
                                    </div>
                                )}
                                {card.type === 'organize' && (
                                    <div className="bg-white dark:bg-dark-surface p-4 w-full max-w-[240px] rounded-lg border border-gray-100 dark:border-dark-border text-xs">
                                        <div className="flex items-center gap-2 mb-3 pb-2 border-b border-gray-50 dark:border-dark-border">
                                            <CheckCircle2 className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                                            <span className="text-[10px] font-bold text-brand-dark dark:text-dark-heading">Do seu jeito</span>
                                        </div>
                                        <div className="space-y-1.5 text-[10px] text-brand-inactive-text">
                                            <div className="flex justify-between"><span>Tiny / Bling</span><span className="text-blue-600 dark:text-blue-400 font-bold">Integrado</span></div>
                                            <div className="flex justify-between"><span>Agenda & OS</span><span className="text-brand-dark dark:text-dark-heading font-bold">Pronto p/ serviços</span></div>
                                            <div className="flex justify-between"><span>ERP Dudit</span><span className="text-brand-green font-bold">Bônus opcional</span></div>
                                        </div>
                                    </div>
                                )}
                            </div>
                            <div className="pt-6">
                                <span className="text-xs font-bold text-brand-green block mb-1">{card.subtitle}</span>
                                <h4 className="text-xl font-bold text-brand-dark dark:text-dark-heading mb-2">{card.title}</h4>
                                <p className="text-brand-inactive-text text-sm leading-relaxed">{card.description}</p>
                            </div>
                        </motion.div>
                    ))}
                </div>
            </div>
        </section>
    );
};

const SemComplicacao = () => {
    return (
        <section className="py-24 bg-white dark:bg-dark-surface relative border-t border-gray-100 dark:border-dark-border">
            <GridLines />
            <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
                <div className="flex flex-col lg:flex-row min-h-[500px] rounded-3xl overflow-hidden shadow-xl">
                    <div className="flex-1 bg-brand-dark p-12 lg:p-16 flex flex-col justify-center relative z-10">
                        <span className="text-brand-green text-xs uppercase tracking-widest font-bold mb-4 block">SEM COMPLICAÇÃO</span>
                        <h2 className="text-3xl md:text-4xl font-bold text-white mb-6 leading-tight">
                            A Dudit não precisa substituir tudo que você já usa.
                        </h2>
                        <p className="text-brand-inactive-text text-base md:text-lg mb-8 max-w-md leading-relaxed">
                            Continue usando o Instagram para divulgar, o WhatsApp para atender e o sistema que você já tem na sua loja. A Dudit entra como mais um canal de vendas — local e nacional — e só entra com gestão, agenda ou OS onde realmente fizer sentido para você.
                        </p>
                    </div>

                    <div className="flex-1 bg-brand-green relative overflow-hidden flex items-center justify-center p-12">
                        <div className="relative z-10 w-full max-w-[340px] space-y-4">
                            <div className="bg-white dark:bg-dark-surface rounded-2xl p-4 flex items-center gap-3 shadow-md">
                                <div className="w-10 h-10 rounded-full bg-pink-50 dark:bg-pink-950/40 flex items-center justify-center"><InstagramIcon /></div>
                                <div>
                                    <div className="text-xs font-bold text-brand-dark dark:text-dark-heading">Instagram</div>
                                    <div className="text-[10px] text-brand-inactive-text">Coloque seu link Dudit na bio</div>
                                </div>
                            </div>
                            <div className="bg-white dark:bg-dark-surface rounded-2xl p-4 flex items-center gap-3 shadow-md">
                                <div className="w-10 h-10 rounded-full bg-green-50 dark:bg-green-950/40 flex items-center justify-center"><WhatsappIcon /></div>
                                <div>
                                    <div className="text-xs font-bold text-brand-dark dark:text-dark-heading">WhatsApp</div>
                                    <div className="text-[10px] text-brand-inactive-text">Receba pedidos organizados na hora</div>
                                </div>
                            </div>
                            <div className="bg-white dark:bg-dark-surface rounded-2xl p-4 flex items-center gap-3 shadow-md">
                                <div className="w-10 h-10 rounded-full bg-purple-50 dark:bg-purple-950/40 flex items-center justify-center">
                                    <CheckCircle2 className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                                </div>
                                <div>
                                    <div className="text-xs font-bold text-brand-dark dark:text-dark-heading">Seu sistema atual (ERP)</div>
                                    <div className="text-[10px] text-brand-inactive-text">Continue usando sem migrar (ou integre Tiny ERP e Bling)</div>
                                </div>
                            </div>
                            <div className="bg-white dark:bg-dark-surface rounded-2xl p-4 flex items-center gap-3 shadow-md">
                                <div className="w-10 h-10 rounded-full bg-brand-green/20 flex items-center justify-center"><img src="https://img.dudit.com.br/static/Icon.png" alt="Ícone da Dudit" className="w-6 h-6 object-contain" /></div>
                                <div>
                                    <div className="text-xs font-bold text-brand-dark dark:text-dark-heading">Dudit</div>
                                    <div className="text-[10px] text-brand-inactive-text">Mais um canal de vendas local e nacional (com gestão opcional)</div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
};

export default function SobrePage() {
    const router = useRouter();

    const onNavigate = (page: string) => {
        if (page === 'home') router.push('/institucional/inicio');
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
                <SobreHero onNavigate={onNavigate} />
                <PorQueExiste onNavigate={onNavigate} />
                <BentoPillars />
                <SemComplicacao />
                <FaqSection
                    title="Dúvidas Frequentes sobre a Dudit"
                    description="Tire suas dúvidas sobre alcance local e nacional, taxas, entrega e ferramentas de gestão da Dudit."
                    items={INSTITUTIONAL_FAQ}
                />
                <CTA onNavigate={onNavigate} />
            </main>
            <Footer onNavigate={onNavigate} />
        </div>
    );
}
