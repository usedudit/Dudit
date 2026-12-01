"use client";

import React, { useEffect } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Button } from '@/components/reusable/Button';
import {
   CheckCircleIcon,
   XIcon,
   MoneyIcon,
} from '@/lib/icons';
import { GridLines, Navbar, Footer, CTA, FaqSection } from '../../../components/InstitucionalShared';
import { PLANOS_FAQ } from '@/lib/constants/institutional-faq';
import { useRouter } from 'next/navigation';
import { Badge } from '@/components/reusable/Badge';
import { trackEvent, getAcquisitionContext } from '@/lib/analytics';

const PricingHero = () => {
   return (
      <section className="relative bg-white dark:bg-dark-surface pt-32 pb-16 overflow-hidden flex flex-col justify-center text-center">
         <GridLines />
         <div className="flex-1 flex flex-col max-w-[1400px] w-full mx-auto px-4">
            <motion.div
               initial={{ opacity: 0, y: 24 }}
               animate={{ opacity: 1, y: 0 }}
               transition={{ duration: 0.5 }}
            >
               <Badge icon={<MoneyIcon />} variant="green">
                  Planos Dudit
               </Badge>

               <h1 className="text-4xl md:text-5xl font-bold text-brand-dark dark:text-dark-heading leading-tight mb-4">
                  Planos simples com 0% de comissão*
               </h1>

               <p className="text-brand-inactive-text text-lg max-w-2xl mx-auto mb-5">
                  Comece grátis e mude de plano só quando o seu negócio crescer.
               </p>

               <Link
                  href="/ferramentas/calculadora-taxas-marketplace"
                  prefetch={false}
                  className="text-sm font-semibold text-brand-dark dark:text-dark-heading hover:text-brand-green underline underline-offset-4"
               >
                  Calcule quanto você economiza na calculadora de taxas de marketplace
               </Link>
            </motion.div>
         </div>
      </section>
   );
};

const PricingCards = () => {
   const plans = [
      {
         slug: "free",
         name: "Grátis",
         ctaLabel: "Criar conta grátis",
         price: "0",
         objective: "Para colocar sua vitrine no ar e receber pedidos no WhatsApp.",
         features: [
            "Vitrine online com link na bio",
            "Pedidos e agendamentos pelo WhatsApp",
            "Agenda online para o cliente marcar horário",
            "Orçamentos simples em PDF",
            "Caixa básico para vendas no balcão",
            "Controle de estoque e cadastro de clientes",
         ],
         limits: [
            "Até 15 itens no catálogo",
            "Até 25 pedidos/mês",
            "Até 30 agendamentos/mês",
            "1 usuário",
         ],
         popular: false,
         isDark: false,
      },
      {
         slug: "crescer",
         name: "Crescer",
         ctaLabel: "Escolher Crescer",
         price: "29,90",
         popular: true,
         objective: "Para vender direto pelo site, organizar entregas locais e integrar Tiny ou Bling.",
         features: [
            "Tudo do plano Grátis, mais:",
            "Pedidos pelo site com pagamento online (Mercado Pago)",
            "Integração com Tiny e Bling",
            "Variações de cor, tamanho e complementos",
            "Entregas locais configuradas por região",
            "Ordem de serviço (OS) e gestão de trocas",
            "Financeiro, relatórios e fornecedores",
            "Cupons de desconto",
         ],
         limits: [
            "Até 100 itens no catálogo",
            "Até 150 pedidos/mês",
            "Até 150 agendamentos/mês",
            "3 usuários",
         ],
         isDark: false,
      },
      {
         slug: "escalar",
         name: "Escalar",
         ctaLabel: "Escolher Escalar",
         price: "49,90",
         popular: false,
         objective: "Para vender sem limites e enviar para todo o Brasil.",
         features: [
            "Tudo do plano Crescer, mais:",
            "Frete nacional automático (Correios e transportadoras)",
            "Controle de expedição e envios",
            "Fluxo de caixa e DRE (resultado do mês)",
            "Importação de nota fiscal (XML)",
            "Campanhas promocionais e metas da equipe",
            "Lembretes automáticos no WhatsApp",
            "Planos e assinaturas recorrentes",
         ],
         limits: [
            "Itens, pedidos, OS e agendamentos ilimitados",
            "Até 15 fotos por item",
            "10 usuários",
         ],
         isDark: true,
      },
   ];

   return (
      <section className="bg-white dark:bg-dark-surface pb-20 relative">
         <div className="max-w-[1400px] w-full mx-auto px-4">
            <h2 className="text-2xl md:text-3xl font-bold text-brand-dark dark:text-dark-heading text-center mb-10">
               Escolha o plano para o momento do seu negócio
            </h2>

            <div className="grid md:grid-cols-3 gap-8 items-stretch">
               {plans.map((plan) => (
                  <div
                     key={plan.slug}
                     className={`rounded-3xl p-8 flex flex-col h-full relative border overflow-hidden transition-all duration-300 ${
                        plan.isDark
                           ? 'bg-brand-dark border-brand-dark shadow-xl'
                           : plan.popular
                              ? 'bg-white dark:bg-dark-surface border-2 border-brand-green shadow-lg'
                              : 'bg-white dark:bg-dark-surface border-brand-border hover:border-brand-green/30'
                     }`}
                  >
                     {plan.popular && (
                        <div className="absolute top-6 -right-12 bg-brand-green text-white text-xs font-bold py-1 w-40 text-center transform rotate-45">
                           Mais popular
                        </div>
                     )}

                     <div className="mb-6">
                        <h3 className={`text-xl font-bold mb-1 ${plan.isDark ? 'text-white' : 'text-brand-dark dark:text-dark-heading'}`}>
                           {plan.name}
                        </h3>
                        <p className={`text-xs font-medium mb-5 ${plan.isDark ? 'text-gray-300' : 'text-brand-inactive-text'}`}>
                           {plan.objective}
                        </p>
                        <div className="flex items-baseline gap-1">
                           <span className={`text-sm ${plan.isDark ? 'text-gray-300' : 'text-brand-inactive-text'}`}>R$</span>
                           <span className={`text-5xl font-bold ${plan.isDark ? 'text-white' : 'text-brand-dark dark:text-dark-heading'}`}>{plan.price}</span>
                           <span className={`text-sm ${plan.isDark ? 'text-gray-300' : 'text-brand-inactive-text'}`}>/mês</span>
                        </div>
                     </div>

                     <div className="space-y-6 flex-1">
                        <div>
                           <p className="text-xs font-bold uppercase mb-3 text-brand-green">
                              O que está incluído:
                           </p>
                           <ul className="space-y-2.5">
                              {plan.features.map((feature, i) => (
                                 <li key={i} className="flex items-start gap-2.5 text-sm">
                                    <CheckCircleIcon size={16} className="text-brand-green mt-0.5 shrink-0" />
                                    <span className={plan.isDark ? 'text-gray-200' : 'text-gray-700 dark:text-dark-body'}>
                                       {feature}
                                    </span>
                                 </li>
                              ))}
                           </ul>
                        </div>

                        <div className={`pt-4 border-t ${plan.isDark ? 'border-white/15' : 'border-brand-border'}`}>
                           <p className={`text-xs font-bold uppercase mb-2.5 ${plan.isDark ? 'text-gray-300' : 'text-brand-inactive-text'}`}>
                              Limites do plano:
                           </p>
                           <ul className="space-y-1.5">
                              {plan.limits.map((limit, i) => (
                                 <li key={i} className={`text-xs ${plan.isDark ? 'text-gray-300' : 'text-brand-inactive-text'}`}>
                                    • {limit}
                                 </li>
                              ))}
                           </ul>
                        </div>
                     </div>

                     <Button
                        asChild
                        variant={plan.isDark ? "default" : "outline"}
                        className={`w-full mt-8 h-11 ${plan.isDark ? 'bg-brand-green text-white hover:bg-brand-green/90 border-0' : ''}`}
                     >
                        <Link
                           href={`/auth/login?mode=partner&plan=${plan.slug}`}
                           prefetch={false}
                           onClick={() => trackEvent("cta_clicked", {
                              source: "planos_card",
                              target: "start_selling",
                              plan: plan.slug,
                              ...getAcquisitionContext(),
                           })}
                        >
                           {plan.ctaLabel}
                        </Link>
                     </Button>
                     <p className={`text-xs text-center mt-3 ${plan.isDark ? 'text-gray-300' : 'text-brand-inactive-text'}`}>
                        Sem fidelidade · Cancele quando quiser
                     </p>
                  </div>
               ))}
            </div>

            <p className="text-sm text-brand-dark/80 dark:text-dark-body text-center mt-8 max-w-2xl mx-auto leading-relaxed">
               Todos os planos têm 0% de comissão da Dudit. *Em pagamentos online pelo Mercado Pago, valem apenas as taxas do meio de pagamento.
            </p>
         </div>
      </section>
   );
};

const ComparisonTable = () => {
   const categories = [
      {
         title: "Vendas e vitrine",
         items: [
            { name: "Vitrine online e busca na Dudit", g: "check", v: "check", c: "check" },
            { name: "Pedidos pelo WhatsApp", g: "check", v: "check", c: "check" },
            { name: "Pedidos direto pelo site", g: "x", v: "check", c: "check" },
            { name: "Pagamento online (Mercado Pago)", g: "x", v: "check", c: "check" },
            { name: "Caixa para vendas no balcão", g: "Básico", v: "Completo", c: "Completo" },
            { name: "Pedidos por mês", g: "25", v: "150", c: "Ilimitado" },
         ],
      },
      {
         title: "Catálogo e estoque",
         items: [
            { name: "Cadastro de produtos e estoque", g: "check", v: "check", c: "check" },
            { name: "Variações (tamanho, cor e atributos)", g: "x", v: "check", c: "check" },
            { name: "Complementos e adicionais", g: "x", v: "check", c: "check" },
            { name: "Itens no catálogo", g: "15", v: "100", c: "Ilimitado" },
            { name: "Fotos por item", g: "2", v: "5", c: "Até 15" },
         ],
      },
      {
         title: "Serviços",
         items: [
            { name: "Agendamento online", g: "check", v: "check", c: "check" },
            { name: "Orçamentos em PDF", g: "check", v: "check", c: "check" },
            { name: "Ordem de serviço (OS)", g: "x", v: "check", c: "check" },
            { name: "Agendamentos por mês", g: "30", v: "150", c: "Ilimitado" },
         ],
      },
      {
         title: "Entregas e frete",
         items: [
            { name: "Retirada no balcão", g: "check", v: "check", c: "check" },
            { name: "Entrega local configurada", g: "x", v: "check", c: "check" },
            { name: "Frete nacional automático (Correios e transportadoras)", g: "x", v: "x", c: "check" },
            { name: "Controle de expedição e envios", g: "x", v: "x", c: "check" },
         ],
      },
      {
         title: "Integrações e gestão",
         items: [
            { name: "Integração com Tiny e Bling", g: "x", v: "check", c: "check" },
            { name: "Controle financeiro e relatórios", g: "x", v: "check", c: "check" },
            { name: "Fluxo de caixa e DRE (resultado do mês)", g: "x", v: "x", c: "check" },
            { name: "Trocas, devoluções e fornecedores", g: "x", v: "check", c: "check" },
            { name: "Cupons de desconto", g: "x", v: "check", c: "check" },
            { name: "Campanhas promocionais e metas da equipe", g: "x", v: "x", c: "check" },
            { name: "Lembretes automáticos no WhatsApp", g: "x", v: "x", c: "check" },
            { name: "Importação de nota fiscal (XML)", g: "x", v: "x", c: "check" },
            { name: "Planos e assinaturas recorrentes", g: "x", v: "x", c: "check" },
         ],
      },
      {
         title: "Equipe e suporte",
         items: [
            { name: "Usuários", g: "1", v: "3", c: "10" },
            { name: "Suporte", g: "Central de ajuda", v: "Prioritário", c: "Prioritário" },
         ],
      },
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
      <section className="py-20 bg-brand-gray/30 dark:bg-dark-border/20 relative border-t border-brand-border">
         <div className="max-w-[1400px] w-full mx-auto px-4">
            <div className="text-center mb-12">
               <h2 className="text-3xl md:text-4xl font-bold text-brand-dark dark:text-dark-heading mb-3">
                  Compare todos os recursos
               </h2>
               <p className="text-brand-inactive-text">Veja o que está incluído em cada plano.</p>
            </div>

            <div className="overflow-x-auto">
               <table className="w-full border-collapse">
                  <thead>
                     <tr className="border-b border-brand-border">
                        <th className="py-5 px-4 text-left bg-transparent w-1/3">
                           <span className="text-xs font-bold uppercase tracking-wider text-brand-inactive-text">Recurso</span>
                        </th>
                        <th className="py-5 px-4 text-center bg-white/50 dark:bg-dark-border/40 rounded-t-2xl">
                           <span className="text-base font-bold text-brand-dark dark:text-dark-heading">Grátis (R$ 0)</span>
                        </th>
                        <th className="py-5 px-4 text-center bg-white/50 dark:bg-dark-border/40 rounded-t-2xl">
                           <span className="text-base font-bold text-brand-dark dark:text-dark-heading">Crescer (R$ 29,90)</span>
                        </th>
                        <th className="py-5 px-4 text-center bg-brand-dark rounded-t-2xl">
                           <span className="text-base font-bold text-white">Escalar (R$ 49,90)</span>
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
                                 <td className="py-3.5 px-4 text-sm font-medium text-gray-700 dark:text-dark-body">
                                    {item.name}
                                 </td>
                                 <td className="py-3.5 px-4 text-center">
                                    {renderValue(item.g)}
                                 </td>
                                 <td className="py-3.5 px-4 text-center">
                                    {renderValue(item.v)}
                                 </td>
                                 <td className="py-3.5 px-4 text-center bg-brand-dark/5 dark:bg-white/5">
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
         <Navbar onNavigate={onNavigate} />
         <main>
            <PricingHero />
            <PricingCards />
            <ComparisonTable />
            <FaqSection
               title="Dúvidas sobre os planos"
               items={PLANOS_FAQ}
               footerLinks={[
                  { label: "Ver soluções por segmento", href: "/institucional/segmentos" },
                  { label: "Abrir Central de Ajuda", href: "/ajuda" },
                  { label: "Conhecer a história da Dudit", href: "/institucional/sobre" },
               ]}
            />
            <CTA
               title="Pronto para abrir sua vitrine?"
               description="Crie sua conta sem cartão de crédito e escolha o plano no seu ritmo."
               primaryLabel="Criar minha loja"
               primaryHref="/auth/login?mode=partner&plan=free"
               secondaryLabel="Ver como funciona"
               secondaryHref="/institucional/inicio"
            />
         </main>
         <Footer onNavigate={onNavigate} />
      </div>
   );
}
