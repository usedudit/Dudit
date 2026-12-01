"use client"

import { Shirt, Tag, Barcode, CheckCircle2 } from "lucide-react"
import SegmentLanding from "@/components/segmentos/SegmentLanding"
import {
    ShoppingBagIcon,
    MoneyIcon,
} from "@/lib/icons"

const softwareSchema = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Dudit para Lojas de Roupas, Calçados e Moda",
    operatingSystem: "Web, Android, iOS",
    applicationCategory: "BusinessApplication",
    offers: {
        "@type": "AggregateOffer",
        lowPrice: "0.00",
        highPrice: "49.90",
        priceCurrency: "BRL",
    },
    description: "Catálogo na bio, grade de cor e tamanho, etiquetas com código de barras e integração com Tiny e Bling para lojas de roupas e calçados.",
}

const breadcrumbLd = {
    "@type": "BreadcrumbList",
    itemListElement: [
        { "@type": "ListItem", position: 1, name: "Início", item: "https://dudit.com.br" },
        { "@type": "ListItem", position: 2, name: "Segmentos", item: "https://dudit.com.br/institucional/segmentos" },
        { "@type": "ListItem", position: 3, name: "Lojas de Roupas e Calçados", item: "https://dudit.com.br/segmentos/lojas-de-roupas-e-calcados" },
    ],
}

const faqs = [
    {
        question: "Já uso sistema na minha loja de roupas. Preciso trocar?",
        answer: "Não precisa trocar de sistema. Você pode usar a Dudit só como vitrine online para vender mais, ou conectar Tiny e Bling a partir do plano Crescer para sincronizar estoque e pedidos.",
    },
    {
        question: "Como funciona o controle de grade de tamanhos e cores?",
        answer: "A partir do plano Crescer, você cadastra um item e ativa variações por cor e tamanho (P, M, G ou numeração de calçados). O estoque de cada combinação é controlado separado.",
    },
    {
        question: "Posso imprimir etiquetas com código de barras para colar nas roupas?",
        answer: "Sim. A Dudit gera etiquetas térmicas ou em folha A4 com o nome da loja, preço, variação e código de barras.",
    },
    {
        question: "O caixa funciona no celular ou precisa de computador?",
        answer: "Funciona no celular, tablet ou computador. Você pode usar a câmera do próprio celular para ler o código de barras da peça na hora da venda.",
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

export default function LojasDeRoupasSegmentPage() {
    return (
        <SegmentLanding
            schema={schema}
            badge={{ text: "Lojas de Roupas e Calçados", icon: <ShoppingBagIcon /> }}
            title={
                <>
                    Vitrine na bio e grade de tamanhos{" "}
                    <span className="text-brand-green">com 0% de comissão*</span>
                </>
            }
            description="Venda pelo link na bio e no WhatsApp. Se precisar, organize grade de cor e tamanho, etiquetas e caixa no mesmo lugar."
            heroFootnote="*Em pagamentos online, valem apenas as taxas do meio de pagamento."
            heroMockup={
                <div className="bg-brand-slate dark:bg-dark-border/30 border border-gray-100 dark:border-dark-border rounded-xl p-6 sm:p-8 shadow-xl relative w-full max-w-[380px]">
                    <div className="bg-white dark:bg-dark-surface rounded-2xl p-6 border border-gray-100 dark:border-dark-border shadow-sm space-y-4">
                        <div className="flex justify-between items-center pb-3 border-b border-gray-100 dark:border-dark-border">
                            <div>
                                <span className="text-[10px] font-bold text-gray-400 dark:text-dark-body uppercase">Grade de Estoque</span>
                                <h3 className="font-bold text-brand-dark dark:text-dark-heading text-base">Camisa Linho Masculina</h3>
                            </div>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
                                42 em estoque
                            </span>
                        </div>

                        <div className="space-y-2 text-xs">
                            <div className="flex justify-between items-center p-2 rounded-lg bg-gray-50 dark:bg-dark-border/30 border border-gray-100 dark:border-dark-border">
                                <span>Cor: <strong>Branca</strong> / Tam: <strong>M</strong></span>
                                <span className="text-emerald-700 dark:text-emerald-300 font-bold">14 un.</span>
                            </div>
                            <div className="flex justify-between items-center p-2 rounded-lg bg-gray-50 dark:bg-dark-border/30 border border-gray-100 dark:border-dark-border">
                                <span>Cor: <strong>Branca</strong> / Tam: <strong>G</strong></span>
                                <span className="text-emerald-700 dark:text-emerald-300 font-bold">8 un.</span>
                            </div>
                            <div className="flex justify-between items-center p-2 rounded-lg bg-gray-50 dark:bg-dark-border/30 border border-gray-100 dark:border-dark-border">
                                <span>Cor: <strong>Azul Marinho</strong> / Tam: <strong>M</strong></span>
                                <span className="text-emerald-700 dark:text-emerald-300 font-bold">12 un.</span>
                            </div>
                        </div>

                        <div className="pt-3 border-t border-gray-100 dark:border-dark-border flex justify-between items-center">
                            <span className="text-xs text-gray-400 dark:text-dark-body flex items-center gap-1">
                                <Barcode className="w-3.5 h-3.5 text-gray-500 dark:text-dark-body" />
                                78910482019
                            </span>
                            <span className="text-sm font-extrabold text-brand-dark dark:text-dark-heading">R$ 139,90</span>
                        </div>
                    </div>
                </div>
            }
            features={{
                subtitle: "RECURSOS PARA SUA LOJA",
                title: "Da vitrine na bio ao controle de grade",
                lead: "Comece pela vitrine no plano Grátis. Grade de variações, trocas e Tiny ou Bling entram no Crescer, e frete pelos Correios entra no Escalar.",
                items: [
                    {
                        label: "CATÁLOGO NA BIO",
                        planNote: "Disponível no plano Grátis",
                        title: "Vitrine digital para pedidos no WhatsApp",
                        description:
                            "Suas clientes escolhem as peças, tamanhos e cores e enviam o pedido montado no WhatsApp ou pelo site.",
                        mockup: (
                            <div className="bg-white dark:bg-dark-surface rounded-xl p-5 border border-gray-100 dark:border-dark-border shadow-sm space-y-2 text-xs">
                                <div className="flex justify-between items-center py-1 border-b border-gray-100 dark:border-dark-border">
                                    <span>Coleção Verão</span>
                                    <span className="text-brand-green font-bold">24 peças</span>
                                </div>
                                <div className="flex justify-between items-center py-1">
                                    <span>Bolsas &amp; Calçados</span>
                                    <span className="text-brand-green font-bold">18 modelos</span>
                                </div>
                            </div>
                        ),
                    },
                    {
                        label: "GRADE DE CORES E TAMANHOS",
                        planNote: "A partir do plano Crescer",
                        title: "Controle tamanhos e cores sem planilha",
                        description:
                            "Cadastre uma peça e controle P, M, G, numeração de calçados e cores em um só lugar, sem cadastrar o mesmo produto várias vezes.",
                        mockup: (
                            <div className="bg-white dark:bg-dark-surface rounded-xl p-5 border border-gray-100 dark:border-dark-border shadow-sm space-y-3">
                                <div className="flex items-center gap-2 text-xs font-bold text-brand-dark dark:text-dark-heading">
                                    <Shirt className="w-4 h-4 text-brand-green" />
                                    Variações de Tamanho
                                </div>
                                <div className="flex gap-2 text-xs">
                                    <span className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-dark-border bg-gray-50 dark:bg-dark-border/30 font-bold">P</span>
                                    <span className="px-3 py-1.5 rounded-lg border-2 border-brand-green bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 font-bold">M</span>
                                    <span className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-dark-border bg-gray-50 dark:bg-dark-border/30 font-bold">G</span>
                                    <span className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-dark-border bg-gray-50 dark:bg-dark-border/30 font-bold">GG</span>
                                </div>
                            </div>
                        ),
                    },
                    {
                        label: "ETIQUETAS COM CÓDIGO DE BARRAS",
                        planNote: "Disponível no plano Grátis",
                        title: "Imprima etiquetas para peças e caixas",
                        description:
                            "Gere etiquetas térmicas ou em folha A4 com o nome da loja, preço e código de barras legível no caixa.",
                        mockup: (
                            <div className="bg-white dark:bg-dark-surface rounded-xl p-5 border border-gray-100 dark:border-dark-border shadow-sm space-y-2 text-center">
                                <span className="text-[11px] font-bold text-brand-dark dark:text-dark-heading block">Moda Exemplo</span>
                                <div className="bg-gray-100 dark:bg-dark-border/40 p-2 rounded flex justify-center items-center">
                                    <Barcode className="w-28 h-8 text-brand-dark dark:text-dark-heading" />
                                </div>
                                <span className="text-xs font-extrabold text-brand-dark dark:text-dark-heading block">R$ 89,90</span>
                            </div>
                        ),
                    },
                ],
            }}
            benefits={{
                subtitle: "VANTAGENS PARA SUA LOJA",
                title: "Mais organização no balcão e 0% de comissão",
                items: [
                    {
                        icon: <MoneyIcon className="w-5 h-5 text-brand-green" />,
                        title: "Entrega local e envio nacional",
                        description: "Atenda por retirada no plano Grátis, configure entregas locais no Crescer e envie pelos Correios no Escalar.",
                    },
                    {
                        icon: <CheckCircle2 className="w-5 h-5 text-brand-green" />,
                        title: "Integra com Tiny e Bling",
                        description: "Já usa Tiny ou Bling na loja? Conecte a partir do plano Crescer para sincronizar estoque e pedidos sem retrabalho.",
                    },
                    {
                        icon: <Tag className="w-5 h-5 text-brand-green" />,
                        title: "Caixa, trocas e devoluções",
                        description: "Passe vendas no caixa pelo celular e registre trocas de tamanho com retorno automático ao estoque (a partir do Crescer).",
                    },
                ],
            }}
            faq={{
                title: "Dúvidas frequentes de lojistas de moda",
                description: "Tudo o que você precisa saber para começar a usar a Dudit na sua loja de roupas.",
                items: faqs,
            }}
        />
    )
}

