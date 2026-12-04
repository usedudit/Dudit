"use client"

import React, { useEffect, useRef, useState } from "react"
import {
    Button,
    Badge,
    Input,
    CpfCnpjInput,
    EmailInput,
    PhoneInput,
    FormSection,
    FormDropdown,
    Separator,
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
    const lastSavedPixRef = useRef<{ key: string; type: ReferralPixKeyType }>({ key: "", type: "cpf" })

    useEffect(() => {
        let active = true
        getMyReferralDashboardAction().then((res) => {
            if (!active) return
            if (res.success && res.data) {
                setData(res.data)
                const initialKey = res.data.pixKey || ""
                const initialType = res.data.pixKeyType || "cpf"
                setPixKey(initialKey)
                setPixKeyType(initialType)
                lastSavedPixRef.current = { key: initialKey, type: initialType }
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

    const persistPixKey = async (nextKey: string, nextType: ReferralPixKeyType) => {
        const trimmed = nextKey.trim()
        if (
            trimmed === lastSavedPixRef.current.key &&
            nextType === lastSavedPixRef.current.type
        ) {
            return
        }

        setSavingPix(true)
        try {
            const res = await saveMyReferralPixKeyAction(trimmed, nextType)
            if (res.success) {
                lastSavedPixRef.current = { key: trimmed, type: nextType }
                setData((prev) => (prev ? { ...prev, pixKey: trimmed || null, pixKeyType: nextType } : prev))
                notifySuccess("Chave Pix salva", "Sua chave Pix para recebimento foi atualizada.")
            } else {
                notifyError("Erro ao salvar", res.error || "Não foi possível salvar sua chave Pix.")
            }
        } finally {
            setSavingPix(false)
        }
    }

    const handlePixTypeChange = (val: string) => {
        const nextType = val as ReferralPixKeyType
        if (nextType === pixKeyType) return
        setPixKeyType(nextType)
        setPixKey("")
    }

    const renderPixInput = () => {
        const commonProps = {
            label: savingPix ? "Chave Pix (salvando...)" : "Chave Pix para recebimento",
            value: pixKey,
            onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setPixKey(e.target.value),
            onBlur: () => {
                void persistPixKey(pixKey, pixKeyType)
            },
            className: "mb-0",
        }

        switch (pixKeyType) {
            case "cpf":
                return <CpfCnpjInput {...commonProps} maxLength={14} placeholder="000.000.000-00" />
            case "cnpj":
                return <CpfCnpjInput {...commonProps} maxLength={18} placeholder="00.000.000/0000-00" />
            case "email":
                return <EmailInput {...commonProps} placeholder="seuemail@exemplo.com" />
            case "phone":
                return <PhoneInput {...commonProps} placeholder="(11) 99876-5432" />
            default:
                return <Input {...commonProps} placeholder="Cole sua chave aleatória" />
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
            {/* Top 2 Cards: Seu Link + Pix & Resumo de Comissões */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-10 items-stretch">
                {/* Card 1: Link de Indicação + Chave Pix */}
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
                        <p className="text-xs md:text-sm text-brand-inactive-text dark:text-dark-body mb-5">
                            Quem entra pelo seu link ganha <strong>15 dias grátis</strong> no primeiro plano pago e você recebe <strong>{percentLabel}</strong> de cada mensalidade paga enquanto o plano estiver ativo.
                        </p>

                        {/* Input do link + botões redondos outline (Copiar e WhatsApp) */}
                        <div className="flex items-end gap-2">
                            <div className="flex-1 min-w-0">
                                <Input
                                    label={`Link exclusivo (${data.referralCode})`}
                                    value={data.referralLink}
                                    readOnly
                                    className="mb-0 font-mono text-xs sm:text-sm"
                                />
                            </div>
                            <Button
                                variant="outline"
                                onClick={handleCopyLink}
                                title={copied ? "Link copiado" : "Copiar link"}
                                aria-label="Copiar link de indicação"
                                className="w-[46px] h-[46px] p-0 rounded-full shrink-0 flex items-center justify-center"
                            >
                                {copied ? (
                                    <CheckIcon size={18} className="text-brand-green" />
                                ) : (
                                    <CopyIcon size={18} />
                                )}
                            </Button>
                            <Button
                                variant="outline"
                                onClick={handleShareWhatsApp}
                                title="Compartilhar no WhatsApp"
                                aria-label="Compartilhar no WhatsApp"
                                className="w-[46px] h-[46px] p-0 rounded-full shrink-0 flex items-center justify-center"
                            >
                                <WhatsappIcon size={18} />
                            </Button>
                        </div>
                    </div>

                    <div>
                        <Separator className="my-5" />

                        {/* Chave Pix (auto-save ao sair do campo) */}
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                            <div className="sm:col-span-5">
                                <FormDropdown
                                    label="Tipo da chave Pix"
                                    value={pixKeyType}
                                    setValue={handlePixTypeChange}
                                    options={PIX_KEY_TYPES}
                                    placeholder="Selecione"
                                />
                            </div>
                            <div className="sm:col-span-7">
                                {renderPixInput()}
                            </div>
                        </div>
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
