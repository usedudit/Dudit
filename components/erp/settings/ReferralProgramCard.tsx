"use client"

import React, { useEffect, useState } from "react"
import { Button, Input, FormSection } from "@/components/reusable"
import { CopyIcon, CheckIcon, WhatsappIcon, MoneyIcon } from "@/lib/icons"
import {
    getMyReferralDashboardAction,
    saveMyReferralPixKeyAction,
    type MyReferralDashboardData,
} from "@/app/actions/referrals"
import type { ReferralPixKeyType } from "@/lib/services/referral.service"
import { useNotification } from "@/hooks/use-notification"
import { formatCurrency } from "@/lib/utils"

const PIX_KEY_TYPES: Array<{ value: ReferralPixKeyType; label: string }> = [
    { value: "cpf", label: "CPF" },
    { value: "cnpj", label: "CNPJ" },
    { value: "email", label: "E-mail" },
    { value: "phone", label: "Telefone" },
    { value: "random", label: "Chave aleatória" },
]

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
            <FormSection title="Indique e Ganhe" hasSeparator>
                <div className="py-6 text-sm text-brand-inactive-text dark:text-dark-body animate-pulse">
                    Carregando seu programa de indicações...
                </div>
            </FormSection>
        )
    }

    if (!data) return null

    const percentLabel = `${Math.round(data.commissionRate * 100)}%`

    return (
        <FormSection
            title="Indique e Ganhe"
            description={`Indique negócios para a Dudit: eles ganham 15 dias grátis no primeiro plano pago e você recebe ${percentLabel} recorrente de cada mensalidade paga enquanto a assinatura estiver ativa.`}
            hasSeparator
        >
            <div className="space-y-5">
                {/* Link de indicação */}
                <div className="p-4 rounded-xl border border-brand-green/30 bg-brand-green/5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-wide text-brand-green">
                                Seu link exclusivo de indicação
                            </p>
                            <p className="text-sm font-mono font-bold text-brand-dark dark:text-dark-heading break-all mt-0.5">
                                {data.referralLink}
                            </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={handleCopyLink}
                                leftIcon={copied ? <CheckIcon size={15} /> : <CopyIcon size={15} />}
                            >
                                {copied ? "Copiado" : "Copiar link"}
                            </Button>
                            <Button
                                size="sm"
                                onClick={handleShareWhatsApp}
                                leftIcon={<WhatsappIcon size={15} />}
                            >
                                WhatsApp
                            </Button>
                        </div>
                    </div>
                </div>

                {/* Resumo */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="p-3.5 rounded-xl border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface">
                        <p className="text-xs text-brand-inactive-text dark:text-dark-body">Indicados</p>
                        <p className="text-xl font-bold text-brand-dark dark:text-dark-heading mt-1">
                            {data.summary.totalReferrals}
                        </p>
                    </div>
                    <div className="p-3.5 rounded-xl border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface">
                        <p className="text-xs text-brand-inactive-text dark:text-dark-body">Assinantes ativos</p>
                        <p className="text-xl font-bold text-brand-green mt-1">
                            {data.summary.activePaidReferrals}
                        </p>
                    </div>
                    <div className="p-3.5 rounded-xl border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface">
                        <p className="text-xs text-brand-inactive-text dark:text-dark-body">A receber (pendente)</p>
                        <p className="text-xl font-bold text-brand-dark dark:text-dark-heading mt-1">
                            {formatCurrency(data.summary.pendingAmount)}
                        </p>
                    </div>
                    <div className="p-3.5 rounded-xl border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface">
                        <p className="text-xs text-brand-inactive-text dark:text-dark-body">Já recebido</p>
                        <p className="text-xl font-bold text-brand-green mt-1">
                            {formatCurrency(data.summary.paidAmount)}
                        </p>
                    </div>
                </div>

                {/* Chave Pix para repasse */}
                <div className="p-4 rounded-xl border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface space-y-3">
                    <div className="flex items-center gap-2">
                        <MoneyIcon size={16} className="text-brand-green" />
                        <p className="text-sm font-semibold text-brand-dark dark:text-dark-heading">
                            Chave Pix para recebimento das comissões
                        </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                        <div className="sm:col-span-4">
                            <label className="block text-xs font-medium text-brand-inactive-text dark:text-dark-body mb-1">
                                Tipo da chave
                            </label>
                            <select
                                value={pixKeyType}
                                onChange={(e) => setPixKeyType(e.target.value as ReferralPixKeyType)}
                                className="w-full h-10 px-3 rounded-lg border border-brand-border dark:border-dark-border bg-white dark:bg-dark-background text-sm text-brand-dark dark:text-dark-heading"
                            >
                                {PIX_KEY_TYPES.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="sm:col-span-5">
                            <Input
                                label="Sua chave Pix"
                                value={pixKey}
                                onChange={(e) => setPixKey(e.target.value)}
                                placeholder="Informe sua chave Pix"
                                className="mb-0"
                            />
                        </div>
                        <div className="sm:col-span-3">
                            <Button
                                onClick={handleSavePix}
                                isLoading={savingPix}
                                className="w-full h-10"
                            >
                                Salvar Pix
                            </Button>
                        </div>
                    </div>
                </div>

                {/* Lista de indicados */}
                {data.referrals.length > 0 && (
                    <div className="space-y-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-brand-inactive-text dark:text-dark-body">
                            Negócios indicados por você
                        </p>
                        <div className="divide-y divide-gray-100 dark:divide-dark-border rounded-xl border border-brand-border dark:border-dark-border overflow-hidden bg-white dark:bg-dark-surface">
                            {data.referrals.map((ref) => (
                                <div key={ref.id} className="px-4 py-3 flex items-center justify-between gap-3 text-sm">
                                    <div className="min-w-0">
                                        <p className="font-semibold text-brand-dark dark:text-dark-heading truncate">
                                            {ref.storeName}
                                        </p>
                                        <p className="text-xs text-brand-inactive-text dark:text-dark-body">
                                            Cadastro em {new Date(ref.createdAt).toLocaleDateString("pt-BR")}
                                        </p>
                                    </div>
                                    <span
                                        className={`px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 ${
                                            ref.subscriptionStatus === "active"
                                                ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                                                : ref.subscriptionStatus === "trialing"
                                                    ? "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400"
                                                    : "bg-gray-100 text-gray-600 dark:bg-dark-border dark:text-dark-body"
                                        }`}
                                    >
                                        {ref.planName}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Histórico de comissões */}
                {data.commissions.length > 0 && (
                    <div className="space-y-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-brand-inactive-text dark:text-dark-body">
                            Histórico de comissões
                        </p>
                        <div className="divide-y divide-gray-100 dark:divide-dark-border rounded-xl border border-brand-border dark:border-dark-border overflow-hidden bg-white dark:bg-dark-surface">
                            {data.commissions.map((comm) => (
                                <div key={comm.id} className="px-4 py-3 flex items-center justify-between gap-3 text-sm">
                                    <div className="min-w-0">
                                        <p className="font-semibold text-brand-dark dark:text-dark-heading truncate">
                                            {comm.storeName} · {comm.planName}
                                        </p>
                                        <p className="text-xs text-brand-inactive-text dark:text-dark-body">
                                            {new Date(comm.createdAt).toLocaleDateString("pt-BR")} · Mensalidade {formatCurrency(comm.grossAmount)}
                                        </p>
                                    </div>
                                    <div className="text-right shrink-0">
                                        <p className="font-bold text-brand-dark dark:text-dark-heading">
                                            {formatCurrency(comm.commissionAmount)}
                                        </p>
                                        <span
                                            className={`inline-block text-[11px] font-semibold ${
                                                comm.status === "paid"
                                                    ? "text-brand-green"
                                                    : comm.status === "cancelled"
                                                        ? "text-brand-red"
                                                        : "text-amber-600 dark:text-amber-400"
                                            }`}
                                        >
                                            {comm.status === "paid"
                                                ? "Pago"
                                                : comm.status === "cancelled"
                                                    ? "Cancelado"
                                                    : "Pendente"}
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </FormSection>
    )
}
