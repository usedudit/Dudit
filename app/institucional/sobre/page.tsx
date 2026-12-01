"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Button } from '@/components/reusable/Button';
import { GridLines, SectionHeader, Navbar, Footer, CTA, FaqSection } from '@/components/InstitucionalShared';
import { SOBRE_FAQ } from '@/lib/constants/institutional-faq';
import { trackEvent, getAcquisitionContext } from '@/lib/analytics';

const SobreHero = () => (
    <section className="relative bg-white dark:bg-dark-surface pt-32 pb-20 overflow-hidden flex flex-col justify-center">
        <GridLines />
        <div className="flex-1 flex flex-col max-w-[1400px] w-full mx-auto px-4 relative z-10">
            <div className="grid lg:grid-cols-2 gap-12 items-center">
                <motion.div
                    initial={{ opacity: 0, y: 24 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5 }}
                >
                    <h1 className="text-4xl md:text-5xl font-bold text-brand-dark dark:text-dark-heading mb-6 leading-tight">
                        Sobre a Dudit: vender online com <span className="text-brand-green">0% de comissão*</span>
                    </h1>
                    <p className="text-brand-inactive-text text-lg md:text-xl mb-8 max-w-lg leading-relaxed">
                        A Dudit é um marketplace com vitrine online e sistema de gestão para pequenos negócios.
                    </p>
                    <div className="flex flex-wrap gap-4 mb-4">
                        <Button asChild>
                            <Link
                                href="/auth/login?mode=partner"
                                prefetch={false}
                                onClick={() => trackEvent("cta_clicked", { source: "sobre_hero", target: "start_selling", ...getAcquisitionContext() })}
                            >
                                Criar minha loja
                            </Link>
                        </Button>
                        <Button asChild variant="outline">
                            <Link href="/institucional/planos" prefetch={false}>
                                Ver planos
                            </Link>
                        </Button>
                    </div>
                    <p className="text-sm text-brand-dark/80 dark:text-dark-body">
                        *Em pagamentos online, valem apenas as taxas do meio de pagamento.
                    </p>
                </motion.div>

                <motion.div
                    initial={{ opacity: 0, x: 40 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.6, delay: 0.15 }}
                    className="relative h-[340px] lg:h-[420px] flex items-center justify-center"
                >
                    <div className="relative z-10 w-full max-w-[400px]">
                        <img
                            src="https://img.dudit.com.br/static/mascots/OndeVoceEsta.png"
                            alt="Mascote da Dudit representando vendas locais e entregas para todo o Brasil"
                            className="w-full h-auto object-contain"
                        />
                    </div>
                </motion.div>
            </div>
        </div>
    </section>
);

const PorQueExiste = () => (
    <section className="py-20 bg-white dark:bg-dark-surface relative border-t border-gray-100 dark:border-dark-border">
        <GridLines />
        <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
            <SectionHeader
                subtitle="NOSSO PROPÓSITO"
                title="Por que criamos a Dudit"
            />
            <div className="max-w-3xl space-y-4 text-brand-inactive-text text-base md:text-lg leading-relaxed -mt-6">
                <p className="text-brand-dark dark:text-dark-heading font-medium">
                    Vender pela internet ainda custa caro para quem tem um pequeno negócio.
                </p>
                <p>
                    Muitos vendedores ficam entre anotar pedidos soltos no WhatsApp ou dividir cada venda com marketplaces que cobram comissão.
                </p>
                <p>
                    A Dudit nasceu para oferecer vitrine online com mensalidade fixa e ferramentas de gestão no mesmo lugar, para usar no seu ritmo.
                </p>
            </div>
        </div>
    </section>
);

const QuemFaz = () => (
    <section className="py-20 bg-brand-slate/60 dark:bg-dark-border/20 relative border-t border-gray-100 dark:border-dark-border">
        <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
            <SectionHeader
                subtitle="QUEM SOMOS"
                title="Quem faz a Dudit"
            />
            <div className="grid md:grid-cols-2 gap-8 -mt-4">
                <div className="bg-white dark:bg-dark-surface p-8 rounded-2xl border border-gray-100 dark:border-dark-border">
                    <h3 className="text-xl font-bold text-brand-dark dark:text-dark-heading mb-3">
                        Nossa história
                    </h3>
                    <p className="text-brand-inactive-text text-sm md:text-base leading-relaxed">
                        [PREENCHER: história dos fundadores, ano de criação e o motivo prático que fez a Dudit sair do papel.]
                    </p>
                </div>

                <div className="bg-white dark:bg-dark-surface p-8 rounded-2xl border border-gray-100 dark:border-dark-border">
                    <h3 className="text-xl font-bold text-brand-dark dark:text-dark-heading mb-3">
                        Onde ficamos e dados da empresa
                    </h3>
                    <ul className="space-y-2 text-sm md:text-base text-brand-inactive-text">
                        <li><strong className="text-brand-dark dark:text-dark-heading">Empresa:</strong> [PREENCHER: razão social]</li>
                        <li><strong className="text-brand-dark dark:text-dark-heading">CNPJ:</strong> [PREENCHER: CNPJ]</li>
                        <li><strong className="text-brand-dark dark:text-dark-heading">Cidade/Estado:</strong> [PREENCHER: cidade e estado da sede]</li>
                        <li>
                            <strong className="text-brand-dark dark:text-dark-heading">Contato:</strong>{" "}
                            <a href="mailto:contato@dudit.com.br" className="underline hover:text-brand-green">
                                contato@dudit.com.br
                            </a>{" "}
                            ou pela página{" "}
                            <Link href="/institucional/contato" prefetch={false} className="underline hover:text-brand-green">
                                Fale com a gente
                            </Link>
                        </li>
                    </ul>
                </div>
            </div>
            {/* TODO: adicionar foto real da equipe ou dos fundadores quando disponível. */}
        </div>
    </section>
);

const Valores = () => {
    const items = [
        {
            title: "A margem da venda é de quem trabalha",
            desc: "Preferimos cobrar uma mensalidade fixa e transparente, mantendo 0% de comissão sobre os pedidos.",
        },
        {
            title: "Contato direto entre loja e cliente",
            desc: "Quem compra fala direto com quem vende no WhatsApp ou na vitrine, sem barreiras entre vocês.",
        },
        {
            title: "Tecnologia simples que cresce com você",
            desc: "Comece pela vitrine. Quando quiser organizar caixa, estoque, agenda e ordem de serviço, está tudo aqui. Quem já usa Tiny ou Bling também pode integrar sem trocar de sistema.",
        },
    ];

    return (
        <section className="py-20 bg-white dark:bg-dark-surface relative border-t border-gray-100 dark:border-dark-border">
            <GridLines />
            <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
                <SectionHeader
                    subtitle="PRINCÍPIOS"
                    title="No que acreditamos"
                />
                <div className="grid md:grid-cols-3 gap-6 -mt-4">
                    {items.map((item) => (
                        <div key={item.title} className="p-6 rounded-2xl border border-gray-100 dark:border-dark-border bg-brand-slate/40 dark:bg-dark-border/20">
                            <h3 className="text-lg font-bold text-brand-dark dark:text-dark-heading mb-2">{item.title}</h3>
                            <p className="text-sm text-brand-inactive-text leading-relaxed">{item.desc}</p>
                        </div>
                    ))}
                </div>
            </div>
        </section>
    );
};

const DoisPublicos = () => (
    <section className="py-20 bg-brand-slate/60 dark:bg-dark-border/20 relative border-t border-gray-100 dark:border-dark-border">
        <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
            <SectionHeader
                subtitle="ECOSSISTEMA"
                title="Como a Dudit conecta quem vende e quem compra"
            />
            <div className="grid md:grid-cols-2 gap-6 -mt-4">
                <div className="bg-white dark:bg-dark-surface p-8 rounded-2xl border border-gray-100 dark:border-dark-border">
                    <h3 className="text-xl font-bold text-brand-dark dark:text-dark-heading mb-2">Para quem vende</h3>
                    <p className="text-sm md:text-base text-brand-inactive-text leading-relaxed mb-4">
                        Lojas físicas, MEIs e autônomos colocam produtos e serviços no ar, recebem pedidos no WhatsApp e acompanham clientes no mesmo painel.
                    </p>
                    <Link href="/institucional/segmentos" prefetch={false} className="text-sm font-semibold text-brand-green hover:underline">
                        Ver soluções por segmento
                    </Link>
                </div>

                <div className="bg-white dark:bg-dark-surface p-8 rounded-2xl border border-gray-100 dark:border-dark-border">
                    <h3 className="text-xl font-bold text-brand-dark dark:text-dark-heading mb-2">Para quem compra</h3>
                    <p className="text-sm md:text-base text-brand-inactive-text leading-relaxed mb-4">
                        Clientes encontram negócios perto de casa ou que enviam para todo o Brasil, comparam ofertas e marcam horário direto com o profissional.
                    </p>
                    <Link href="/explorar" prefetch={false} className="text-sm font-semibold text-brand-green hover:underline">
                        Explorar lojas e serviços
                    </Link>
                </div>
            </div>
        </div>
    </section>
);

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
                <SobreHero />
                <PorQueExiste />
                <QuemFaz />
                <Valores />
                <DoisPublicos />
                <FaqSection
                    title="Perguntas frequentes sobre a Dudit"
                    items={SOBRE_FAQ}
                    footerLinks={[
                        { label: "Falar com a equipe", href: "/institucional/contato" },
                        { label: "Abrir Central de Ajuda", href: "/ajuda" },
                        { label: "Ler o Blog do Dino", href: "/blog" },
                        { label: "Ver planos e preços", href: "/institucional/planos" },
                    ]}
                />
                <CTA
                    title="Quer colocar seu negócio na Dudit?"
                    description="Abra sua vitrine em minutos e teste sem contrato de fidelidade."
                    primaryLabel="Começar grátis"
                    primaryHref="/auth/login?mode=partner"
                    secondaryLabel="Ver planos"
                    secondaryHref="/institucional/planos"
                />
            </main>
            <Footer onNavigate={onNavigate} />
        </div>
    );
}
