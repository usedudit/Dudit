"use client"

import React, { useMemo, useState } from "react"
import { Button, Input } from "@/components/reusable"
import DefaultModal from "@/components/reusable/DefaultModal"
import { CopyIcon, CheckCircleIcon, ChevronDownIcon, MoneyIcon } from "@/lib/icons"
import {
    adminGetReferralsOverviewAction,
    adminMarkReferralCommissionsPaidAction,
    adminCancelReferralCommissionAction,
    type AdminReferralsOverview,
    type AdminReferrerSummary,
} from "@/app/actions/admin/referrals"
import { useNotification } from "@/hooks/use-notification"
import { formatCurrency } from "@/lib/utils"

interface AdminReferralsPageProps {
    initialData: AdminReferralsOverview
}

export function AdminReferralsPage({ initialData }: AdminReferralsPageProps) {
    const { success: notifySuccess, error: notifyError } = useNotification()
    const [overview, setOverview] = useState<AdminReferralsOverview>(initialData)
    const [search, setSearch] = useState("")
    const [onlyPending, setOnlyPending] = useState(false)
    const [expandedUsers, setExpandedUsers] = useState<Record<string, boolean>>({})
    const [isRefreshing, setIsRefreshing] = useState(false)

    const [payoutModal, setPayoutModal] = useState<{
        open: boolean
        referrer: AdminReferrerSummary | null
        commissionId?: string
        amount: number
    }>({ open: false, referrer: null, amount: 0 })
    const [payoutNote, setPayoutNote] = useState("")
    const [isSubmittingPayout, setIsSubmittingPayout] = useState(false)

    const refreshData = async () => {
        setIsRefreshing(true)
        try {
            const res = await adminGetReferralsOverviewAction()
            if (res.success && res.data) {
                setOverview(res.data)
            }
        } finally {
            setIsRefreshing(false)
        }
    }

    const filteredReferrers = useMemo(() => {
        const term = search.trim().toLowerCase()
        return overview.referrers.filter((r) => {
            if (onlyPending && r.pendingAmount <= 0) return false
            if (!term) return true
            return (
                r.fullName.toLowerCase().includes(term) ||
                r.email.toLowerCase().includes(term) ||
                r.referralCode.toLowerCase().includes(term) ||
                (r.pixKey || "").toLowerCase().includes(term)
            )
        })
    }, [overview.referrers, search, onlyPending])

    const handleCopyPix = async (pixKey: string) => {
        try {
            await navigator.clipboard.writeText(pixKey)
            notifySuccess("Chave Pix copiada!", pixKey)
        } catch {
            notifyError("Erro", "Não foi possível copiar a chave Pix.")
        }
    }

    const handleConfirmPayout = async () => {
        if (!payoutModal.referrer) return
        setIsSubmittingPayout(true)
        try {
            const res = await adminMarkReferralCommissionsPaidAction({
                referrerUserId: payoutModal.commissionId ? undefined : payoutModal.referrer.userId,
                commissionIds: payoutModal.commissionId ? [payoutModal.commissionId] : undefined,
                payoutNote,
            })

            if (res.success) {
                notifySuccess(
                    "Pagamento registrado!",
                    `${res.updatedCount || 1} comissão(ões) marcada(s) como paga(s).`
                )
                setPayoutModal({ open: false, referrer: null, amount: 0 })
                setPayoutNote("")
                await refreshData()
            } else {
                notifyError("Erro ao registrar pagamento", res.error || "Tente novamente.")
            }
        } finally {
            setIsSubmittingPayout(false)
        }
    }

    const handleCancelCommission = async (commissionId: string) => {
        const res = await adminCancelReferralCommissionAction(commissionId)
        if (res.success) {
            notifySuccess("Comissão cancelada", "A comissão pendente foi marcada como cancelada.")
            await refreshData()
        } else {
            notifyError("Erro", res.error || "Não foi possível cancelar a comissão.")
        }
    }

    return (
        <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-6">
            {/* Cards de Resumo */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900/40 bg-amber-50/50 dark:bg-amber-950/20">
                    <p className="text-xs font-medium text-amber-800 dark:text-amber-300">Pendente a pagar</p>
                    <p className="text-2xl font-bold text-amber-900 dark:text-amber-200 mt-1">
                        {formatCurrency(overview.stats.totalPendingAmount)}
                    </p>
                    <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
                        {overview.stats.pendingCommissionsCount} comissão(ões) aberta(s)
                    </p>
                </div>

                <div className="p-4 rounded-xl border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface">
                    <p className="text-xs font-medium text-brand-inactive-text dark:text-dark-body">Total já pago</p>
                    <p className="text-2xl font-bold text-brand-green mt-1">
                        {formatCurrency(overview.stats.totalPaidAmount)}
                    </p>
                </div>

                <div className="p-4 rounded-xl border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface">
                    <p className="text-xs font-medium text-brand-inactive-text dark:text-dark-body">Indicadores ativos</p>
                    <p className="text-2xl font-bold text-brand-dark dark:text-dark-heading mt-1">
                        {overview.stats.totalReferrers}
                    </p>
                </div>

                <div className="p-4 rounded-xl border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface">
                    <p className="text-xs font-medium text-brand-inactive-text dark:text-dark-body">Negócios indicados</p>
                    <p className="text-2xl font-bold text-brand-dark dark:text-dark-heading mt-1">
                        {overview.stats.totalReferrals}
                    </p>
                </div>
            </div>

            {/* Filtros */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex-1 max-w-md">
                    <Input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Buscar por nome, e-mail, código ou chave Pix..."
                        className="mb-0"
                    />
                </div>
                <div className="flex items-center gap-2">
                    <Button
                        size="sm"
                        variant={onlyPending ? "default" : "outline"}
                        onClick={() => setOnlyPending((p) => !p)}
                    >
                        {onlyPending ? "Mostrando só pendentes" : "Filtrar só com saldo a pagar"}
                    </Button>
                    <Button size="sm" variant="outline" onClick={refreshData} isLoading={isRefreshing}>
                        Atualizar
                    </Button>
                </div>
            </div>

            {/* Lista de Indicadores */}
            {filteredReferrers.length === 0 ? (
                <div className="p-10 text-center rounded-2xl border border-dashed border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface">
                    <p className="text-sm font-semibold text-brand-dark dark:text-dark-heading">
                        Nenhuma indicação encontrada
                    </p>
                    <p className="text-xs text-brand-inactive-text dark:text-dark-body mt-1">
                        Assim que usuários compartilharem seus links e negócios se cadastrarem, eles aparecerão aqui.
                    </p>
                </div>
            ) : (
                <div className="space-y-3">
                    {filteredReferrers.map((ref) => {
                        const isExpanded = Boolean(expandedUsers[ref.userId])
                        return (
                            <div
                                key={ref.userId}
                                className="rounded-xl border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface overflow-hidden"
                            >
                                <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                                    <div className="min-w-0 space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <p className="font-bold text-brand-dark dark:text-dark-heading">
                                                {ref.fullName}
                                            </p>
                                            <span className="px-2 py-0.5 rounded bg-gray-100 dark:bg-dark-border text-[11px] font-mono font-semibold text-brand-dark dark:text-dark-heading">
                                                {ref.referralCode}
                                            </span>
                                            <span className="text-xs text-brand-inactive-text dark:text-dark-body">
                                                {ref.email}
                                            </span>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-3 text-xs text-brand-inactive-text dark:text-dark-body">
                                            <span>
                                                <strong className="text-brand-dark dark:text-dark-heading">{ref.totalReferrals}</strong> indicado(s)
                                            </span>
                                            <span>·</span>
                                            <span>
                                                <strong className="text-brand-green">{ref.activePaidReferrals}</strong> assinante(s) ativo(s)
                                            </span>
                                            <span>·</span>
                                            {ref.pixKey ? (
                                                <button
                                                    type="button"
                                                    onClick={() => handleCopyPix(ref.pixKey!)}
                                                    className="inline-flex items-center gap-1 text-brand-green font-semibold hover:underline"
                                                >
                                                    <CopyIcon size={13} />
                                                    Pix ({ref.pixKeyType || "chave"}): {ref.pixKey}
                                                </button>
                                            ) : (
                                                <span className="text-amber-600 dark:text-amber-400">Sem chave Pix cadastrada</span>
                                            )}
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                                        <div className="text-right">
                                            <p className="text-[11px] text-brand-inactive-text dark:text-dark-body">A pagar</p>
                                            <p className={`text-base font-bold ${ref.pendingAmount > 0 ? "text-amber-600 dark:text-amber-400" : "text-brand-dark dark:text-dark-heading"}`}>
                                                {formatCurrency(ref.pendingAmount)}
                                            </p>
                                        </div>

                                        <div className="text-right">
                                            <p className="text-[11px] text-brand-inactive-text dark:text-dark-body">Já pago</p>
                                            <p className="text-base font-bold text-brand-green">
                                                {formatCurrency(ref.paidAmount)}
                                            </p>
                                        </div>

                                        {ref.pendingAmount > 0 && (
                                            <Button
                                                size="sm"
                                                onClick={() =>
                                                    setPayoutModal({
                                                        open: true,
                                                        referrer: ref,
                                                        amount: ref.pendingAmount,
                                                    })
                                                }
                                                leftIcon={<MoneyIcon size={15} />}
                                            >
                                                Marcar pago
                                            </Button>
                                        )}

                                        <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={() =>
                                                setExpandedUsers((prev) => ({
                                                    ...prev,
                                                    [ref.userId]: !prev[ref.userId],
                                                }))
                                            }
                                        >
                                            <span className="inline-flex items-center gap-1">
                                                Detalhes
                                                <ChevronDownIcon
                                                    size={14}
                                                    className={`transition-transform ${isExpanded ? "rotate-180" : ""}`}
                                                />
                                            </span>
                                        </Button>
                                    </div>
                                </div>

                                {isExpanded && (
                                    <div className="border-t border-gray-100 dark:border-dark-border bg-gray-50/50 dark:bg-dark-background/40 p-4 space-y-4">
                                        {/* Indicados */}
                                        <div>
                                            <p className="text-xs font-semibold uppercase tracking-wide text-brand-inactive-text dark:text-dark-body mb-2">
                                                Lojas indicadas ({ref.referrals.length})
                                            </p>
                                            {ref.referrals.length === 0 ? (
                                                <p className="text-xs text-brand-inactive-text dark:text-dark-body">
                                                    Nenhuma loja indicada ainda.
                                                </p>
                                            ) : (
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                    {ref.referrals.map((item) => (
                                                        <div
                                                            key={item.referralId}
                                                            className="p-3 rounded-lg bg-white dark:bg-dark-surface border border-brand-border/60 dark:border-dark-border flex items-center justify-between gap-2 text-xs"
                                                        >
                                                            <div className="min-w-0">
                                                                <p className="font-semibold text-brand-dark dark:text-dark-heading truncate">
                                                                    {item.storeName}
                                                                </p>
                                                                <p className="text-brand-inactive-text dark:text-dark-body">
                                                                    Desde {new Date(item.createdAt).toLocaleDateString("pt-BR")}
                                                                    {item.trialAppliedAt ? " · Trial 15d aplicado" : ""}
                                                                </p>
                                                            </div>
                                                            <span className="px-2 py-0.5 rounded-full bg-gray-100 dark:bg-dark-border font-semibold shrink-0">
                                                                {item.planName} ({item.subscriptionStatus})
                                                            </span>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>

                                        {/* Comissões */}
                                        <div>
                                            <p className="text-xs font-semibold uppercase tracking-wide text-brand-inactive-text dark:text-dark-body mb-2">
                                                Comissões ({ref.commissions.length})
                                            </p>
                                            {ref.commissions.length === 0 ? (
                                                <p className="text-xs text-brand-inactive-text dark:text-dark-body">
                                                    Nenhuma mensalidade paga gerou comissão ainda.
                                                </p>
                                            ) : (
                                                <div className="space-y-1.5">
                                                    {ref.commissions.map((comm) => (
                                                        <div
                                                            key={comm.id}
                                                            className="p-3 rounded-lg bg-white dark:bg-dark-surface border border-brand-border/60 dark:border-dark-border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                                                        >
                                                            <div className="min-w-0">
                                                                <p className="font-semibold text-brand-dark dark:text-dark-heading">
                                                                    {comm.storeName} · {comm.planName}
                                                                    {comm.cycleKey ? ` (${comm.cycleKey})` : ""}
                                                                </p>
                                                                <p className="text-brand-inactive-text dark:text-dark-body">
                                                                    {new Date(comm.createdAt).toLocaleDateString("pt-BR")} · Mensalidade {formatCurrency(comm.grossAmount)} × {Math.round(comm.commissionRate * 100)}%
                                                                    {comm.payoutNote ? ` · Obs: ${comm.payoutNote}` : ""}
                                                                </p>
                                                            </div>
                                                            <div className="flex items-center gap-2 shrink-0">
                                                                <span className="font-bold text-sm text-brand-dark dark:text-dark-heading">
                                                                    {formatCurrency(comm.commissionAmount)}
                                                                </span>
                                                                {comm.status === "pending" ? (
                                                                    <>
                                                                        <Button
                                                                            size="sm"
                                                                            onClick={() =>
                                                                                setPayoutModal({
                                                                                    open: true,
                                                                                    referrer: ref,
                                                                                    commissionId: comm.id,
                                                                                    amount: comm.commissionAmount,
                                                                                })
                                                                            }
                                                                        >
                                                                            Pagar
                                                                        </Button>
                                                                        <Button
                                                                            size="sm"
                                                                            variant="outline"
                                                                            onClick={() => handleCancelCommission(comm.id)}
                                                                        >
                                                                            Cancelar
                                                                        </Button>
                                                                    </>
                                                                ) : (
                                                                    <span
                                                                        className={`px-2 py-0.5 rounded-full font-semibold ${
                                                                            comm.status === "paid"
                                                                                ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                                                                                : "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                                                                        }`}
                                                                    >
                                                                        {comm.status === "paid"
                                                                            ? `Pago ${comm.paidAt ? new Date(comm.paidAt).toLocaleDateString("pt-BR") : ""}`
                                                                            : "Cancelado"}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )
                    })}
                </div>
            )}

            {/* Modal de confirmação de pagamento manual */}
            <DefaultModal
                isOpen={payoutModal.open}
                onClose={() => {
                    if (!isSubmittingPayout) {
                        setPayoutModal({ open: false, referrer: null, amount: 0 })
                        setPayoutNote("")
                    }
                }}
                title="Confirmar pagamento manual"
                maxWidth="md"
            >
                {payoutModal.referrer && (
                    <div className="space-y-4">
                        <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-dark-surface border border-brand-border dark:border-dark-border space-y-1 text-sm">
                            <p className="font-bold text-brand-dark dark:text-dark-heading">
                                {payoutModal.referrer.fullName}
                            </p>
                            <p className="text-xs text-brand-inactive-text dark:text-dark-body">
                                Pix: {payoutModal.referrer.pixKey || "Não informada"}
                            </p>
                            <p className="text-lg font-bold text-brand-green pt-1">
                                Valor: {formatCurrency(payoutModal.amount)}
                            </p>
                        </div>

                        <Input
                            label="Observação / ID do comprovante Pix (opcional)"
                            value={payoutNote}
                            onChange={(e) => setPayoutNote(e.target.value)}
                            placeholder="Ex.: Pix enviado via Nubank em 03/12"
                        />

                        <div className="flex justify-end gap-2 pt-2">
                            <Button
                                variant="outline"
                                onClick={() => {
                                    setPayoutModal({ open: false, referrer: null, amount: 0 })
                                    setPayoutNote("")
                                }}
                                disabled={isSubmittingPayout}
                            >
                                Cancelar
                            </Button>
                            <Button
                                onClick={handleConfirmPayout}
                                isLoading={isSubmittingPayout}
                                leftIcon={<CheckCircleIcon size={16} />}
                            >
                                Confirmar como pago
                            </Button>
                        </div>
                    </div>
                )}
            </DefaultModal>
        </div>
    )
}
