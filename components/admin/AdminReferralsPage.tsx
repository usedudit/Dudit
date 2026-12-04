"use client"

import React, { useMemo, useState, useTransition, useCallback } from "react"
import { motion, AnimatePresence } from "framer-motion"
import {
    Button,
    Badge,
    Input,
    IconPlaceholder,
    Pagination,
    DefaultModal,
    FormSection,
    InfoCard,
    Tabs,
    TabsList,
    TabsTrigger,
    TabCountBadge,
} from "@/components/reusable"
import { FadeIn } from "@/components/animations/FadeIn"
import {
    SearchIcon,
    CopyIcon,
    CheckCircleIcon,
    MoneyIcon,
    RepeatIcon,
} from "@/lib/icons"
import {
    adminGetReferralsOverviewAction,
    adminMarkReferralCommissionsPaidAction,
    adminCancelReferralCommissionAction,
    type AdminReferralsOverview,
    type AdminReferrerSummary,
} from "@/app/actions/admin/referrals"
import { useNotification } from "@/hooks/use-notification"
import { formatCurrency, formatDate } from "@/lib/utils"

interface AdminReferralsPageProps {
    initialData: AdminReferralsOverview
}

type SortKey = "referrer" | "referrals" | "pending" | "paid" | "status"
type SortDirection = "asc" | "desc"

const ITEMS_PER_PAGE = 10

const getReferrerStatus = (ref: AdminReferrerSummary): "pending" | "paid" | "empty" => {
    if (ref.pendingAmount > 0) return "pending"
    if (ref.paidAmount > 0) return "paid"
    return "empty"
}

const getReferrerStatusBadge = (ref: AdminReferrerSummary) => {
    const st = getReferrerStatus(ref)
    if (st === "pending") return <Badge variant="orange">A pagar</Badge>
    if (st === "paid") return <Badge variant="green">Quitado</Badge>
    return <Badge variant="gray">Sem saldo</Badge>
}

const getCommissionStatusBadge = (status: "pending" | "paid" | "cancelled") => {
    if (status === "paid") return <Badge variant="green">Pago</Badge>
    if (status === "cancelled") return <Badge variant="red">Cancelado</Badge>
    return <Badge variant="orange">Pendente</Badge>
}

const getSubscriptionStatusBadge = (planName: string, status: string) => {
    if (status === "active") return <Badge variant="green">{planName} · Ativo</Badge>
    if (status === "trialing") return <Badge variant="blue">{planName} · Trial</Badge>
    if (status === "past_due") return <Badge variant="red">{planName} · Atraso</Badge>
    return <Badge variant="gray">{planName}</Badge>
}

const getInitials = (name: string) =>
    name
        .split(" ")
        .filter(Boolean)
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2) || "U"

export function AdminReferralsPage({ initialData }: AdminReferralsPageProps) {
    const { success: notifySuccess, error: notifyError } = useNotification()
    const [overview, setOverview] = useState<AdminReferralsOverview>(initialData)
    const [activeTab, setActiveTab] = useState<string>("all")
    const [search, setSearch] = useState("")
    const [page, setPage] = useState(1)
    const [isPending, startTransition] = useTransition()

    const [sortConfig, setSortConfig] = useState<{ key: SortKey; direction: SortDirection }>({
        key: "pending",
        direction: "desc",
    })

    const [detailUserId, setDetailUserId] = useState<string | null>(null)
    const [payoutModal, setPayoutModal] = useState<{
        open: boolean
        referrer: AdminReferrerSummary | null
        commissionId?: string
        amount: number
    }>({ open: false, referrer: null, amount: 0 })
    const [payoutNote, setPayoutNote] = useState("")
    const [isSubmittingPayout, setIsSubmittingPayout] = useState(false)

    const refreshData = useCallback(() => {
        startTransition(async () => {
            const res = await adminGetReferralsOverviewAction()
            if (res.success && res.data) {
                setOverview(res.data)
            }
        })
    }, [])

    const tabCounts = useMemo(() => {
        let pending = 0
        let paid = 0
        let empty = 0
        for (const r of overview.referrers) {
            const st = getReferrerStatus(r)
            if (st === "pending") pending++
            else if (st === "paid") paid++
            else empty++
        }
        return {
            all: overview.referrers.length,
            pending,
            paid,
            empty,
        }
    }, [overview.referrers])

    const handleSort = (key: SortKey) => {
        setSortConfig((prev) =>
            prev.key === key
                ? { key, direction: prev.direction === "asc" ? "desc" : "asc" }
                : { key, direction: "desc" }
        )
    }

    const filteredReferrers = useMemo(() => {
        const term = search.trim().toLowerCase()
        let result = overview.referrers.filter((r) => {
            const st = getReferrerStatus(r)
            if (activeTab === "pending" && st !== "pending") return false
            if (activeTab === "paid" && st !== "paid") return false
            if (activeTab === "empty" && st !== "empty") return false

            if (term) {
                const match =
                    r.fullName.toLowerCase().includes(term) ||
                    r.email.toLowerCase().includes(term) ||
                    r.referralCode.toLowerCase().includes(term) ||
                    (r.pixKey || "").toLowerCase().includes(term)
                if (!match) return false
            }
            return true
        })

        result = [...result].sort((a, b) => {
            const dir = sortConfig.direction === "asc" ? 1 : -1
            switch (sortConfig.key) {
                case "referrer":
                    return a.fullName.localeCompare(b.fullName) * dir
                case "referrals":
                    return (a.totalReferrals - b.totalReferrals) * dir
                case "pending":
                    return (a.pendingAmount - b.pendingAmount) * dir
                case "paid":
                    return (a.paidAmount - b.paidAmount) * dir
                case "status":
                    return getReferrerStatus(a).localeCompare(getReferrerStatus(b)) * dir
                default:
                    return 0
            }
        })

        return result
    }, [overview.referrers, activeTab, search, sortConfig])

    const totalPages = Math.max(1, Math.ceil(filteredReferrers.length / ITEMS_PER_PAGE))
    const safePage = Math.min(page, totalPages)
    const paginatedItems = useMemo(() => {
        const start = (safePage - 1) * ITEMS_PER_PAGE
        return filteredReferrers.slice(start, start + ITEMS_PER_PAGE)
    }, [filteredReferrers, safePage])

    const detailReferrer = useMemo(
        () => overview.referrers.find((r) => r.userId === detailUserId) || null,
        [overview.referrers, detailUserId]
    )

    const hasActiveFilters = search.trim().length > 0 || activeTab !== "all"

    const handleCopyPix = async (pixKey: string) => {
        try {
            await navigator.clipboard.writeText(pixKey)
            notifySuccess("Chave Pix copiada", pixKey)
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
                    "Pagamento registrado",
                    `${res.updatedCount || 1} comissão(ões) marcada(s) como paga(s).`
                )
                setPayoutModal({ open: false, referrer: null, amount: 0 })
                setPayoutNote("")
                refreshData()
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
            notifySuccess("Comissão cancelada", "A comissão pendente foi cancelada.")
            refreshData()
        } else {
            notifyError("Erro", res.error || "Não foi possível cancelar a comissão.")
        }
    }

    return (
        <FadeIn className="flex flex-col h-full bg-white dark:bg-dark-background transition-colors duration-300">
            <style>{`
                .custom-scrollbar::-webkit-scrollbar { height: 8px; width: 8px; }
                .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
                .custom-scrollbar::-webkit-scrollbar-thumb { background: #d1d5db; border-radius: 9999px; border: 2px solid #fff; }
                .dark .custom-scrollbar::-webkit-scrollbar-thumb { background: #374151; border-radius: 9999px; border: 2px solid #1f2937; }
                .dark .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
                .hide-scrollbar::-webkit-scrollbar { display: none; }
                .hide-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
            `}</style>

            <div className="mx-auto w-full pt-4 flex flex-col h-full overflow-hidden relative">
                {/* Desktop Header (idêntico a PurchasesList) */}
                <div className="hidden md:flex items-start justify-between mb-6 flex-none px-4 md:px-8">
                    <div className="flex flex-col gap-2 pt-1">
                        <h1 className="text-[32px] font-bold text-brand-dark dark:text-dark-heading tracking-tight leading-none">
                            Indicações
                        </h1>
                        <p className="text-brand-inactive-text dark:text-dark-body text-[15px] font-medium">
                            Acompanhe quem indicou, negócios assinantes e controle os repasses manuais de comissão (20%).
                        </p>
                    </div>

                    <div className="flex items-center gap-3">
                        <Button
                            variant="outline"
                            onClick={refreshData}
                            isLoading={isPending}
                            leftIcon={<RepeatIcon size={16} />}
                        >
                            Atualizar
                        </Button>
                    </div>
                </div>

                {/* Tabs (idêntico a PurchasesPageControls) */}
                <div className="mb-6 px-4 md:px-8">
                    <Tabs
                        value={activeTab}
                        onValueChange={(val) => {
                            setActiveTab(val)
                            setPage(1)
                        }}
                    >
                        <TabsList className="px-0 gap-1 md:gap-2 overflow-x-auto hide-scrollbar pb-1">
                            <TabsTrigger
                                value="all"
                                badge={<TabCountBadge count={tabCounts.all} variant="gray" />}
                            >
                                Todos
                            </TabsTrigger>
                            <TabsTrigger
                                value="pending"
                                badge={<TabCountBadge count={tabCounts.pending} variant="orange" />}
                            >
                                A pagar
                            </TabsTrigger>
                            <TabsTrigger
                                value="paid"
                                badge={<TabCountBadge count={tabCounts.paid} variant="green" />}
                            >
                                Quitados
                            </TabsTrigger>
                            <TabsTrigger
                                value="empty"
                                badge={<TabCountBadge count={tabCounts.empty} variant="gray" />}
                            >
                                Sem saldo
                            </TabsTrigger>
                        </TabsList>
                    </Tabs>
                </div>

                {/* Controls Bar (idêntico a PurchasesPageControls) */}
                <div className="flex flex-col md:flex-row items-center justify-between gap-4 mb-4 flex-none px-4 md:px-8">
                    <div className="w-full md:w-[360px]">
                        <Input
                            placeholder="Buscar por nome, e-mail, código ou Pix..."
                            value={search}
                            onChange={(e) => {
                                setSearch(e.target.value)
                                setPage(1)
                            }}
                            className="h-[42px] w-full mb-0"
                            variant="full-rounded"
                            prefix={<SearchIcon size={18} className="text-brand-inactive-text shrink-0" />}
                        />
                    </div>

                    <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-start md:justify-end">
                        <Badge variant="orange" className="px-3 py-1.5 text-xs">
                            A pagar: {formatCurrency(overview.stats.totalPendingAmount)}
                        </Badge>
                        <Badge variant="green" className="px-3 py-1.5 text-xs">
                            Já pago: {formatCurrency(overview.stats.totalPaidAmount)}
                        </Badge>
                        <Badge variant="gray" className="px-3 py-1.5 text-xs">
                            Indicados: {overview.stats.totalReferrals}
                        </Badge>
                    </div>
                </div>

                {/* List Content (idêntico a PurchasesList) */}
                <div className="flex-1 overflow-y-auto custom-scrollbar px-4 md:px-8 pb-24 lg:pb-6 relative">
                    <AnimatePresence mode="wait">
                        {paginatedItems.length === 0 ? (
                            <FadeIn key="empty" className="w-full h-full flex items-center justify-center min-h-[400px]">
                                <IconPlaceholder
                                    placeholderType="image"
                                    imageSrc="/images/mascots/SemPedidos.png"
                                    imageAlt="Nenhuma indicação"
                                    title="Nenhuma indicação encontrada"
                                    subtitle={
                                        hasActiveFilters
                                            ? "Tente ajustar sua busca ou trocar de aba."
                                            : "Assim que usuários indicarem novos negócios, eles aparecerão aqui."
                                    }
                                    itemButton={
                                        hasActiveFilters
                                            ? {
                                                  text: "Limpar Filtros",
                                                  action: () => {
                                                      setSearch("")
                                                      setActiveTab("all")
                                                      setPage(1)
                                                  },
                                                  variant: "outline",
                                              }
                                            : undefined
                                    }
                                />
                            </FadeIn>
                        ) : (
                            <FadeIn key="list" className="w-full space-y-4">
                                {/* Mobile View */}
                                <div className="md:hidden flex flex-col w-full divide-y divide-brand-border dark:divide-dark-border">
                                    {paginatedItems.map((ref) => (
                                        <div
                                            key={ref.userId}
                                            className="py-4 flex flex-col gap-2.5 cursor-pointer active:bg-brand-gray/50 dark:active:bg-dark-border/20 transition-colors"
                                            onClick={() => setDetailUserId(ref.userId)}
                                        >
                                            <div className="flex justify-between items-start gap-2">
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <div className="w-10 h-10 rounded-xl bg-brand-gray dark:bg-dark-border/40 border border-brand-border dark:border-dark-border flex items-center justify-center shrink-0 text-xs font-bold text-brand-dark dark:text-dark-heading">
                                                        {getInitials(ref.fullName)}
                                                    </div>
                                                    <div className="flex flex-col min-w-0">
                                                        <span className="font-bold text-sm text-brand-dark dark:text-dark-heading truncate">
                                                            {ref.fullName}
                                                        </span>
                                                        <span className="text-xs text-brand-inactive-text truncate">
                                                            {ref.referralCode} · {ref.totalReferrals} indicado(s)
                                                        </span>
                                                    </div>
                                                </div>
                                                {getReferrerStatusBadge(ref)}
                                            </div>

                                            <div className="flex items-center justify-between text-xs pt-1">
                                                <span className="font-bold text-sm text-brand-dark dark:text-dark-heading">
                                                    A pagar: {formatCurrency(ref.pendingAmount)}
                                                </span>
                                                <span className="font-semibold text-brand-green">Ver detalhes &rarr;</span>
                                            </div>

                                            <div className="flex items-center justify-between text-[11px] text-brand-inactive-text pt-1">
                                                <span>Já pago: {formatCurrency(ref.paidAmount)}</span>
                                                <span className="truncate max-w-[180px]">
                                                    {ref.pixKey ? `Pix: ${ref.pixKey}` : "Sem Pix"}
                                                </span>
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                {/* Desktop View: Table (idêntico a PurchasesList) */}
                                <div className="hidden md:block w-full overflow-hidden rounded-xl relative">
                                    <div className="overflow-x-auto pb-4 custom-scrollbar">
                                        <table className="w-full text-left border-separate border-spacing-0 min-w-[1000px]">
                                            <thead>
                                                <tr className="bg-brand-gray dark:bg-dark-border/50 select-none">
                                                    <th
                                                        onClick={() => handleSort("referrer")}
                                                        className="py-3 px-2 pl-6 rounded-l-lg text-[13px] font-medium text-gray-500 dark:text-dark-body tracking-tight cursor-pointer hover:text-brand-dark dark:hover:text-dark-heading transition-colors"
                                                    >
                                                        Indicador {sortConfig.key === "referrer" ? (sortConfig.direction === "asc" ? "▲" : "▼") : ""}
                                                    </th>
                                                    <th className="py-3 px-2 text-[13px] font-medium text-gray-500 dark:text-dark-body tracking-tight">
                                                        Chave Pix
                                                    </th>
                                                    <th
                                                        onClick={() => handleSort("referrals")}
                                                        className="py-3 px-2 text-[13px] font-medium text-gray-500 dark:text-dark-body tracking-tight text-center cursor-pointer hover:text-brand-dark dark:hover:text-dark-heading transition-colors"
                                                    >
                                                        Indicados {sortConfig.key === "referrals" ? (sortConfig.direction === "asc" ? "▲" : "▼") : ""}
                                                    </th>
                                                    <th
                                                        onClick={() => handleSort("pending")}
                                                        className="py-3 px-2 text-[13px] font-medium text-gray-500 dark:text-dark-body tracking-tight cursor-pointer hover:text-brand-dark dark:hover:text-dark-heading transition-colors"
                                                    >
                                                        A pagar {sortConfig.key === "pending" ? (sortConfig.direction === "asc" ? "▲" : "▼") : ""}
                                                    </th>
                                                    <th
                                                        onClick={() => handleSort("paid")}
                                                        className="py-3 px-2 text-[13px] font-medium text-gray-500 dark:text-dark-body tracking-tight cursor-pointer hover:text-brand-dark dark:hover:text-dark-heading transition-colors"
                                                    >
                                                        Já pago {sortConfig.key === "paid" ? (sortConfig.direction === "asc" ? "▲" : "▼") : ""}
                                                    </th>
                                                    <th
                                                        onClick={() => handleSort("status")}
                                                        className="py-3 px-2 text-[13px] font-medium text-gray-500 dark:text-dark-body tracking-tight text-center cursor-pointer hover:text-brand-dark dark:hover:text-dark-heading transition-colors"
                                                    >
                                                        Status {sortConfig.key === "status" ? (sortConfig.direction === "asc" ? "▲" : "▼") : ""}
                                                    </th>
                                                    <th className="py-3 px-2 pr-6 rounded-r-lg text-[13px] font-medium text-gray-500 dark:text-dark-body tracking-tight text-center">
                                                        Ações
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {paginatedItems.map((ref) => (
                                                    <motion.tr
                                                        key={ref.userId}
                                                        initial={{ opacity: 0 }}
                                                        animate={{ opacity: 1 }}
                                                        className="group hover:[&:not(:has(.action-btn:hover))]:bg-brand-gray dark:hover:[&:not(:has(.action-btn:hover))]:bg-dark-border/10 transition-colors cursor-pointer bg-white dark:bg-dark-background"
                                                        onClick={() => setDetailUserId(ref.userId)}
                                                    >
                                                        {/* Indicador */}
                                                        <td className="p-2 pl-6 border-b border-brand-border dark:border-dark-border text-left">
                                                            <div className="flex items-center gap-3">
                                                                <div className="w-10 h-10 rounded-xl bg-brand-gray dark:bg-dark-border/40 border border-brand-border dark:border-dark-border flex items-center justify-center shrink-0 text-xs font-bold text-brand-dark dark:text-dark-heading">
                                                                    {getInitials(ref.fullName)}
                                                                </div>
                                                                <div className="flex flex-col min-w-0">
                                                                    <span className="font-bold text-[13px] text-brand-dark dark:text-dark-heading leading-tight truncate max-w-[210px]">
                                                                        {ref.fullName}
                                                                    </span>
                                                                    <span className="text-[11px] font-medium text-brand-inactive-text truncate max-w-[210px]">
                                                                        {ref.email || ref.referralCode} · {ref.referralCode}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        </td>

                                                        {/* Chave Pix */}
                                                        <td
                                                            className="p-2 border-b border-brand-border dark:border-dark-border text-left"
                                                            onClick={(e) => e.stopPropagation()}
                                                        >
                                                            {ref.pixKey ? (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleCopyPix(ref.pixKey!)}
                                                                    className="action-btn inline-flex items-center gap-1.5 text-[12px] font-medium text-brand-dark dark:text-dark-heading hover:text-brand-green transition-colors max-w-[220px]"
                                                                    title="Clique para copiar chave Pix"
                                                                >
                                                                    <CopyIcon size={14} className="text-brand-inactive-text shrink-0" />
                                                                    <span className="truncate">{ref.pixKey}</span>
                                                                </button>
                                                            ) : (
                                                                <span className="text-[12px] text-brand-inactive-text">
                                                                    Não cadastrada
                                                                </span>
                                                            )}
                                                        </td>

                                                        {/* Indicados */}
                                                        <td className="p-2 border-b border-brand-border dark:border-dark-border text-center">
                                                            <div className="flex flex-col items-center">
                                                                <span className="font-bold text-[13px] text-brand-dark dark:text-dark-heading">
                                                                    {ref.totalReferrals}
                                                                </span>
                                                                <span className="text-[11px] text-brand-inactive-text">
                                                                    {ref.activePaidReferrals} ativo(s)
                                                                </span>
                                                            </div>
                                                        </td>

                                                        {/* A pagar */}
                                                        <td className="p-2 border-b border-brand-border dark:border-dark-border text-left">
                                                            <span className="text-[13px] font-bold text-brand-dark dark:text-dark-heading">
                                                                {formatCurrency(ref.pendingAmount)}
                                                            </span>
                                                        </td>

                                                        {/* Já pago */}
                                                        <td className="p-2 border-b border-brand-border dark:border-dark-border text-left">
                                                            <span className="text-[13px] font-medium text-brand-inactive-text dark:text-dark-body">
                                                                {formatCurrency(ref.paidAmount)}
                                                            </span>
                                                        </td>

                                                        {/* Status */}
                                                        <td className="p-2 border-b border-brand-border dark:border-dark-border text-center">
                                                            {getReferrerStatusBadge(ref)}
                                                        </td>

                                                        {/* Ações */}
                                                        <td
                                                            className="p-2 pr-6 border-b border-brand-border dark:border-dark-border text-center"
                                                            onClick={(e) => e.stopPropagation()}
                                                        >
                                                            <div className="flex items-center justify-center gap-2">
                                                                {ref.pendingAmount > 0 && (
                                                                    <Button
                                                                        size="sm"
                                                                        className="action-btn h-8 px-3 text-xs"
                                                                        onClick={() =>
                                                                            setPayoutModal({
                                                                                open: true,
                                                                                referrer: ref,
                                                                                amount: ref.pendingAmount,
                                                                            })
                                                                        }
                                                                    >
                                                                        Pagar
                                                                    </Button>
                                                                )}
                                                                <Button
                                                                    variant="outline"
                                                                    size="sm"
                                                                    className="action-btn h-8 px-3 text-xs"
                                                                    onClick={() => setDetailUserId(ref.userId)}
                                                                >
                                                                    Detalhes
                                                                </Button>
                                                            </div>
                                                        </td>
                                                    </motion.tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>

                                {totalPages > 1 && (
                                    <div className="pt-4">
                                        <Pagination
                                            currentPage={safePage}
                                            totalPages={totalPages}
                                            onPageChange={setPage}
                                            fixedUntil="lg"
                                        />
                                    </div>
                                )}
                            </FadeIn>
                        )}
                    </AnimatePresence>
                </div>
            </div>

            {/* Modal de Detalhes do Indicador */}
            <DefaultModal
                isOpen={Boolean(detailReferrer)}
                onClose={() => setDetailUserId(null)}
                title={detailReferrer ? `Indicações de ${detailReferrer.fullName}` : "Detalhes"}
                maxWidth="3xl"
                footer={
                    detailReferrer ? (
                        <>
                            <Button variant="outline" onClick={() => setDetailUserId(null)}>
                                Fechar
                            </Button>
                            {detailReferrer.pendingAmount > 0 && (
                                <Button
                                    onClick={() =>
                                        setPayoutModal({
                                            open: true,
                                            referrer: detailReferrer,
                                            amount: detailReferrer.pendingAmount,
                                        })
                                    }
                                    leftIcon={<MoneyIcon size={16} />}
                                >
                                    Marcar {formatCurrency(detailReferrer.pendingAmount)} como pago
                                </Button>
                            )}
                        </>
                    ) : undefined
                }
            >
                {detailReferrer && (
                    <div className="space-y-6">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="rounded-xl p-4 bg-white dark:bg-dark-surface border border-brand-border dark:border-dark-border">
                                <span className="text-xs font-bold uppercase tracking-wider text-brand-inactive-text">
                                    Código
                                </span>
                                <p className="text-base font-bold text-brand-dark dark:text-dark-heading mt-1 font-mono">
                                    {detailReferrer.referralCode}
                                </p>
                            </div>
                            <div className="rounded-xl p-4 bg-white dark:bg-dark-surface border border-brand-border dark:border-dark-border">
                                <span className="text-xs font-bold uppercase tracking-wider text-brand-inactive-text">
                                    Saldo a pagar
                                </span>
                                <p className="text-base font-bold text-brand-dark dark:text-dark-heading mt-1">
                                    {formatCurrency(detailReferrer.pendingAmount)}
                                </p>
                            </div>
                            <div className="rounded-xl p-4 bg-white dark:bg-dark-surface border border-brand-border dark:border-dark-border">
                                <span className="text-xs font-bold uppercase tracking-wider text-brand-inactive-text">
                                    Chave Pix
                                </span>
                                {detailReferrer.pixKey ? (
                                    <button
                                        type="button"
                                        onClick={() => handleCopyPix(detailReferrer.pixKey!)}
                                        className="mt-1 inline-flex items-center gap-1.5 text-sm font-bold text-brand-green hover:underline max-w-full"
                                    >
                                        <CopyIcon size={14} className="shrink-0" />
                                        <span className="truncate">{detailReferrer.pixKey}</span>
                                    </button>
                                ) : (
                                    <p className="text-sm text-brand-inactive-text mt-1">Não cadastrada</p>
                                )}
                            </div>
                        </div>

                        <FormSection title={`Lojas indicadas (${detailReferrer.referrals.length})`}>
                            {detailReferrer.referrals.length === 0 ? (
                                <p className="text-sm text-brand-inactive-text">Nenhuma loja indicada ainda.</p>
                            ) : (
                                <div className="overflow-x-auto rounded-xl border border-brand-border dark:border-dark-border">
                                    <table className="w-full text-left border-separate border-spacing-0">
                                        <thead>
                                            <tr className="bg-brand-gray dark:bg-dark-border/50">
                                                <th className="py-2.5 px-4 text-[12px] font-medium text-gray-500 dark:text-dark-body">
                                                    Loja
                                                </th>
                                                <th className="py-2.5 px-4 text-[12px] font-medium text-gray-500 dark:text-dark-body">
                                                    Cadastro
                                                </th>
                                                <th className="py-2.5 px-4 text-[12px] font-medium text-gray-500 dark:text-dark-body text-right">
                                                    Plano
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {detailReferrer.referrals.map((item) => (
                                                <tr key={item.referralId} className="bg-white dark:bg-dark-background">
                                                    <td className="py-2.5 px-4 border-t border-brand-border dark:border-dark-border text-[13px] font-semibold text-brand-dark dark:text-dark-heading">
                                                        {item.storeName}
                                                    </td>
                                                    <td className="py-2.5 px-4 border-t border-brand-border dark:border-dark-border text-[12px] text-brand-inactive-text">
                                                        {formatDate(item.createdAt)}
                                                        {item.trialAppliedAt ? " · Trial 15d" : ""}
                                                    </td>
                                                    <td className="py-2.5 px-4 border-t border-brand-border dark:border-dark-border text-right">
                                                        {getSubscriptionStatusBadge(item.planName, item.subscriptionStatus)}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </FormSection>

                        <FormSection title={`Comissões (${detailReferrer.commissions.length})`} hasSeparator>
                            {detailReferrer.commissions.length === 0 ? (
                                <p className="text-sm text-brand-inactive-text">
                                    Nenhuma mensalidade paga gerou comissão ainda.
                                </p>
                            ) : (
                                <div className="overflow-x-auto rounded-xl border border-brand-border dark:border-dark-border">
                                    <table className="w-full text-left border-separate border-spacing-0">
                                        <thead>
                                            <tr className="bg-brand-gray dark:bg-dark-border/50">
                                                <th className="py-2.5 px-4 text-[12px] font-medium text-gray-500 dark:text-dark-body">
                                                    Loja / Plano
                                                </th>
                                                <th className="py-2.5 px-4 text-[12px] font-medium text-gray-500 dark:text-dark-body">
                                                    Valor
                                                </th>
                                                <th className="py-2.5 px-4 text-[12px] font-medium text-gray-500 dark:text-dark-body text-center">
                                                    Status
                                                </th>
                                                <th className="py-2.5 px-4 text-[12px] font-medium text-gray-500 dark:text-dark-body text-right">
                                                    Ações
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {detailReferrer.commissions.map((comm) => (
                                                <tr key={comm.id} className="bg-white dark:bg-dark-background">
                                                    <td className="py-2.5 px-4 border-t border-brand-border dark:border-dark-border">
                                                        <p className="text-[13px] font-semibold text-brand-dark dark:text-dark-heading">
                                                            {comm.storeName} · {comm.planName}
                                                        </p>
                                                        <p className="text-[11px] text-brand-inactive-text">
                                                            {formatDate(comm.createdAt)} · Base {formatCurrency(comm.grossAmount)} ({Math.round(comm.commissionRate * 100)}%)
                                                            {comm.payoutNote ? ` · ${comm.payoutNote}` : ""}
                                                        </p>
                                                    </td>
                                                    <td className="py-2.5 px-4 border-t border-brand-border dark:border-dark-border text-[13px] font-bold text-brand-dark dark:text-dark-heading">
                                                        {formatCurrency(comm.commissionAmount)}
                                                    </td>
                                                    <td className="py-2.5 px-4 border-t border-brand-border dark:border-dark-border text-center">
                                                        {getCommissionStatusBadge(comm.status)}
                                                    </td>
                                                    <td className="py-2.5 px-4 border-t border-brand-border dark:border-dark-border text-right">
                                                        {comm.status === "pending" ? (
                                                            <div className="inline-flex items-center gap-1.5">
                                                                <Button
                                                                    size="sm"
                                                                    className="h-7 px-2.5 text-xs"
                                                                    onClick={() =>
                                                                        setPayoutModal({
                                                                            open: true,
                                                                            referrer: detailReferrer,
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
                                                                    className="h-7 px-2.5 text-xs"
                                                                    onClick={() => handleCancelCommission(comm.id)}
                                                                >
                                                                    Cancelar
                                                                </Button>
                                                            </div>
                                                        ) : (
                                                            <span className="text-[11px] text-brand-inactive-text">
                                                                {comm.paidAt ? formatDate(comm.paidAt) : "-"}
                                                            </span>
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </FormSection>
                    </div>
                )}
            </DefaultModal>

            {/* Modal de Confirmação de Pagamento Manual */}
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
                footer={
                    <>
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
                    </>
                }
            >
                {payoutModal.referrer && (
                    <div className="space-y-4">
                        <InfoCard
                            color="green"
                            title={`${payoutModal.referrer.fullName} — ${formatCurrency(payoutModal.amount)}`}
                            message={
                                payoutModal.referrer.pixKey
                                    ? `Chave Pix (${payoutModal.referrer.pixKeyType || "chave"}): ${payoutModal.referrer.pixKey}`
                                    : "Este indicador ainda não cadastrou uma chave Pix."
                            }
                        />

                        <Input
                            label="Observação / Comprovante Pix (opcional)"
                            value={payoutNote}
                            onChange={(e) => setPayoutNote(e.target.value)}
                            placeholder="Ex.: Pix enviado em 04/12"
                            className="mb-0"
                        />
                    </div>
                )}
            </DefaultModal>
        </FadeIn>
    )
}
