"use client";

import React from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Button } from '@/components/reusable/Button';
import {
  FileIcon,
  ClockIcon,
  PhoneIcon,
  CheckCircleIcon,
} from '@/lib/icons';
import { GridLines, SectionHeader, CTA, Navbar, Footer, FaqSection } from '@/components/InstitucionalShared';
import { SEGMENTOS_FAQ } from '@/lib/constants/institutional-faq';
import { useRouter } from 'next/navigation';
import { trackEvent, getAcquisitionContext } from '@/lib/analytics';

const segments = [
  {
    title: "Lojas de roupas e calçados",
    description: "Catálogo na bio, grade de cor e tamanho, etiquetas com código de barras e integração com Tiny e Bling.",
    planNote: "Vitrine no Grátis · Grade e Tiny/Bling a partir do Crescer · Correios no Escalar",
    type: "fashion",
    href: "/segmentos/lojas-de-roupas-e-calcados",
  },
  {
    title: "Salões de beleza e barbearias",
    description: "Agenda online 24h para o cliente marcar horário, venda de produtos no caixa e controle de equipe.",
    planNote: "Agenda no Grátis · Equipe a partir do Crescer · Comissões e lembretes no Escalar",
    type: "beauty",
    href: "/segmentos/saloes-e-barbearias",
  },
  {
    title: "Oficinas mecânicas e auto centers",
    description: "Orçamentos com aprovação no WhatsApp, ordem de serviço (OS) com fotos e controle de peças no estoque.",
    planNote: "Orçamentos e peças no Grátis · Ordem de serviço a partir do Crescer",
    type: "technical",
    href: "/segmentos/oficinas-e-tecnicos",
  },
  {
    title: "Assistência técnica de celulares",
    description: "Ficha de entrada com fotos do aparelho, orçamento pelo WhatsApp, baixa de peças e histórico de garantia.",
    planNote: "Orçamentos e peças no Grátis · Ordem de serviço com fotos a partir do Crescer",
    type: "assistance",
    href: "/segmentos/assistencia-tecnica-celulares",
  },
  {
    title: "Confeitarias, docerias e marmitas",
    description: "Cardápio digital na bio com sabores, tamanhos e adicionais, e pedidos organizados no WhatsApp.",
    planNote: "Cardápio no Grátis · Adicionais, pagamento online e entregas locais a partir do Crescer",
    type: "confectionery",
    href: "/segmentos/confeitarias-e-alimentacao",
  },
  {
    title: "Autônomos e prestadores de serviço",
    description: "Vitrine de serviços, orçamentos em PDF enviados pelo WhatsApp e agenda de atendimentos no celular.",
    planNote: "Vitrine, orçamentos e agenda no Grátis · Pagamento online e OS a partir do Crescer",
    type: "freelance",
    href: "/segmentos/autonomos-e-prestadores-de-servicos",
  },
];

const SegmentMockup = ({ type }: { type: string }) => {
  switch (type) {
    case 'confectionery':
      return (
        <div className="bg-white dark:bg-dark-surface p-4 w-full max-w-[240px] rounded-xl border border-brand-border">
          <div className="flex items-center gap-2 mb-3 pb-2 border-b border-brand-gray dark:border-dark-border">
            <div className="w-6 h-6 bg-brand-green rounded-full flex items-center justify-center text-white">
              <PhoneIcon size={12} color="white" />
            </div>
            <span className="text-[10px] font-bold text-brand-inactive-text uppercase">WhatsApp</span>
          </div>
          <div className="bg-brand-gray dark:bg-dark-border/40 p-2 rounded-lg mb-3">
            <p className="text-[10px] text-brand-inactive-text italic">&ldquo;Quero encomendar um bolo de pote para amanhã!&rdquo;</p>
          </div>
          <div className="flex justify-between items-center">
            <div>
              <div className="text-[10px] font-bold text-brand-dark dark:text-dark-heading">Bolo de Pote</div>
              <div className="text-[12px] font-bold text-brand-green">R$ 15,00</div>
            </div>
            <div className="bg-brand-green text-white text-[8px] font-bold px-2 py-1 rounded">PAGO</div>
          </div>
        </div>
      );
    case 'beauty':
      return (
        <div className="bg-white dark:bg-dark-surface p-4 w-full max-w-[240px] rounded-xl border border-brand-border">
          <div className="flex justify-between items-center mb-3">
            <span className="text-[10px] font-bold text-brand-inactive-text uppercase">Agenda Hoje</span>
            <ClockIcon size={12} className="text-brand-inactive-text" />
          </div>
          <div className="space-y-2">
            <div className="flex items-center gap-3 bg-blue-50 dark:bg-blue-950/40 p-2 rounded-lg border border-blue-100 dark:border-blue-900/50">
              <div className="text-[10px] font-bold text-blue-700 dark:text-blue-300">10:30</div>
              <div className="flex-1">
                <div className="text-[10px] font-bold text-gray-900 dark:text-dark-heading">Corte + Barba</div>
                <div className="text-[8px] text-gray-500 dark:text-dark-body">Cliente: Lucas</div>
              </div>
            </div>
            <div className="flex items-center gap-3 bg-brand-gray dark:bg-dark-border/40 p-2 rounded-lg border border-brand-border opacity-60">
              <div className="text-[10px] font-bold text-brand-inactive-text">11:30</div>
              <div className="flex-1">
                <div className="text-[10px] font-bold text-brand-inactive-text">Hidratação</div>
              </div>
            </div>
          </div>
        </div>
      );
    case 'technical':
      return (
        <div className="bg-white dark:bg-dark-surface p-4 w-full max-w-[240px] rounded-xl border border-brand-border">
          <div className="flex justify-between items-center mb-3">
            <span className="text-[10px] font-bold text-brand-inactive-text uppercase">Ordem de Serviço</span>
            <FileIcon size={12} className="text-brand-inactive-text" />
          </div>
          <div className="border-2 border-dashed border-brand-border rounded-lg p-3">
            <div className="text-[10px] font-bold text-brand-dark dark:text-dark-heading mb-1">OS #1284</div>
            <div className="text-[8px] text-brand-inactive-text mb-3">Troca de Óleo + Filtro</div>
            <div className="flex justify-between items-center">
              <div className="text-[10px] font-bold text-brand-dark dark:text-dark-heading">R$ 250,00</div>
              <div className="bg-brand-orange-light dark:bg-brand-orange/20 text-brand-orange text-[8px] font-bold px-2 py-0.5 rounded">EM ANDAMENTO</div>
            </div>
          </div>
        </div>
      );
    case 'assistance':
      return (
        <div className="bg-white dark:bg-dark-surface p-4 w-full max-w-[240px] rounded-xl border border-brand-border">
          <div className="flex justify-between items-center mb-3">
            <span className="text-[10px] font-bold text-brand-inactive-text uppercase">Ficha de Bancada</span>
            <CheckCircleIcon size={12} className="text-brand-green" />
          </div>
          <div className="bg-brand-gray dark:bg-dark-border/40 rounded-lg p-3">
            <div className="flex justify-between items-center mb-1">
              <div className="text-[10px] font-bold text-brand-dark dark:text-dark-heading">OS #2041</div>
              <div className="bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-[8px] font-bold px-2 py-0.5 rounded">APROVADA</div>
            </div>
            <div className="text-[9px] text-brand-inactive-text mb-2">Aparelho Modelo X · Troca de tela</div>
            <div className="flex justify-between items-center pt-2 border-t border-brand-border">
              <div className="text-[8px] text-brand-inactive-text">Garantia 90 dias</div>
              <div className="text-[10px] font-bold text-brand-green">R$ 380,00</div>
            </div>
          </div>
        </div>
      );
    case 'fashion':
      return (
        <div className="bg-white dark:bg-dark-surface p-4 w-full max-w-[240px] rounded-xl border border-brand-border">
          <div className="flex gap-3 mb-3">
            <div className="w-12 h-12 bg-brand-gray dark:bg-dark-border/40 rounded-lg"></div>
            <div className="flex-1">
              <div className="text-[10px] font-bold text-brand-dark dark:text-dark-heading">Camiseta Básica</div>
              <div className="text-[12px] font-bold text-brand-green">R$ 59,90</div>
            </div>
          </div>
          <div className="flex gap-2 mb-3">
            {['P', 'M', 'G'].map(s => (
              <div key={s} className="w-6 h-6 border border-brand-border rounded flex items-center justify-center text-[8px] font-bold">{s}</div>
            ))}
          </div>
          <div className="flex justify-between items-center text-[8px] text-brand-inactive-text">
            <span>Estoque: 12 un</span>
            <span className="text-brand-green font-bold">Vitrine Ativa</span>
          </div>
        </div>
      );
    case 'freelance':
      return (
        <div className="bg-white dark:bg-dark-surface p-4 w-full max-w-[240px] rounded-xl border border-brand-border relative overflow-hidden">
          <div className="absolute top-0 right-0 bg-brand-dark text-white text-[8px] px-2 py-1 rounded-bl-lg">PDF</div>
          <div className="flex items-center gap-2 mb-4">
            <div className="w-6 h-6 bg-brand-green/10 rounded flex items-center justify-center text-brand-green">
              <FileIcon size={12} />
            </div>
            <span className="text-[10px] font-bold text-brand-dark dark:text-dark-heading">Orçamento Profissional</span>
          </div>
          <div className="space-y-1 mb-4">
            <div className="h-1.5 w-full bg-brand-gray dark:bg-dark-border/40 rounded-full"></div>
            <div className="h-1.5 w-3/4 bg-brand-gray dark:bg-dark-border/40 rounded-full"></div>
            <div className="h-1.5 w-1/2 bg-brand-gray dark:bg-dark-border/40 rounded-full"></div>
          </div>
          <div className="w-full py-1.5 text-[8px] font-bold text-center rounded-md bg-brand-green text-white">Enviar por WhatsApp</div>
        </div>
      );
    default:
      return null;
  }
};

const SegmentsHero = () => (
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
            Vitrine online e gestão feitas para o seu ramo de negócio
          </h1>
          <p className="text-brand-inactive-text text-lg md:text-xl mb-8 max-w-lg leading-relaxed">
            De lojas de roupas a barbearias e oficinas, venda com 0% de comissão* e organize seu dia.
          </p>
          <div className="flex flex-wrap gap-4 mb-4">
            <Button asChild>
              <Link
                href="/auth/login?mode=partner"
                prefetch={false}
                onClick={() => trackEvent("cta_clicked", { source: "segmentos_hero", target: "start_selling", ...getAcquisitionContext() })}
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
          className="relative h-[360px] lg:h-[440px] flex items-center justify-center"
        >
          <div className="relative z-10 w-full max-w-[440px]">
            <img
              src="https://img.dudit.com.br/static/mascots/Segmentos.png"
              alt="Mascote Segmentos Dudit"
              className="w-full h-auto"
            />
          </div>
        </motion.div>
      </div>
    </div>
  </section>
);

const SegmentsGrid = () => (
  <section className="py-20 bg-white dark:bg-dark-surface relative border-t border-brand-border">
    <GridLines />
    <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
      <SectionHeader
        subtitle="SOLUÇÕES POR SEGMENTO"
        title="Escolha seu segmento e veja o que você pode usar"
      />
      <p className="text-brand-inactive-text max-w-2xl mb-12 text-lg -mt-8">
        Comece pela vitrine no plano Grátis. Quando precisar de grade de estoque, ordem de serviço ou entregas locais, ative o plano pago.
      </p>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
        {segments.map((segment) => (
          <article key={segment.href} className="group flex flex-col h-full">
            <div
              aria-hidden="true"
              className="bg-brand-gray dark:bg-dark-border/40 border border-brand-border h-60 rounded-xl overflow-hidden relative p-6 flex flex-col items-center justify-center mb-5"
            >
              <span className="text-[10px] font-semibold uppercase tracking-wider text-brand-inactive-text mb-2">
                Exemplo ilustrativo
              </span>
              <SegmentMockup type={segment.type} />
            </div>
            <div className="flex flex-col flex-1">
              <span className="text-xs font-semibold text-brand-green mb-1.5">
                {segment.planNote}
              </span>
              <Link
                href={segment.href}
                prefetch={false}
                onClick={() => trackEvent("cta_clicked", { source: "segmentos_card", target: "segment", segment: segment.type, ...getAcquisitionContext() })}
                className="group/link block"
              >
                <h3 className="text-xl font-bold text-brand-dark dark:text-dark-heading mb-2 group-hover/link:text-brand-green transition-colors">
                  {segment.title}
                </h3>
                <p className="text-brand-inactive-text text-sm leading-relaxed">
                  {segment.description}
                </p>
              </Link>
            </div>
          </article>
        ))}
      </div>
    </div>
  </section>
);

const OutrosSegmentos = () => (
  <section className="py-16 bg-brand-slate/60 dark:bg-dark-border/20 relative border-t border-brand-border">
    <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
      <div className="max-w-2xl">
        <h2 className="text-2xl md:text-3xl font-bold text-brand-dark dark:text-dark-heading mb-2">
          Funciona para outros tipos de negócio também
        </h2>
        <p className="text-brand-inactive-text text-base leading-relaxed">
          A Dudit também atende mercadinhos, pet shops, delivery e restaurantes, clínicas de estética e lojas de artesanato. Você monta sua vitrine com os recursos que fazem sentido para a sua rotina.
        </p>
      </div>
      <Link
        href="/institucional/planos"
        prefetch={false}
        className="text-sm font-semibold text-brand-dark dark:text-dark-heading hover:text-brand-green underline underline-offset-4 shrink-0"
      >
        Comparar todos os recursos por plano
      </Link>
    </div>
  </section>
);

export default function SegmentsPage() {
  const router = useRouter();

  const onNavigate = (page: string) => {
    if (page === 'home') router.push('/institucional/inicio');
    else if (page === 'segments') router.push('/institucional/segmentos');
    else if (page === 'pricing') router.push('/institucional/planos');
    else if (page === 'terms') router.push('/institucional/termos');
    else if (page === 'privacidade') router.push('/institucional/privacidade');
    else if (page === 'about') router.push('/institucional/sobre');
    else if (page === 'start-selling') router.push('/auth/login?mode=partner');
    else if (page === 'explore') router.push('/explorar');
    else router.push('/');
  };

  return (
    <div className="min-h-screen bg-white dark:bg-dark-surface">
      <Navbar onNavigate={onNavigate} />
      <main>
        <SegmentsHero />
        <SegmentsGrid />
        <OutrosSegmentos />
        <FaqSection
          title="Dúvidas sobre os segmentos"
          items={SEGMENTOS_FAQ}
          footerLinks={[
            { label: "Ver planos e preços", href: "/institucional/planos" },
            { label: "Abrir Central de Ajuda", href: "/ajuda" },
            { label: "Ler o Blog do Dino", href: "/blog" },
            { label: "Ver como a Dudit funciona", href: "/institucional/inicio" },
          ]}
        />
        <CTA
          title="Escolha seu segmento e abra sua vitrine"
          description="Cadastre seu negócio em minutos, sem cartão de crédito e sem fidelidade."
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
