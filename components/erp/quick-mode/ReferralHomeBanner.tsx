"use client"

import React, { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Button, Badge } from "@/components/reusable"
import { CopyIcon, CheckIcon, LinkIcon, Users } from "@/lib/icons"
import { getMyReferralDashboardAction, type MyReferralDashboardData } from "@/app/actions/referrals"
import { useNotification } from "@/hooks/use-notification"
import { formatCurrency } from "@/lib/utils"

export function ReferralHomeBanner() {
    const router = useRouter()
    const { success: notifySuccess, error: notifyError } = useNotification()
    const [data, setData] = useState<MyReferralDashboardData | null>(null)
    const [loading, setLoading] = useState(true)
    const [copied, setCopied] = useState(false)

    useEffect(() => {
        let active = true
        getMyReferralDashboardAction()
            .then((res) => {
                if (!active) return
                if (res.success && res.data) {
                    setData(res.data)
                }
            })
            .catch(() => {})
            .finally(() => {
                if (active) setLoading(false)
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
            notifySuccess("Link copiado!", "Compartilhe seu link e ganhe 20% recorrente em cada assinatura.")
            setTimeout(() => setCopied(false), 2500)
        } catch {
            notifyError("Erro", "Não foi possível copiar o link.")
        }
    }

    const totalReferrals = data?.summary.totalReferrals ?? 0
    const activePaidReferrals = data?.summary.activePaidReferrals ?? 0
    const waitingReferrals = Math.max(0, totalReferrals - activePaidReferrals)
    const pendingAmount = data?.summary.pendingAmount ?? 0
    const percentLabel = `${Math.round((data?.commissionRate ?? 0.2) * 100)}%`

    const activeBarWidth = totalReferrals > 0 ? Math.max(8, Math.round((activePaidReferrals / totalReferrals) * 100)) : 0
    const waitingBarWidth = totalReferrals > 0 ? Math.max(8, Math.round((waitingReferrals / totalReferrals) * 100)) : 0

    return (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
            {/* Bloco Esquerdo: Banner Motivacional */}
            <div className="lg:col-span-6 relative overflow-hidden rounded-2xl bg-brand-green p-5 sm:p-6 flex flex-col justify-center min-h-[152px]">
                {/* Textura geométrica sutil inspirada na referência */}
                <div className="pointer-events-none select-none absolute inset-0 overflow-hidden" aria-hidden="true">
                    <div className="absolute -right-8 -top-10 w-44 h-44 bg-white/[0.08] rotate-12 rounded-2xl" />
                    <div className="absolute right-24 top-10 w-36 h-36 bg-black/[0.06] rotate-12 rounded-2xl" />
                    <div className="absolute right-4 -bottom-12 w-40 h-40 bg-white/[0.06] rotate-12 rounded-2xl" />
                </div>

                <div className="relative z-10 max-w-[420px]">
                    <h2 className="text-2xl sm:text-[26px] font-bold text-white leading-[1.15] tracking-tight">
                        Nós crescemos
                        <br />
                        com quem cresce junto.
                    </h2>
                    <p className="text-xs sm:text-[13px] text-white/90 font-medium mt-2.5 leading-relaxed">
                        Indique lojas e prestadores para a Dudit. Eles ganham 15 dias grátis e você recebe {percentLabel} todo mês.
                    </p>
                </div>
            </div>

            {/* Bloco do Meio: Código de Convite */}
            <div className="lg:col-span-3 rounded-2xl bg-white dark:bg-dark-surface border border-brand-border dark:border-dark-border p-4 flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-brand-dark dark:text-dark-heading">
                        Seu código de convite
                    </span>
                    <span className="w-7 h-7 rounded-lg border border-brand-border dark:border-dark-border bg-brand-gray/40 dark:bg-dark-border/30 flex items-center justify-center text-brand-inactive-text dark:text-dark-body shrink-0">
                        <LinkIcon size={14} />
                    </span>
                </div>

                <div className="rounded-xl border border-dashed border-brand-border dark:border-dark-border bg-brand-gray/30 dark:bg-dark-background/40 py-3 px-3 text-center">
                    <span className="block text-[11px] font-medium text-brand-inactive-text dark:text-dark-body">
                        Código
                    </span>
                    {loading ? (
                        <div className="h-6 w-28 mx-auto mt-1 rounded bg-brand-gray dark:bg-dark-border/50 animate-pulse" />
                    ) : (
                        <span className="block text-base sm:text-lg font-bold tracking-wider font-mono text-brand-dark dark:text-dark-heading mt-0.5 truncate">
                            {data?.referralCode || "—"}
                        </span>
                    )}
                </div>

                <Button
                    onClick={handleCopyLink}
                    disabled={loading || !data?.referralLink}
                    className="w-full h-9 text-xs"
                    leftIcon={copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
                >
                    {copied ? "Link copiado!" : "Copiar link"}
                </Button>
            </div>

            {/* Bloco da Direita: Sua Rede de Convidados */}
            <div
                onClick={() => router.push("/erp/configuracoes?tab=assinatura&subtab=indicacoes")}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault()
                        router.push("/erp/configuracoes?tab=assinatura&subtab=indicacoes")
                    }
                }}
                className="lg:col-span-3 rounded-2xl bg-white dark:bg-dark-surface border border-brand-border dark:border-dark-border p-4 flex flex-col justify-between gap-3 cursor-pointer hover:border-brand-green/60 transition-colors"
            >
                <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-brand-dark dark:text-dark-heading">
                        Sua rede de convidados
                    </span>
                    <span className="w-7 h-7 rounded-lg border border-brand-border dark:border-dark-border bg-brand-gray/40 dark:bg-dark-border/30 flex items-center justify-center text-brand-inactive-text dark:text-dark-body shrink-0">
                        <Users size={14} />
                    </span>
                </div>

                <div>
                    <div className="flex items-center gap-2">
                        {loading ? (
                            <div className="h-7 w-10 rounded bg-brand-gray dark:bg-dark-border/50 animate-pulse" />
                        ) : (
                            <span className="text-2xl font-bold text-brand-dark dark:text-dark-heading leading-none">
                                {totalReferrals}
                            </span>
                        )}
                        {!loading && (
                            pendingAmount > 0 ? (
                                <Badge variant="green" className="text-[11px] px-2 py-0.5">
                                    {formatCurrency(pendingAmount)}
                                </Badge>
                            ) : (
                                <span className="inline-flex items-center justify-center w-6 h-5 rounded-md bg-brand-gray dark:bg-dark-border/50 text-xs font-semibold text-brand-inactive-text dark:text-dark-body">
                                    —
                                </span>
                            )
                        )}
                    </div>
                    <span className="block text-[11px] font-medium text-brand-inactive-text dark:text-dark-body mt-1">
                        negócios na sua rede
                    </span>
                </div>

                <div className="space-y-2 pt-1">
                    <div className="flex items-center gap-2.5 text-[11px]">
                        <span className="text-brand-inactive-text dark:text-dark-body font-medium w-[68px] shrink-0">
                            Assinantes
                        </span>
                        <div className="flex-1 h-1.5 rounded-full bg-brand-gray dark:bg-dark-border overflow-hidden">
                            <div
                                className="h-full rounded-full bg-brand-green transition-all duration-500"
                                style={{ width: `${activeBarWidth}%` }}
                            />
                        </div>
                        <span className="font-bold text-brand-dark dark:text-dark-heading w-5 text-right shrink-0">
                            {activePaidReferrals}
                        </span>
                    </div>

                    <div className="flex items-center gap-2.5 text-[11px]">
                        <span className="text-brand-inactive-text dark:text-dark-body font-medium w-[68px] shrink-0">
                            Aguardando
                        </span>
                        <div className="flex-1 h-1.5 rounded-full bg-brand-gray dark:bg-dark-border overflow-hidden">
                            <div
                                className="h-full rounded-full bg-brand-inactive-text/50 dark:bg-dark-body/50 transition-all duration-500"
                                style={{ width: `${waitingBarWidth}%` }}
                            />
                        </div>
                        <span className="font-bold text-brand-dark dark:text-dark-heading w-5 text-right shrink-0">
                            {waitingReferrals}
                        </span>
                    </div>
                </div>
            </div>
        </section>
    )
}
