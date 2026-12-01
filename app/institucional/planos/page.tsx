"use client";

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '@/components/reusable/Button';
import {
   CheckCircleIcon,
   XIcon,
   ChevronDownIcon,
   MoneyIcon,
   ArrowRightIcon
} from '@/lib/icons';
import { GridLines, Navbar, Footer, CTA } from '../../../components/InstitucionalShared';
import { safeJsonLdStringify } from "@/lib/utils/safe-json-ld";
import { useRouter } from 'next/navigation';
import { Badge } from '@/components/reusable/Badge';
import { trackEvent, getAcquisitionContext } from '@/lib/analytics';


const PricingHero = () => {
   return (
      <section className="relative bg-white dark:bg-dark-surface pt-32 pb-16 overflow-hidden flex flex-col justify-center text-center">
         <GridLines />
         <div className="flex-1 flex flex-col max-w-[1400px] w-full mx-auto px-4">
            <motion.div
               initial={{ opacity: 0, y: 30 }}
               animate={{ opacity: 1, y: 0 }}
               transition={{ duration: 0.6 }}
            >
               <Badge icon={<MoneyIcon />} variant="green">
                  Nossos Planos
               </Badge>

               <h1 className="text-5xl font-bold text-brand-dark dark:text-dark-heading leading-tight mb-6">
                  Venda na sua cidade ou envie para todo o Brasil. Com 0% de comissão.
               </h1>

               <p className="text-brand-inactive-text text-lg max-w-2xl mx-auto">
                  Use a Dudit como mais um canal de vendas na sua cidade ou no Brasil inteiro, com 0% de comissão e sem fidelidade. Não precisa trocar seu sistema atual — e agenda, OS e gestão já vêm inclusos caso você queira usar.
               </p>
            </motion.div>
         </div>
      </section>
   )
}

const PricingCards = () => {
   const plans = [
      {
         name: "Começar",
         ctaLabel: "Começar grátis",
         price: "0",
         highlight: false,
         objective: "Pra abrir sua vitrine e começar a vender sem comissão",
         features: [
            "Vitrine online e presença no marketplace Dudit",
            "Pedidos e agendamentos pelo WhatsApp",
            "Agenda com agendamentos online (para serviços)",
            "Orçamentos simples e profissionais",
            "Cadastro rápido de produtos e serviços",
            "Registro fácil de pedidos e vendas",
            "Bônus opcional: PDV, estoque e clientes integrados"
         ],
         limits: [
            "Até 15 itens no catálogo",
            "Até 25 pedidos por mês",
            "1 usuário"
         ],
         variant: "outline" as const,
         popular: false,
         isDark: false
      },
      {
         name: "Crescer",
         ctaLabel: "Começar no Crescer",
         price: "29,90",
         highlight: false,
         popular: true,
         objective: "Pra vender mais, aceitar pagamento online e integrar seu ERP",
         features: [
            "Tudo do plano Começar +",
            "Receba pedidos direto pelo sistema",
            "Pagamentos online com Mercado Pago",
            "Integração nativa com Tiny ERP e Bling",
            "Cupons para vender mais",
            "Variações de produtos (cor, tamanho e mais)",
            "Complementos e adicionais",
            "Gestão de trocas e devoluções",
            "Configuração simples de entregas locais",
            "Controle financeiro com visão do lucro",
            "Relatórios do negócio",
            "Gestão organizada de fornecedores",
            "Ordens de serviço em um só lugar"
         ],
         limits: [
            "Até 100 itens no catálogo",
            "Até 150 pedidos por mês",
            "3 usuários"
         ],
         variant: "outline" as const,
         isDark: false
      },
      {
         name: "Escalar",
         ctaLabel: "Começar no Escalar",
         price: "49,90",
         highlight: true,
         popular: false,
         objective: "Pra vender sem limites para todo o Brasil",
         features: [
            "Tudo do plano Crescer +",
            "Frete nacional automático (Correios e transportadoras)",
            "Financeiro completo com fluxo de caixa e DRE",
            "Controle de expedição e envios",
            "Campanhas promocionais",
            "Metas e desempenho da equipe",
            "Lembretes e envios automáticos via WhatsApp",
            "Importação de XML (NF-e)",
            "Planos e assinaturas recorrentes"
         ],
         limits: [
            "Itens e pedidos ilimitados",
            "Ordens de serviço ilimitadas",
            "Agendamentos ilimitados",
            "Planos e assinaturas recorrentes ilimitados",
            "Até 15 imagens por item",
            "10 usuários",
         ],
         variant: "default" as const,
         isDark: true
      }
   ];

   return (
      <section className="bg-white dark:bg-dark-surface pb-24 relative">
         <div className="max-w-[1400px] w-full mx-auto px-4">
            <div className="grid md:grid-cols-3 gap-8 items-stretch pt-8">
               {plans.map((plan, index) => (
                  <motion.div
                     key={plan.name}
                     initial={{ opacity: 0, y: 20 }}
                     whileInView={{ opacity: 1, y: 0 }}
                     viewport={{ once: true }}
                     transition={{ delay: index * 0.1 }}
                     className={`rounded-3xl p-8 flex flex-col h-full relative border overflow-hidden transition-all duration-300 ${plan.isDark
                        ? 'bg-brand-dark border-brand-dark md:-translate-y-4 shadow-xl'
                        : plan.popular
                           ? 'bg-white dark:bg-dark-surface border-2 border-brand-green md:-translate-y-2 shadow-lg'
                           : 'bg-white dark:bg-dark-surface border-brand-border hover:border-brand-green/30'
                        }`}
                  >
                     {plan.popular && (
                        <div className="absolute top-6 -right-12 bg-brand-green text-white text-xs font-bold py-1 w-40 text-center transform rotate-45">
                           Mais Popular
                        </div>
                     )}

                     {/* Header */}
                     <div className="mb-8">
                        <h3 className={`text-xl font-bold mb-1 ${plan.isDark ? 'text-white' : 'text-brand-dark dark:text-dark-heading'}`}>
                           {plan.name}
                        </h3>
                        <p className="text-[11px] font-bold mb-6 text-brand-green">
                           {plan.objective}
                        </p>
                        <div className="flex items-baseline gap-1">
                           <span className={`text-sm ${plan.isDark ? 'text-brand-inactive-text/80' : 'text-gray-300'}`}>R$</span>
                           <span className={`text-5xl font-bold ${plan.isDark ? 'text-white' : 'text-brand-dark dark:text-dark-heading'}`}>{plan.price}</span>
                           <span className={`text-sm ${plan.isDark ? 'text-brand-inactive-text/80' : 'text-gray-300'}`}>/mês</span>
                        </div>
                     </div>

                     {/* Features & Limits */}
                     <div className="space-y-6 flex-1">
                        <div>
                           <p className="text-xs font-bold uppercase mb-4 text-brand-green">
                              O que está incluso:
                           </p>
                           <ul className="space-y-3">
                              {plan.features.map((feature, i) => (
                                 <li key={i} className="flex items-start gap-3 text-sm">
                                    <CheckCircleIcon size={16} className="text-brand-green mt-0.5 shrink-0" />
                                    <span className={plan.isDark ? 'text-gray-300' : 'text-gray-600 dark:text-dark-body'}>
                                       {feature}
                                    </span>
                                 </li>
                              ))}
                           </ul>
                        </div>

                        {/* Seção de Limites
                        <div className={`pt-6 border-t ${plan.isDark ? 'border-white/10' : 'border-brand-border'}`}>
                           <p className={`text-xs font-bold uppercase mb-3 ${plan.isDark ? 'text-gray-400 dark:text-dark-body' : 'text-brand-inactive-text'}`}>
                              Limites do plano:
                           </p>
                           <ul className="space-y-2">
                              {plan.limits.map((limit, i) => (
                                 <li key={i} className="flex items-center gap-2 text-xs">
                                    <div className={`w-1 h-1 rounded-full ${plan.isDark ? 'bg-brand-green' : 'bg-brand-green/40'}`} />
                                    <span className={plan.isDark ? 'text-brand-inactive-text' : 'text-brand-inactive-text'}>
                                       {limit}
                                    </span>
                                 </li>
                              ))}
                           </ul>
                        </div>*/}
                     </div>

                     <Button
                        asChild
                        variant={plan.isDark ? "default" : "outline"}
                        className={`w-full mt-10 h-11 ${plan.isDark ? 'bg-brand-green text-white hover:bg-brand-green/90 border-0' : ''}`}
                     >
                        <Link
                           href="/auth/login?mode=partner"
                           prefetch={false}
                           onClick={() => trackEvent("cta_clicked", {
                              source: "planos_card",
                              target: "start_selling",
                              plan: plan.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""),
                              ...getAcquisitionContext(),
                           })}
                        >
                           {plan.ctaLabel}
                        </Link>
                     </Button>
                     <p className={`text-[11px] text-center mt-3 ${plan.isDark ? 'text-gray-400' : 'text-brand-inactive-text'}`}>
                        Sem fidelidade · Cancele quando quiser
                     </p>
                  </motion.div>
               ))}
            </div>
            <p className="text-xs text-brand-inactive-text text-center mt-8 max-w-2xl mx-auto leading-relaxed">
               0% de comissão da Dudit em todos os planos. Já tem sistema? Use só a vitrine ou conecte Tiny ERP e Bling — PDV, estoque e financeiro são opcionais e vêm inclusos como bônus. No checkout online via Mercado Pago, aplicam-se apenas as taxas do meio de pagamento.
            </p>
         </div>
      </section>
   );
};

const ComparisonTable = () => {
   const categories = [
      {
         title: "Vendas",
         items: [
            { name: "Vitrine online e marketplace", g: "check", v: "check", c: "check" },
            { name: "Pedidos via WhatsApp", g: "check", v: "check", c: "check" },
            { name: "Pedidos pelo sistema", g: "x", v: "check", c: "check" },
            { name: "Checkout online (Mercado Pago)", g: "x", v: "check", c: "check" },
            { name: "PDV (caixa)", g: "Básico", v: "Completo", c: "Completo" },
            { name: "Pedidos/mês", g: "25", v: "150", c: "Ilimitado" },
         ]
      },
      {
         title: "Produtos",
         items: [
            { name: "Cadastro de produtos", g: "check", v: "check", c: "check" },
            { name: "Variações (tamanho, cor, etc.)", g: "x", v: "check", c: "check" },
            { name: "Complementos e adicionais", g: "x", v: "check", c: "check" },
            { name: "Itens no catálogo", g: "15", v: "100", c: "Ilimitado" },
            { name: "Imagens por item", g: "2", v: "5", c: "Até 15" },
         ]
      },
      {
         title: "Serviços",
         items: [
            { name: "Agendamentos online", g: "check", v: "check", c: "check" },
            { name: "Ordens de serviço", g: "x", v: "check", c: "check" },
            { name: "Agendamentos/mês", g: "30", v: "150", c: "Ilimitado" },
         ]
      },
      {
         title: "Entrega",
         items: [
            { name: "Configuração de entregas locais", g: "x", v: "check", c: "check" },
            { name: "Frete nacional automático (Correios e transportadoras)", g: "x", v: "x", c: "check" },
            { name: "Controle de expedição", g: "x", v: "x", c: "check" },
         ]
      },
      {
         title: "Financeiro",
         items: [
            { name: "Controle financeiro", g: "x", v: "check", c: "check" },
            { name: "Relatórios do negócio", g: "x", v: "check", c: "check" },
            { name: "Fluxo de caixa + DRE", g: "x", v: "x", c: "check" },
         ]
      },
      {
         title: "Marketing, Integrações e Gestão",
         items: [
            { name: "Integração com Tiny ERP e Bling", g: "x", v: "check", c: "check" },
            { name: "Cupons de desconto", g: "x", v: "check", c: "check" },
            { name: "Campanhas promocionais", g: "x", v: "x", c: "check" },
            { name: "Metas e desempenho", g: "x", v: "x", c: "check" },
            { name: "Trocas e devoluções", g: "x", v: "check", c: "check" },
            { name: "Fornecedores", g: "x", v: "check", c: "check" },
            { name: "Lembretes via WhatsApp", g: "x", v: "x", c: "check" },
            { name: "Importação XML (NF-e)", g: "x", v: "x", c: "check" },
         ]
      },
      {
         title: "Equipe e Suporte",
         items: [
            { name: "Usuários", g: "1", v: "3", c: "10" },
            { name: "Suporte", g: "Central de ajuda", v: "Prioritário", c: "Prioritário" },
         ]
      }
   ];

   const renderValue = (val: string) => {
      if (val === "check") {
         return (
            <span className="inline-flex items-center justify-center">
               <CheckCircleIcon size={20} className="text-brand-green mx-auto" aria-hidden="true" />
               <span className="sr-only">Incluído</span>
            </span>
         );
      }
      if (val === "x") {
         return (
            <span className="inline-flex items-center justify-center">
               <XIcon size={20} className="text-brand-inactive-text/30 mx-auto" aria-hidden="true" />
               <span className="sr-only">Não incluído</span>
            </span>
         );
      }
      return <span className="text-sm font-semibold text-brand-dark dark:text-dark-heading">{val}</span>;
   };

   return (
      <section className="py-24 bg-brand-gray/30 dark:bg-dark-border/20 relative">
         <div className="max-w-[1400px] w-full mx-auto px-4">
            <motion.div
               initial={{ opacity: 0, y: 20 }}
               whileInView={{ opacity: 1, y: 0 }}
               viewport={{ once: true }}
               className="text-center mb-16"
            >
               <h2 className="text-4xl font-bold text-brand-dark dark:text-dark-heading mb-4">Compare os Planos</h2>
               <p className="text-brand-inactive-text">Use só como vitrine e canal de vendas ou aproveite os recursos de serviços e gestão inclusos.</p>
            </motion.div>

            <div className="overflow-x-auto">
               <table className="w-full border-collapse">
                  <thead>
                     <tr className="border-b border-brand-border">
                        <th className="py-6 px-4 text-left bg-transparent w-1/3">
                           <span className="text-xs font-bold uppercase tracking-wider text-brand-inactive-text">Recurso</span>
                        </th>
                        <th className="py-6 px-4 text-center bg-white/50 dark:bg-dark-border/40 rounded-t-2xl">
                           <span className="text-base font-bold text-brand-dark dark:text-dark-heading">Começar</span>
                        </th>
                        <th className="py-6 px-4 text-center bg-white/50 dark:bg-dark-border/40 rounded-t-2xl">
                           <span className="text-base font-bold text-brand-dark dark:text-dark-heading">Crescer</span>
                        </th>
                        <th className="py-6 px-4 text-center bg-brand-dark rounded-t-2xl">
                           <span className="text-base font-bold text-white">Escalar</span>
                        </th>
                     </tr>
                  </thead>
                  <tbody>
                     {categories.map((cat, idx) => (
                        <React.Fragment key={idx}>
                           <tr className="bg-brand-gray/50 dark:bg-dark-border/30">
                              <td colSpan={4} className="py-3 px-4 text-xs font-bold text-brand-green uppercase tracking-widest">
                                 {cat.title}
                              </td>
                           </tr>
                           {cat.items.map((item, i) => (
                              <tr key={i} className="border-b border-brand-border hover:bg-white/40 dark:hover:bg-dark-border/40 transition-colors">
                                 <td className="py-4 px-4 text-sm font-medium text-gray-600 dark:text-dark-body">
                                    {item.name}
                                 </td>
                                 <td className="py-4 px-4 text-center">
                                    {renderValue(item.g)}
                                 </td>
                                 <td className="py-4 px-4 text-center">
                                    {renderValue(item.v)}
                                 </td>
                                 <td className="py-4 px-4 text-center bg-brand-dark/5 dark:bg-white/5">
                                    {renderValue(item.c)}
                                 </td>
                              </tr>
                           ))}
                        </React.Fragment>
                     ))}
                  </tbody>
               </table>
            </div>
         </div>
      </section>
   );
};

const FAQ = () => {
   const [openIndex, setOpenIndex] = useState<number | null>(0);

   const questions = [
      {
         q: "Preciso pagar pra começar?",
         a: "Não. Você pode começar no plano gratuito e usar o básico sem pagar nada."
      },
      {
         q: "Já uso um sistema (ERP) na minha loja. Preciso trocar para usar a Dudit?",
         a: "Não precisa trocar nem migrar. Você pode usar a Dudit apenas como vitrine online e mais um canal de vendas com 0% de comissão. A partir do plano Crescer, também dá para conectar Tiny ERP ou Bling para sincronizar estoque e pedidos automaticamente. O PDV, estoque e financeiro da Dudit são opcionais e ficam inclusos como bônus caso você precise."
      },
      {
         q: "Tem taxa ou comissão sobre vendas?",
         a: "A Dudit cobra 0% de comissão sobre suas vendas. Você paga apenas a assinatura do plano (ou usa o plano gratuito). Se optar por receber por pagamento online integrado, aplicam-se somente as taxas do meio de pagamento escolhido."
      },
      {
         q: "Posso usar sem ter empresa?",
         a: "Sim. Você pode usar pra vender, divulgar serviços ou anunciar algo na sua cidade ou para todo o Brasil."
      },
      {
         q: "Funciona na minha cidade?",
         a: "Sim. A Dudit funciona em qualquer cidade do Brasil e também permite vender com envio para todo o país."
      },
      {
         q: "Posso cancelar quando quiser?",
         a: "Sim. Sem contrato ou fidelidade."
      }
   ];

   const toggle = (i: number) => {
      setOpenIndex(openIndex === i ? null : i);
   };

   return (
      <section className="bg-white dark:bg-dark-surface py-24 relative border-t border-brand-border">
         <GridLines />
         <div className="max-w-[1400px] w-full mx-auto px-4 relative z-10">
            <motion.div
               initial={{ opacity: 0 }}
               whileInView={{ opacity: 1 }}
               viewport={{ once: true }}
               className="text-center mb-16"
            >
               <h2 className="text-4xl font-bold text-brand-dark dark:text-dark-heading mb-4">Dúvidas Frequentes</h2>
               <p className="text-brand-inactive-text">Tudo o que você precisa saber para começar a vender com a Dudit.</p>
            </motion.div>

            <div className="space-y-4 max-w-4xl mx-auto">
               {questions.map((item, i) => (
                  <motion.div
                     key={i}
                     initial={{ opacity: 0, y: 10 }}
                     whileInView={{ opacity: 1, y: 0 }}
                     viewport={{ once: true }}
                     transition={{ delay: i * 0.1 }}
                     className="border border-brand-border rounded-2xl overflow-hidden bg-white dark:bg-dark-surface hover:border-brand-green/30 transition-colors"
                  >
                     <button
                        type="button"
                        aria-expanded={openIndex === i}
                        aria-controls={`planos-faq-panel-${i}`}
                        onClick={() => toggle(i)}
                        className="w-full flex items-center justify-between p-6 text-left hover:bg-brand-gray dark:hover:bg-dark-border/40 transition-colors cursor-pointer"
                     >
                        <span className="font-semibold text-brand-dark dark:text-dark-heading text-lg">{item.q}</span>
                        <div className={`shrink-0 transition-transform duration-200 ${openIndex === i ? 'rotate-180' : ''}`}>
                           <ChevronDownIcon size={20} className="text-brand-inactive-text" />
                        </div>
                     </button>
                     <div
                        id={`planos-faq-panel-${i}`}
                        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-in-out ${openIndex === i ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}
                     >
                        <div className="overflow-hidden">
                           <div className="px-6 pb-6 text-brand-inactive-text leading-relaxed">
                              {item.a}
                           </div>
                        </div>
                     </div>
                  </motion.div>
               ))}
            </div>

            <div className="mt-12 text-center">
               <Button asChild variant="outline" className="text-brand-dark dark:text-dark-heading hover:text-brand-green border-brand-border">
                  <Link
                     href="/ajuda"
                     prefetch={false}
                     onClick={() => trackEvent("cta_clicked", { source: "planos_faq", target: "help", ...getAcquisitionContext() })}
                  >
                     Ver todas as dúvidas <ArrowRightIcon size={16} />
                  </Link>
               </Button>
            </div>
         </div>
      </section>
   )
}

const faqLd = {
   "@context": "https://schema.org",
   "@type": "FAQPage",
   mainEntity: [
      {
         "@type": "Question",
         name: "Preciso pagar pra começar?",
         acceptedAnswer: {
            "@type": "Answer",
            text: "Não. Você pode começar no plano gratuito e usar o básico sem pagar nada.",
         },
      },
      {
         "@type": "Question",
         name: "Já uso um sistema (ERP) na minha loja. Preciso trocar para usar a Dudit?",
         acceptedAnswer: {
            "@type": "Answer",
            text: "Não precisa trocar nem migrar. Você pode usar a Dudit apenas como vitrine online e mais um canal de vendas com 0% de comissão. A partir do plano Crescer, também dá para conectar Tiny ERP ou Bling para sincronizar estoque e pedidos automaticamente. O PDV, estoque e financeiro da Dudit são opcionais e ficam inclusos como bônus caso você precise.",
         },
      },
      {
         "@type": "Question",
         name: "Tem taxa ou comissão sobre vendas?",
         acceptedAnswer: {
            "@type": "Answer",
            text: "A Dudit cobra 0% de comissão sobre suas vendas. Você paga apenas a assinatura do plano (ou usa o plano gratuito). Se optar por receber por pagamento online integrado, aplicam-se somente as taxas do meio de pagamento escolhido.",
         },
      },
      {
         "@type": "Question",
         name: "Posso usar sem ter empresa?",
         acceptedAnswer: {
            "@type": "Answer",
            text: "Sim. Você pode usar pra vender, divulgar serviços ou anunciar algo na sua cidade ou para todo o Brasil.",
         },
      },
      {
         "@type": "Question",
         name: "Funciona na minha cidade?",
         acceptedAnswer: {
            "@type": "Answer",
            text: "Sim. A Dudit funciona em qualquer cidade do Brasil e também permite vender com envio para todo o país.",
         },
      },
      {
         "@type": "Question",
         name: "Posso cancelar quando quiser?",
         acceptedAnswer: {
            "@type": "Answer",
            text: "Sim. Sem contrato ou fidelidade.",
         },
      },
   ],
}

export default function PricingPage() {
   const router = useRouter();

   useEffect(() => {
      trackEvent("pricing_viewed", { ...getAcquisitionContext() });
   }, []);

   const onNavigate = (page: string) => {
      if (page === 'home') router.push('/institucional/inicio');
      else if (page === 'start-selling') router.push('/auth/login?mode=partner');
      else if (page === 'explore') router.push('/explorar');
      else if (page === 'segments') router.push('/institucional/segmentos');
      else if (page === 'pricing') router.push('/institucional/planos');
      else if (page === 'terms') router.push('/institucional/termos');
      else if (page === 'privacidade') router.push('/institucional/privacidade');
      else if (page === 'about') router.push('/institucional/sobre');
      else router.push('/institucional/inicio');
   };

   return (
      <div className="min-h-screen bg-white dark:bg-dark-surface">
         <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(faqLd) }}
         />
         <Navbar onNavigate={onNavigate} />
         <main>
            <PricingHero />
            <PricingCards />
            <ComparisonTable />
            <FAQ />
            <CTA onNavigate={onNavigate} />
         </main>
         <Footer onNavigate={onNavigate} />
      </div>
   )
}
