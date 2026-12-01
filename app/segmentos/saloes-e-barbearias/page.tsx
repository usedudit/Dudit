"use client"

import React from "react"
import { Users, Sparkles, CalendarDays } from "lucide-react"
import SegmentLanding from "@/components/segmentos/SegmentLanding"
import {
    CalendarIcon,
    ClockIcon,
    ShoppingBagIcon,
    SparklesIcon,
    MoneyIcon,
} from "@/lib/icons"

const softwareSchema = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Dudit para Salões e Barbearias",
    operatingSystem: "Web, Android, iOS",
    applicationCategory: "BusinessApplication",
    offers: {
        "@type": "AggregateOffer",
        lowPrice: "0.00",
        highPrice: "49.90",
        priceCurrency: "BRL",
    },
    description: "Agenda online 24h, controle de equipe, venda de produtos no caixa e comissões para salões e barbearias.",
}

const breadcrumbLd = {
    "@type": "BreadcrumbList",
    itemListElement: [
        { "@type": "ListItem", position: 1, name: "Início", item: "https://dudit.com.br" },
        { "@type": "ListItem", position: 2, name: "Segmentos", item: "https://dudit.com.br/institucional/segmentos" },
        { "@type": "ListItem", position: 3, name: "Salões e Barbearias", item: "https://dudit.com.br/segmentos/saloes-e-barbearias" },
    ],
}

const faqs = [
    {
        question: "O cliente precisa criar conta para agendar?",
        answer: "Sim. Para agendar e acompanhar o horário, o cliente precisa de uma conta gratuita na Dudit. O cadastro é rápido e ele conclui o agendamento sem sair da página.",
    },
    {
        question: "Consigo bloquear horários e pausas?",
        answer: "Sim. Você marca almoço, dias de folga, férias e horários bloqueados. Eles simplesmente deixam de aparecer como disponíveis para o cliente.",
    },
    {
        question: "Funciona para manicures, esteticistas e depilação?",
        answer: "Funciona. Você cadastra seus serviços, a duração de cada um e os profissionais da equipe. A agenda se ajusta ao tempo real de cada atendimento.",
    },
]

const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
        "@type": "Question",
        name: f.question,
        acceptedAnswer: {
            "@type": "Answer",
            text: f.answer,
        },
    })),
}

const schema = {
    "@context": "https://schema.org",
    "@graph": [softwareSchema, breadcrumbLd, faqLd],
}

export default function SaloesEBarbeariasSegmentPage() {
    return (
        <SegmentLanding
            schema={schema}
            badge={{ text: "Barbearias, Salões e Estética", icon: <SparklesIcon /> }}
            title={
                <>
                    Agenda online 24h{" "}
                    <span className="text-brand-green">sem precisar responder toda hora</span>
                </>
            }
            description="Coloque o link da agenda na bio do Instagram e no WhatsApp. O cliente escolhe o profissional e o horário sozinho, com 0% de comissão*."
            heroFootnote="*Em pagamentos online, valem apenas as taxas do meio de pagamento."
            heroMockup={
                <div className="bg-brand-slate dark:bg-dark-border/30 border border-gray-100 dark:border-dark-border rounded-xl p-6 sm:p-8 shadow-xl relative w-full max-w-[380px]">
                    <div className="bg-white dark:bg-dark-surface rounded-2xl p-6 border border-gray-100 dark:border-dark-border shadow-sm space-y-4">
                        <div className="flex justify-between items-center pb-4 border-b border-gray-100 dark:border-dark-border">
                            <div className="flex items-center gap-2">
                                <CalendarIcon size={16} className="text-brand-green" />
                                <span className="font-bold text-brand-dark dark:text-dark-heading text-sm">Agenda de Hoje</span>
                            </div>
                            <span className="text-xs text-gray-400 dark:text-dark-body font-medium">14:00 - 18:00</span>
                        </div>

                        <div className="space-y-2.5">
                            <div className="flex items-center justify-between p-3 bg-blue-50 dark:bg-blue-950/40 rounded-xl border border-blue-100 dark:border-blue-900/50 text-xs">
                                <div>
                                    <strong className="text-blue-900 dark:text-blue-200 block font-bold">14:00 - Corte + Barba</strong>
                                    <span className="text-blue-600 dark:text-blue-400">Cliente: Rodrigo Alves</span>
                                </div>
                                <span className="font-bold text-blue-900 dark:text-blue-200">R$ 75,00</span>
                            </div>

                            <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-dark-border/30 rounded-xl border border-gray-100 dark:border-dark-border text-xs opacity-75">
                                <div>
                                    <strong className="text-gray-800 dark:text-dark-heading block font-bold">15:30 - Barboterapia</strong>
                                    <span className="text-gray-500 dark:text-dark-body">Cliente: Felipe Santos</span>
                                </div>
                                <span className="font-bold text-gray-800 dark:text-dark-heading">R$ 50,00</span>
                            </div>
                        </div>

                        <div className="pt-3 border-t border-gray-100 dark:border-dark-border flex justify-between items-center text-xs">
                            <span className="text-gray-500 dark:text-dark-body">Venda de Pomada no Caixa:</span>
                            <strong className="text-brand-green font-bold">+ R$ 45,00</strong>
                        </div>
                    </div>
                </div>
            }
            features={{
                subtitle: "RECURSOS PARA SEU SALÃO",
                title: "Mais horários preenchidos no seu dia",
                lead: "A agenda online e o caixa básico entram no plano Grátis. Equipe entra no Crescer, e comissões e lembretes no WhatsApp entram no Escalar.",
                items: [
                    {
                        label: "AGENDA ONLINE",
                        planNote: "Disponível no plano Grátis",
                        title: "Agenda no Instagram e WhatsApp",
                        description:
                            "Seu link mostra os horários livres 24h. O cliente marca o serviço em segundos, sem ligação.",
                        mockup: (
                            <div className="bg-white dark:bg-dark-surface p-4 w-full max-w-[240px] rounded-xl border border-brand-border text-xs">
                                <div className="flex justify-between items-center mb-3 pb-2 border-b border-brand-gray dark:border-dark-border">
                                    <span className="text-[10px] font-bold text-brand-inactive-text uppercase">Agenda Hoje</span>
                                    <ClockIcon size={12} className="text-brand-inactive-text" />
                                </div>
                                <div className="space-y-2">
                                    <div className="flex items-center gap-3 bg-blue-50 dark:bg-blue-950/40 p-2 rounded-lg border border-blue-100 dark:border-blue-900/50">
                                        <div className="text-[10px] font-bold text-blue-700 dark:text-blue-300">16:00</div>
                                        <div className="flex-1">
                                            <div className="text-[10px] font-bold text-gray-900 dark:text-dark-heading">Degradê + Sobrancelha</div>
                                            <div className="text-[8px] text-gray-500 dark:text-dark-body">Cliente: Tiago</div>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-3 bg-brand-gray dark:bg-dark-border/40 p-2 rounded-lg border border-brand-border">
                                        <div className="text-[10px] font-bold text-brand-inactive-text">17:00</div>
                                        <div className="flex-1">
                                            <div className="text-[10px] font-bold text-brand-dark dark:text-dark-heading">Barba completa</div>
                                            <div className="text-[8px] text-brand-green font-bold">Agendado</div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ),
                    },
                    {
                        label: "CAIXA E ESTOQUE",
                        planNote: "Caixa básico no Grátis · Completo no Crescer",
                        title: "Venda de produtos no mesmo atendimento",
                        description:
                            "Venda pomadas, shampoos e cosméticos no caixa, com baixa no estoque e fechamento do dia organizado.",
                        mockup: (
                            <div className="bg-white dark:bg-dark-surface p-4 w-full max-w-[240px] rounded-xl border border-brand-border text-xs">
                                <div className="flex justify-between items-center mb-3 pb-2 border-b border-brand-gray dark:border-dark-border">
                                    <span className="text-[10px] font-bold text-brand-inactive-text uppercase">Caixa</span>
                                    <ShoppingBagIcon size={12} className="text-brand-inactive-text" />
                                </div>
                                <div className="flex gap-3 mb-3">
                                    <div className="w-10 h-10 bg-brand-gray dark:bg-dark-border/40 rounded-lg"></div>
                                    <div className="flex-1">
                                        <div className="text-[10px] font-bold text-brand-dark dark:text-dark-heading">Pomada Modeladora</div>
                                        <div className="text-[12px] font-bold text-brand-green">R$ 45,00</div>
                                    </div>
                                </div>
                                <div className="bg-brand-green text-white text-[9px] font-bold py-1.5 rounded text-center">
                                    Venda registrada
                                </div>
                            </div>
                        ),
                    },
                    {
                        label: "EQUIPE E COMISSÕES",
                        planNote: "Equipe no Crescer · Comissões no Escalar",
                        title: "Comissão por profissional",
                        description:
                            "Configure comissões por profissional ou serviço e veja o fechamento do mês sem conta manual.",
                        mockup: (
                            <div className="bg-white dark:bg-dark-surface p-4 w-full max-w-[240px] rounded-xl border border-brand-border text-xs">
                                <div className="flex justify-between items-center mb-3 pb-2 border-b border-brand-gray dark:border-dark-border">
                                    <span className="text-[10px] font-bold text-brand-inactive-text uppercase">Comissões</span>
                                    <MoneyIcon size={12} className="text-brand-inactive-text" />
                                </div>
                                <div className="space-y-1.5 mb-3">
                                    <div className="flex justify-between items-center">
                                        <span className="text-[10px] text-brand-dark dark:text-dark-heading">João (barbeiro)</span>
                                        <span className="text-[10px] font-bold text-brand-dark dark:text-dark-heading">R$ 890,00</span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-[10px] text-brand-dark dark:text-dark-heading">Ana (manicure)</span>
                                        <span className="text-[10px] font-bold text-brand-dark dark:text-dark-heading">R$ 540,00</span>
                                    </div>
                                </div>
                                <div className="bg-brand-green/10 text-brand-green text-[9px] font-bold py-1 rounded text-center">
                                    Fechamento pronto
                                </div>
                            </div>
                        ),
                    },
                ],
            }}
            benefits={{
                subtitle: "PARA QUEM ATENDE",
                title: "Agenda cheia, cabeça leve",
                items: [
                    {
                        icon: <CalendarDays className="w-5 h-5 text-white" />,
                        title: "Menos faltas",
                        description:
                            "No plano Escalar, lembretes automáticos no WhatsApp avisam o cliente antes do horário.",
                    },
                    {
                        icon: <Sparkles className="w-5 h-5 text-white" />,
                        title: "Cliente que volta",
                        description:
                            "O histórico de atendimentos fica salvo para você chamar quem não aparece há um tempo.",
                    },
                    {
                        icon: <Users className="w-5 h-5 text-white" />,
                        title: "Equipe organizada",
                        description:
                            "Cada profissional acessa a própria agenda e acompanha os próprios atendimentos no mês.",
                    },
                ],
            }}
            faq={{
                title: "Dúvidas sobre a agenda da Dudit",
                description: "Tudo o que você precisa saber para colocar sua barbearia ou salão para agendar sozinho.",
                items: faqs,
            }}
        />
    )
}
