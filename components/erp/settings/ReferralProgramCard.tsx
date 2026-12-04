"use client"

import React, { useEffect, useState } from "react"
import {
    Button,
    Badge,
    Input,
    FormSection,
    FormDropdown,
    IconPlaceholder,
    InfoCard,
    ThreeDotsLoader,
} from "@/components/reusable"
import { CopyIcon, CheckIcon, WhatsappIcon, GiftIcon } from "@/lib/icons"
import {
    getMyReferralDashboardAction,
    saveMyReferralPixKeyAction,
    type MyReferralDashboardData,
} from "@/app/actions/referrals"
import type { ReferralPixKeyType } from "@/lib/services/referral.service"
import { useNotification } from "@/hooks/use-notification"
import { formatCurrency, formatDate } from "@/lib/utils"

const PIX_KEY_TYPES: Array<{ value: ReferralPixKeyType; label: string }> = [
    { value: "cpf", label: "CPF" },
    { value: "cnpj", label: "CNPJ" },
    { value: "email", label: "E-mail" },
    { value: "phone", label: "Telefone" },
    { value: "random", label: "Chave aleatória" },
]

const getReferralPlanBadge = (planName: string, status: string) => {
    if (status === "active") return <Badge variant="green">{planName} · Ativo</Badge>
    if (status === "trialing") return <Badge variant="blue">{planName} · Trial 15d</Badge>
    if (status === "past_due") return <Badge variant="red">{planName} · Em atraso</Badge>
    return <Badge variant="gray">{planName}</Badge>
}

const getCommissionBadge = (status: "pending" | "paid" | "cancelled") => {
    if (status === "paid") return <Badge variant="green">Pago</Badge>
    if (status === "cancelled") return <Badge variant="red">Cancelado</Badge>
    return <Badge variant="orange">Pendente</Badge>
}

export function ReferralProgramCard() {
    const { success: notifySuccess, error: notifyError } = useNotification()
    const [loading, setLoading] = useState(true)
    const [data, setData] = useState<MyReferralDashboardData | null>(null)
    const [copied, setCopied] = useState(false)
    const [pixKey, setPixKey] = useState("")
    const [pixKeyType, setPixKeyType] = useState<ReferralPixKeyType>("cpf")
    const [savingPix, setSavingPix] = useState(false)

    useEffect(() => {
        let active = true
        getMyReferralDashboardAction().then((res) => {
            if (!active) return
            if (res.success && res.data) {
                setData(res.data)
                setPixKey(res.data.pixKey || "")
                setPixKeyType(res.data.pixKeyType || "cpf")
            }
            setLoading(false)
        })
        return () => {
            active = false
        }
    }, [])

    const handleCopyLink = async () => {
        if (!data?.referralLink) return
        try {
            await navigator.clipboard.writeText(data.referralLink)
            setCopied(true)
            notifySuccess("Link copiado!", "Compartilhe com amigos lojistas e prestadores de serviço.")
            setTimeout(() => setCopied(false), 2500)
        } catch {
            notifyError("Erro", "Não foi possível copiar o link.")
        }
    }

    const handleShareWhatsApp = () => {
        if (!data?.referralLink) return
        const msg = encodeURIComponent(
            `Oi! Tô usando a Dudit para vender com 0% de comissão e organizar minha loja. Criando sua conta pelo meu link você ganha 15 dias grátis no primeiro plano pago: ${data.referralLink}`
        )
        window.open(`https://wa.me/?text=${msg}`, "_blank")
    }

    const handleSavePix = async () => {
        setSavingPix(true)
        try {
            const res = await saveMyReferralPixKeyAction(pixKey, pixKeyType)
            if (res.success) {
                notifySuccess("Chave Pix salva", "Usaremos essa chave quando realizarmos o repasse das suas comissões.")
                setData((prev) => (prev ? { ...prev, pixKey: pixKey.trim() || null, pixKeyType } : prev))
            } else {
                notifyError("Erro ao salvar", res.error || "Não foi possível salvar sua chave Pix.")
            }
        } finally {
            setSavingPix(false)
        }
    }

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[260px]">
                <ThreeDotsLoader />
            </div>
        )
    }

    if (!data) {
        return (
            <InfoCard
                color="orange"
                title="Não foi possível carregar suas indicações"
                message="Atualize a página para tentar novamente."
            />
        )
    }

    const percentLabel = `${Math.round(data.commissionRate * 100)}%`

    return (
        <div>
            {/* Top 2 Cards: Seu Link & Resumo de Comissões (mesmo padrão de SubscriptionSubPage) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-10 items-stretch">
                {/* Card 1: Seu Link de Indicação */}
                <div className="rounded-2xl p-6 bg-white dark:bg-dark-surface border border-brand-border dark:border-dark-border flex flex-col justify-between relative transition-all duration-300">
                    <div>
                        <div className="flex items-center justify-between mb-4 h-9">
                            <span className="text-xs font-bold uppercase tracking-wider text-brand-inactive-text dark:text-dark-body">
                                Seu link de indicação
                            </span>
                            <Badge variant="green">{percentLabel} recorrente</Badge>
                        </div>

                        <h2 className="text-xl md:text-2xl font-bold text-brand-dark dark:text-dark-heading mb-1">
                            Indique e Ganhe
                        </h2>
                        <p className="text-xs md:text-sm text-brand-inactive-text dark:text-dark-body mb-4">
                            Quem entra pelo seu link ganha <strong>15 dias grátis</strong> no primeiro plano pago e você recebe <strong>{percentLabel}</strong> de cada mensalidade paga enquanto o plano estiver ativo.
                        </p>

                        <div className="p-3 rounded-xl bg-brand-gray dark:bg-dark-border/30 border border-brand-border dark:border-dark-border mb-4">
                            <p className="text-[11px] font-medium text-brand-inactive-text dark:text-dark-body mb-0.5">
                                Código: <span className="font-bold text-brand-dark dark:text-dark-heading">{data.referralCode}</span>
                            </p>
                            <p className="text-xs md:text-sm font-mono font-semibold text-brand-dark dark:text-dark-heading break-all">
                                {data.referralLink}
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                        <Button
                            variant="outline"
                            onClick={handleCopyLink}
                            className="flex-1 h-10 text-xs"
                            leftIcon={copied ? <CheckIcon size={15} /> : <CopyIcon size={15} />}
                        >
                            {copied ? "Link copiado" : "Copiar link"}
                        </Button>
                        <Button
                            onClick={handleShareWhatsApp}
                            className="flex-1 h-10 text-xs"
                            leftIcon={<WhatsappIcon size={15} />}
                        >
                            Compartilhar no WhatsApp
                        </Button>
                    </div>
                </div>

                {/* Card 2: Resumo de Comissões (mesmo layout do card Próxima Fatura) */}
                <div className="rounded-2xl p-6 bg-white dark:bg-dark-surface border border-brand-border dark:border-dark-border flex flex-col justify-between relative transition-all duration-300">
                    <div>
                        <div className="flex items-center justify-between mb-4 h-9">
                            <span className="text-xs font-bold uppercase tracking-wider text-brand-inactive-text dark:text-dark-body">
                                Resumo de comissões
                            </span>
                            <GiftIcon size={18} className="text-brand-green" />
                        </div>

                        <div className="mb-6">
                            <p className="text-xs text-brand-inactive-text dark:text-dark-body font-medium">
                                Saldo a receber (pendente)
                            </p>
                            <p className="text-3xl font-bold text-brand-dark dark:text-dark-heading mt-1">
                                {formatCurrency(data.summary.pendingAmount)}
                            </p>
                        </div>
                    </div>

                    <div className="space-y-3 pt-4 border-t border-brand-border dark:border-dark-border">
                        <div className="flex items-center justify-between text-xs md:text-sm">
                            <span className="text-brand-inactive-text dark:text-dark-body font-medium">
                                Negócios indicados
                            </span>
                            <span className="font-bold text-brand-dark dark:text-dark-heading">
                                {data.summary.totalReferrals}
                            </span>
                        </div>
                        <div className="flex items-center justify-between text-xs md:text-sm">
                            <span className="text-brand-inactive-text dark:text-dark-body font-medium">
                                Assinantes ativos
                            </span>
                            <span className="font-bold text-brand-green">
                                {data.summary.activePaidReferrals}
                            </span>
                        </div>
                        <div className="flex items-center justify-between text-xs md:text-sm">
                            <span className="text-brand-inactive-text dark:text-dark-body font-medium">
                                Total já recebido
                            </span>
                            <span className="font-bold text-brand-dark dark:text-dark-heading">
                                {formatCurrency(data.summary.paidAmount)}
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Chave Pix para recebimento */}
            <FormSection
                title="Chave Pix para recebimento"
                description="Informe sua chave Pix para receber os repasses das suas comissões."
                hasSeparator
            >
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                    <div className="md:col-span-4">
                        <FormDropdown
                            label="Tipo da chave"
                            value={pixKeyType}
                            setValue={(val) => setPixKeyType(val as ReferralPixKeyType)}
                            options={PIX_KEY_TYPES}
                            placeholder="Selecione o tipo"
                        />
                    </div>
                    <div className="md:col-span-5">
                        <Input
                            label="Sua chave Pix"
                            value={pixKey}
                            onChange={(e) => setPixKey(e.target.value)}
                            placeholder="Digite sua chave Pix"
                            className="mb-0"
                        />
                    </div>
                    <div className="md:col-span-3">
                        <Button
                            onClick={handleSavePix}
                            isLoading={savingPix}
                            className="w-full h-[46px]"
                        >
                            Salvar chave Pix
                        </Button>
                    </div>
                </div>
            </FormSection>

            {/* Negócios indicados */}
            <FormSection title="Negócios indicados" hasSeparator>
                {data.referrals.length === 0 ? (
                    <IconPlaceholder
                        placeholderType="image"
                        imageSrc="/images/mascots/SemPedidos.png"
                        imageAlt="Nenhuma indicação ainda"
                        title="Nenhum negócio indicado ainda"
                        subtitle="Compartilhe seu link acima para começar a acumular comissões recorrentes."
                    />
                ) : (
                    <div className="w-full overflow-x-auto rounded-xl">
                        <table className="w-full text-left border-separate border-spacing-0 min-w-[560px]">
                            <thead>
                                <tr className="bg-brand-gray dark:bg-dark-border/50 select-none">
                                    <th className="py-3 px-4 rounded-l-lg text-[13px] font-medium text-gray-500 dark:text-dark-body">
                                        Negócio
                                    </th>
                                    <th className="py-3 px-4 text-[13px] font-medium text-gray-500 dark:text-dark-body">
                                        Data de cadastro
                                    </th>
                                    <th className="py-3 px-4 rounded-r-lg text-[13px] font-medium text-gray-500 dark:text-dark-body text-right">
                                        Plano
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.referrals.map((ref) => (
                                    <tr key={ref.id} className="bg-white dark:bg-dark-background">
                                        <td className="py-3 px-4 border-b border-brand-border dark:border-dark-border text-[13px] font-bold text-brand-dark dark:text-dark-heading">
                                            {ref.storeName}
                                        </td>
                                        <td className="py-3 px-4 border-b border-brand-border dark:border-dark-border text-[13px] text-brand-inactive-text dark:text-dark-body">
                                            {formatDate(ref.createdAt)}
                                        </td>
                                        <td className="py-3 px-4 border-b border-brand-border dark:border-dark-border text-right">
                                            {getReferralPlanBadge(ref.planName, ref.subscriptionStatus)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </FormSection>

            {/* Histórico de comissões */}
            <FormSection title="Histórico de comissões" hasSeparator>
                {data.commissions.length === 0 ? (
                    <p className="text-sm text-brand-inactive-text dark:text-dark-body">
                        Suas comissões aparecerão aqui assim que um negócio indicado pagar uma mensalidade.
                    </p>
                ) : (
                    <div className="w-full overflow-x-auto rounded-xl">
                        <table className="w-full text-left border-separate border-spacing-0 min-w-[640px]">
                            <thead>
                                <tr className="bg-brand-gray dark:bg-dark-border/50 select-none">
                                    <th className="py-3 px-4 rounded-l-lg text-[13px] font-medium text-gray-500 dark:text-dark-body">
                                        Negócio / Plano
                                    </th>
                                    <th className="py-3 px-4 text-[13px] font-medium text-gray-500 dark:text-dark-body">
                                        Mensalidade
                                    </th>
                                    <th className="py-3 px-4 text-[13px] font-medium text-gray-500 dark:text-dark-body">
                                        Sua comissão
                                    </th>
                                    <th className="py-3 px-4 text-[13px] font-medium text-gray-500 dark:text-dark-body text-center">
                                        Status
                                    </th>
                                    <th className="py-3 px-4 rounded-r-lg text-[13px] font-medium text-gray-500 dark:text-dark-body text-right">
                                        Data
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.commissions.map((comm) => (
                                    <tr key={comm.id} className="bg-white dark:bg-dark-background">
                                        <td className="py-3 px-4 border-b border-brand-border dark:border-dark-border">
                                            <p className="text-[13px] font-bold text-brand-dark dark:text-dark-heading">
                                                {comm.storeName}
                                            </p>
                                            <p className="text-[11px] text-brand-inactive-text">
                                                {comm.planName}
                                            </p>
                                        </td>
                                        <td className="py-3 px-4 border-b border-brand-border dark:border-dark-border text-[13px] text-brand-inactive-text dark:text-dark-body">
                                            {formatCurrency(comm.grossAmount)}
                                        </td>
                                        <td className="py-3 px-4 border-b border-brand-border dark:border-dark-border text-[13px] font-bold text-brand-dark dark:text-dark-heading">
                                            {formatCurrency(comm.commissionAmount)}
                                        </td>
                                        <td className="py-3 px-4 border-b border-brand-border dark:border-dark-border text-center">
                                            {getCommissionBadge(comm.status)}
                                        </td>
                                        <td className="py-3 px-4 border-b border-brand-border dark:border-dark-border text-[13px] text-brand-inactive-text dark:text-dark-body text-right">
                                            {formatDate(comm.paidAt || comm.createdAt)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </FormSection>
        </div>
    )
}
