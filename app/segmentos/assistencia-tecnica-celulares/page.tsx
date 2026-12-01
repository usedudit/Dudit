"use client"

import React from "react"
import { Smartphone, Camera, ShieldCheck, CheckCircle2 } from "lucide-react"
import SegmentLanding from "@/components/segmentos/SegmentLanding"
import {
    WrenchIcon,
    FileTextIcon,
    ServiceIcon,
    MoneyIcon,
} from "@/lib/icons"

const softwareSchema = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Dudit para Assistência Técnica de Celulares e TI",
    operatingSystem: "Web, Android, iOS",
    applicationCategory: "BusinessApplication",
    offers: {
        "@type": "AggregateOffer",
        lowPrice: "0.00",
        highPrice: "49.90",
        priceCurrency: "BRL",
    },
    description: "Ficha de entrada com fotos, ordens de serviço (OS), orçamentos pelo WhatsApp e controle de peças para assistências técnicas.",
}

const breadcrumbLd = {
    "@type": "BreadcrumbList",
    itemListElement: [
        { "@type": "ListItem", position: 1, name: "Início", item: "https://dudit.com.br" },
        { "@type": "ListItem", position: 2, name: "Segmentos", item: "https://dudit.com.br/institucional/segmentos" },
        { "@type": "ListItem", position: 3, name: "Assistência Técnica de Celulares", item: "https://dudit.com.br/segmentos/assistencia-tecnica-celulares" },
    ],
}

const faqs = [
    {
        question: "Como funciona a ficha de entrada com fotos do aparelho?",
        answer: "Ao receber o celular, notebook ou videogame, você registra o modelo, número de série/IMEI, relato do defeito e pode anexar fotos do estado físico (riscos, trincas ou manchas na carcaça). Isso protege sua assistência contra contestações de danos pré-existentes.",
    },
    {
        question: "O cliente consegue aprovar o orçamento direto pelo WhatsApp?",
        answer: "Sim. Assim que você diagnostica o problema e lança o valor das peças e da mão de obra, clica em 'Enviar Orçamento'. O cliente recebe um link limpo com o descritivo e aprova com 1 toque, gerando a Ordem de Serviço na hora.",
    },
    {
        question: "Posso controlar meu estoque de peças de reposição (telas, baterias)?",
        answer: "Com certeza. Cada peça utilizada na OS dá baixa automática no estoque, atualizando seu custo direto e calculando sua margem de lucro real sobre o serviço prestado.",
    },
    {
        question: "Funciona se eu atender a domicílio ou em bancada sem computador?",
        answer: "Sim. A Dudit foi desenhada para funcionar perfeitamente no navegador do smartphone ou como aplicativo instalado (PWA). Você gerencia suas OS de qualquer lugar.",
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

export default function AssistenciaTecnicaSegmentPage() {
    return (
        <SegmentLanding
            schema={schema}
            badge={{ text: "Assistências Técnicas e Celulares", icon: <WrenchIcon /> }}
            title={
                <>
                    Ordem de serviço com fotos{" "}
                    <span className="text-brand-green">para sua assistência técnica</span>
                </>
            }
            description="Registre aparelhos com fotos na entrada, envie orçamentos pelo WhatsApp e controle peças com 0% de comissão*."
            heroFootnote="*Em pagamentos online, valem apenas as taxas do meio de pagamento."
            heroMockup={
                <div className="bg-brand-slate dark:bg-dark-border/30 border border-gray-100 dark:border-dark-border rounded-xl p-6 sm:p-8 shadow-xl relative w-full max-w-[380px]">
                    <div className="bg-white dark:bg-dark-surface rounded-2xl p-6 border border-gray-100 dark:border-dark-border shadow-sm space-y-4">
                        <div className="flex justify-between items-center pb-4 border-b border-gray-100 dark:border-dark-border">
                            <div>
                                <span className="text-[10px] font-bold text-gray-400 dark:text-dark-body uppercase">Ficha Técnica</span>
                                <h3 className="font-bold text-brand-dark dark:text-dark-heading text-lg">OS #2088</h3>
                            </div>
                            <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" />
                                Aprovada
                            </span>
                        </div>

                        <div className="space-y-2 text-xs">
                            <div className="flex justify-between text-gray-600 dark:text-dark-body">
                                <span>Aparelho:</span>
                                <strong className="text-brand-dark dark:text-dark-heading">iPhone 13 - 128GB Azul</strong>
                            </div>
                            <div className="flex justify-between text-gray-600 dark:text-dark-body">
                                <span>Defeito:</span>
                                <span className="text-brand-dark dark:text-dark-heading font-medium">Display quebrado / Touch inoperante</span>
                            </div>
                            <div className="flex justify-between text-gray-600 dark:text-dark-body">
                                <span>Fotos da entrada:</span>
                                <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                                    <Camera className="w-3 h-3" /> 3 fotos anexadas
                                </span>
                            </div>
                            <div className="flex justify-between text-gray-600 dark:text-dark-body">
                                <span>Peça vinculada:</span>
                                <span>Tela OLED Original (Baixa no estoque)</span>
                            </div>
                        </div>

                        <div className="pt-4 border-t border-gray-100 dark:border-dark-border flex justify-between items-center">
                            <div>
                                <span className="text-[10px] text-gray-400 dark:text-dark-body block">Total Aprovado</span>
                                <strong className="text-base text-brand-dark dark:text-dark-heading font-extrabold">R$ 540,00</strong>
                            </div>
                            <span className="text-[10px] bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 px-2 py-1 rounded font-medium">
                                Pronto p/ retirada
                            </span>
                        </div>
                    </div>
                </div>
            }
            features={{
                subtitle: "RECURSOS PARA SUA BANCADA",
                title: "Da entrada do aparelho à entrega com garantia",
                lead: "Orçamentos e controle de peças entram no plano Grátis. A ordem de serviço com fotos entra a partir do plano Crescer.",
                items: [
                    {
                        label: "ENTRADA SEGURA COM FOTOS",
                        planNote: "A partir do plano Crescer",
                        title: "Evite discussões sobre riscos ou peças faltando",
                        description:
                            "Tire fotos do aparelho na entrada da bancada. Registre marcas de uso, tela e carcaça com data e hora.",
                        mockup: (
                            <div className="bg-white dark:bg-dark-surface rounded-xl p-5 border border-gray-100 dark:border-dark-border shadow-sm space-y-3">
                                <div className="flex items-center gap-2 text-xs font-bold text-brand-dark dark:text-dark-heading">
                                    <Smartphone className="w-4 h-4 text-brand-green" />
                                    Inspeção Visual de Entrada
                                </div>
                                <div className="grid grid-cols-2 gap-2 text-xs">
                                    <div className="bg-gray-50 dark:bg-dark-border/30 p-2.5 rounded-lg border border-gray-100 dark:border-dark-border">
                                        <span className="text-[10px] text-gray-400 dark:text-dark-body block">Traseira</span>
                                        <strong className="text-emerald-700 dark:text-emerald-300">Sem avarias</strong>
                                    </div>
                                    <div className="bg-gray-50 dark:bg-dark-border/30 p-2.5 rounded-lg border border-gray-100 dark:border-dark-border">
                                        <span className="text-[10px] text-gray-400 dark:text-dark-body block">Vidro Frontal</span>
                                        <strong className="text-amber-700 dark:text-amber-300">Trinca canto superior</strong>
                                    </div>
                                </div>
                            </div>
                        ),
                    },
                    {
                        label: "APROVAÇÃO RÁPIDA",
                        planNote: "Disponível no plano Grátis",
                        title: "Envie o orçamento pelo WhatsApp",
                        description:
                            "A Dudit gera um link com o diagnóstico, fotos e valores para o cliente aprovar direto pelo celular.",
                        mockup: (
                            <div className="bg-white dark:bg-dark-surface rounded-xl p-5 border border-gray-100 dark:border-dark-border shadow-sm space-y-3">
                                <span className="text-[10px] font-bold text-gray-400 dark:text-dark-body uppercase">Mensagem Automática</span>
                                <p className="text-xs text-gray-700 dark:text-dark-body italic border-l-2 border-brand-green pl-2.5">
                                    &ldquo;Olá Carlos! Seu orçamento para o conserto do aparelho está pronto. Veja os detalhes e aprove aqui: dudit.com.br/quote/2088&rdquo;
                                </p>
                            </div>
                        ),
                    },
                    {
                        label: "ESTOQUE DE PEÇAS",
                        planNote: "Disponível no plano Grátis",
                        title: "Baixa automática de telas e baterias",
                        description:
                            "Ao fechar a ordem de serviço, o estoque desconta as peças usadas e calcula o lucro daquele conserto.",
                        mockup: (
                            <div className="bg-white dark:bg-dark-surface rounded-xl p-5 border border-gray-100 dark:border-dark-border shadow-sm space-y-2 text-xs">
                                <div className="flex justify-between items-center py-1 border-b border-gray-100 dark:border-dark-border">
                                    <span>Bateria Modelo A</span>
                                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">12 em estoque</span>
                                </div>
                                <div className="flex justify-between items-center py-1">
                                    <span>Conector Tipo-C</span>
                                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">25 em estoque</span>
                                </div>
                            </div>
                        ),
                    },
                ],
            }}
            benefits={{
                subtitle: "POR QUE ASSISTÊNCIAS ESCOLHEM A DUDIT",
                title: "Mais segurança na bancada e menos papel",
                items: [
                    {
                        icon: <ShieldCheck className="w-5 h-5 text-brand-green" />,
                        title: "Histórico com fotos",
                        description: "Cada conserto fica salvo com fotos de entrada e saída e comprovante de entrega.",
                    },
                    {
                        icon: <FileTextIcon className="w-5 h-5 text-brand-green" />,
                        title: "Comprovante em PDF",
                        description: "Gere o recibo em PDF para enviar ao cliente pelo WhatsApp ou imprimir no balcão.",
                    },
                    {
                        icon: <MoneyIcon className="w-5 h-5 text-brand-green" />,
                        title: "0% de comissão sobre consertos",
                        description: "Você não paga comissão por ordem de serviço; no checkout online, valem apenas as taxas do meio de pagamento.",
                    },
                ],
            }}
            faq={{
                title: "Dúvidas frequentes de quem gerencia assistência técnica",
                description: "Tudo o que você precisa saber para começar a usar a Dudit no seu dia a dia.",
                items: faqs,
            }}
        />
    )
}

