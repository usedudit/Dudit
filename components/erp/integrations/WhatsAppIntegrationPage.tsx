"use client"

import { useState, useCallback, useRef, useEffect } from "react"
import Link from "next/link"
import { Button, Badge, InfoCard, FormSection, ListItem, IconPlaceholder, Input, Spinner, PhoneInput } from "@/components/reusable"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/reusable"
import { Switch } from "@/components/reusable/Switch"
import { FadeIn } from "@/components/animations/FadeIn"
import { ChevronLeftIcon, QRCodeIcon, CheckCircleIcon } from "@/lib/icons"
import { toast } from "@/hooks/use-notification"
import { useAlertModal } from "@/hooks/use-confirm-modal"
import { formatBrazilPhone } from "@/lib/utils/phone-utils"
import { WhatsappConnectButton } from "@/components/erp/integrations/WhatsappConnectButton"
import {
    disconnectWhatsappAction,
    toggleWhatsappActiveAction,
    sendWhatsappTestMessageAction,
    getWhatsappIntegrationAction,
    syncWhatsappTemplatesAction,
    connectEvolutionAction,
    disconnectEvolutionAction,
    getEvolutionStatusAction,
    testEvolutionConnectionAction,
    isEvolutionConfiguredAction,
    resetEvolutionPairingStatusAction,
    type WhatsappConnectionView,
    type WhatsappTemplateView,
} from "@/app/actions/whatsapp"
import { motion, AnimatePresence } from "framer-motion"
import { useSidebar } from "@/lib/sidebar-context"

// Envio de mensagem de teste temporariamente desativado nesta tela.
const SHOW_WHATSAPP_TEST_SEND = false

// ─── Status labels ───────────────────────────────────────────────────────────

const STATUS_LABELS: Record<string, string> = {
    pending: "Pendente",
    queued: "Na fila",
    sent: "Enviada",
    delivered: "Entregue",
    read: "Lida",
    failed: "Falhou",
    failed_permanently: "Falhou",
    connected: "Conectado",
    disconnected: "Desconectado",
    connecting: "Conectando",
    qr_pending: "Aguardando QR",
    error: "Erro",
}

const STATUS_BADGE_MAP: Record<string, "green" | "red" | "gray" | "orange"> = {
    connected: "green",
    disconnected: "gray",
    pending: "orange",
    connecting: "orange",
    qr_pending: "orange",
    error: "red",
    sent: "green",
    delivered: "green",
    read: "green",
    failed: "red",
    failed_permanently: "red",
    queued: "gray",
}

const TEMPLATE_STATUS_LABELS: Record<string, string> = {
    APPROVED: "Aprovado",
    PENDING: "Pendente",
    REJECTED: "Rejeitado",
    PAUSED: "Pausado",
    DISABLED: "Desativado",
}

// ─── Main Component ──────────────────────────────────────────────────────────

export function WhatsAppIntegrationPage({
    storeId,
    initialTemplates,
    initialAllConnections,
}: {
    storeId?: string | null
    initialTemplates: WhatsappTemplateView[]
    initialAllConnections?: WhatsappConnectionView[]
}) {
    const [allConnections, setAllConnections] = useState(initialAllConnections || [])
    const [templates, setTemplates] = useState(initialTemplates)
    const [isLoading, setIsLoading] = useState(false)
    const [activeTab, setActiveTab] = useState("evolution")
    const [testPhone, setTestPhone] = useState("")

    const { confirm } = useAlertModal()
    const { setHeaderOverride } = useSidebar()

    useEffect(() => {
        setHeaderOverride({
            title: "WhatsApp API",
            onBack: () => { window.location.href = "/erp/configuracoes?tab=integracoes" },
            isSubPage: true
        })
        return () => setHeaderOverride(null)
    }, [setHeaderOverride])

    // Evolution-specific state (simplified - no manual config)
    const [evoStatus, setEvoStatus] = useState<string>("disconnected")
    const [evoQrCode, setEvoQrCode] = useState<string | null>(null)
    const [evoPhoneNumber, setEvoPhoneNumber] = useState<string | null>(null)
    const [evoIsLoading, setEvoIsLoading] = useState(false)
    const [evoConfigured, setEvoConfigured] = useState<boolean | null>(null)

    // Evolution test-send state
    const [evoTestPhone, setEvoTestPhone] = useState("")
    const [evoTestSending, setEvoTestSending] = useState(false)
    const [evoTestResult, setEvoTestResult] = useState<{ ok: boolean; message: string } | null>(null)

    // Keep track of latest evoStatus in a ref for unmount cleanup
    const evoStatusRef = useRef(evoStatus)
    useEffect(() => {
        evoStatusRef.current = evoStatus
    }, [evoStatus])

    // Track if pairing was initiated by this component session (to avoid DB race overwriting local state)
    const evoPairingInitiated = useRef(false)

    // Cleanup pairing status when component unmounts if it is still pairing
    useEffect(() => {
        return () => {
            if (evoStatusRef.current === "qr_pending" || evoStatusRef.current === "connecting") {
                resetEvolutionPairingStatusAction(storeId).catch((err) => {
                    console.error("Failed to reset Evolution pairing status on unmount:", err)
                })
            }
        }
    }, [storeId])

    // Header scroll
    const [isScrolled, setIsScrolled] = useState(false)
    const scrollContainerRef = useRef<HTMLDivElement>(null)

    const handleScroll = useCallback(() => {
        if (scrollContainerRef.current) setIsScrolled(scrollContainerRef.current.scrollTop > 5)
    }, [])

    // Filter connections by store context: show store-specific first, fallback to global
    const connectionsForStore = storeId
        ? allConnections.filter((c) => c.storeId === storeId || c.storeId === null)
        : allConnections.filter((c) => c.storeId === null)

    const evoConnection = connectionsForStore.find((c) => c.provider === "evolution")
    const metaConnection = connectionsForStore.find((c) => c.provider === "meta")

    // ─── Refresh ─────────────────────────────────────────────────────────

    const refresh = useCallback(async () => {
        const res = await getWhatsappIntegrationAction()
        if (res.success && res.data) {
            setAllConnections(res.data.allConnections || [])
            setTemplates(res.data.templates)
        }
    }, [])

    // Store-aware action wrappers
    const scopedDisconnectMeta = useCallback(async () => {
        return disconnectWhatsappAction("meta", storeId)
    }, [storeId])

    const scopedToggleMeta = useCallback(async (active: boolean) => {
        return toggleWhatsappActiveAction(active, "meta", storeId)
    }, [storeId])

    const scopedSyncTemplates = useCallback(async () => {
        return syncWhatsappTemplatesAction(storeId)
    }, [storeId])

    const scopedTestMeta = useCallback(async (phone: string) => {
        return sendWhatsappTestMessageAction(phone, storeId)
    }, [storeId])

    const scopedConnectEvolution = useCallback(async () => {
        return connectEvolutionAction(storeId)
    }, [storeId])

    const scopedDisconnectEvolution = useCallback(async () => {
        return disconnectEvolutionAction(storeId)
    }, [storeId])

    const scopedEvolutionStatus = useCallback(async () => {
        return getEvolutionStatusAction(storeId)
    }, [storeId])

    // Check if Evolution is configured on mount
    useEffect(() => {
        isEvolutionConfiguredAction().then((res) => {
            if (res.success && res.data) {
                setEvoConfigured(res.data.configured)
            }
        })
    }, [])

    // Initialize Evolution state from existing connection
    useEffect(() => {
        if (evoConnection) {
            // If pairing was initiated in this session and local status is already
            // connected/qr_pending/connecting, don't let a stale DB value overwrite it.
            const isPairingActive = evoPairingInitiated.current &&
                (evoStatusRef.current === "connected" || evoStatusRef.current === "qr_pending" || evoStatusRef.current === "connecting")

            if (!isPairingActive) {
                setEvoStatus(evoConnection.status)
            }
            // Always sync phone number from DB (it may have been populated by webhook)
            if (evoConnection.phoneNumber) {
                setEvoPhoneNumber(evoConnection.phoneNumber)
            }
        }
    }, [evoConnection])

    // Reconcile the (possibly stale) DB status with the live Evolution API.
    // Without this, a missed webhook leaves the page showing "Desconectado"
    // even though the number is paired.
    useEffect(() => {
        if (!evoConnection || !evoConfigured) return
        let cancelled = false

        scopedEvolutionStatus()
            .then((res) => {
                if (cancelled || !res.success || !res.data) return
                if (evoPairingInitiated.current && evoStatusRef.current === "connected") {
                    // Already resolved locally after pairing; avoid flicker
                    return
                }
                setEvoStatus(res.data.status)
                if (res.data.status === "connected" && res.data.phoneNumber) {
                    setEvoPhoneNumber(res.data.phoneNumber)
                }
            })
            .catch(() => {
                // Keep the DB status if the live check fails
            })

        return () => { cancelled = true }
    }, [evoConnection, evoConfigured, scopedEvolutionStatus])

    // Prefill the test-send field with the connected number (falls back to what the user typed)
    useEffect(() => {
        const connectedPhone = evoPhoneNumber || evoConnection?.phoneNumber
        if (connectedPhone) {
            setEvoTestPhone((current) => current || connectedPhone)
        }
    }, [evoPhoneNumber, evoConnection?.phoneNumber])

    // Polling for connection status when qr_pending or connecting
    useEffect(() => {
        if (evoStatus !== "qr_pending" && evoStatus !== "connecting") return

        const startTime = Date.now()
        const interval = setInterval(async () => {
            if (Date.now() - startTime > 5 * 60 * 1000) {
                clearInterval(interval)
                setEvoStatus("disconnected")
                setEvoQrCode(null)
                toast.error("Tempo limite de pareamento atingido. Gere um novo QR Code.")
                return
            }

            const res = await scopedEvolutionStatus()
            if (res.success && res.data) {
                setEvoStatus(res.data.status)
                if (res.data.status === "connected") {
                    setEvoQrCode(null)
                    if (res.data.phoneNumber) setEvoPhoneNumber(res.data.phoneNumber)
                    toast.success("WhatsApp conectado com sucesso!")
                    // Refresh twice: immediate + delayed to ensure webhook has updated the DB
                    await refresh()
                    setTimeout(() => { refresh() }, 3000)
                } else if (res.data.qrCode) {
                    setEvoQrCode(res.data.qrCode)
                }
                if (res.data.phoneNumber) setEvoPhoneNumber(res.data.phoneNumber)
            }
        }, 5000)

        return () => clearInterval(interval)
    }, [evoStatus, refresh, scopedEvolutionStatus])

    // ─── Meta actions ────────────────────────────────────────────────────

    const handleDisconnect = async () => {
        const confirmed = await confirm({
            title: "Desconectar integração WhatsApp (Meta)?",
            message: "Esta ação vai desconectar a integração com a API do WhatsApp Business (Meta).",
            confirmText: "Desconectar",
            cancelText: "Cancelar",
            variant: "danger",
        })
        if (!confirmed) return
        setIsLoading(true)
        try {
            const res = await scopedDisconnectMeta()
            if (!res.success) { toast.error(res.error); return }
            toast.success("Integração Meta desconectada")
            await refresh()
        } finally { setIsLoading(false) }
    }

    const handleToggle = async (active: boolean) => {
        const res = await scopedToggleMeta(active)
        if (!res.success) { toast.error(res.error); return }
        toast.success(active ? "Automação ativada" : "Automação pausada")
        await refresh()
    }

    const handleSyncTemplates = async () => {
        setIsLoading(true)
        try {
            const res = await scopedSyncTemplates()
            if (!res.success) { toast.error(res.error); return }
            toast.success(`${res.data.synced} modelo(s) sincronizado(s)`)
            await refresh()
        } finally { setIsLoading(false) }
    }

    const handleTest = async () => {
        if (!testPhone.trim()) { toast.error("Informe um telefone para teste"); return }
        setIsLoading(true)
        try {
            const res = await scopedTestMeta(testPhone.trim())
            if (!res.success) { toast.error(res.error); return }
            toast.success("Mensagem de teste enviada")
            await refresh()
        } finally { setIsLoading(false) }
    }

    // ─── Evolution actions (simplified - zero config) ───────────────────

    const handleEvoConnect = async () => {
        setEvoIsLoading(true)
        evoPairingInitiated.current = true
        try {
            const res = await scopedConnectEvolution()
            if (!res.success) { toast.error(res.error); return }
            setEvoStatus(res.data.status)
            setEvoQrCode(res.data.qrCode)
            if (res.data.status === "connected") {
                toast.success("WhatsApp conectado com sucesso!")
            }
            await refresh()
        } finally { setEvoIsLoading(false) }
    }

    const handleCancelEvoConnect = async () => {
        setEvoIsLoading(true)
        try {
            const res = await resetEvolutionPairingStatusAction(storeId)
            if (res.success) {
                setEvoStatus("disconnected")
                setEvoQrCode(null)
                toast.success("Conexão cancelada.")
                await refresh()
            } else {
                toast.error(res.error)
            }
        } finally {
            setEvoIsLoading(false)
        }
    }

    const handleEvoDisconnect = async () => {
        const confirmed = await confirm({
            title: "Desconectar WhatsApp (Evolution)?",
            message: "Esta ação vai desconectar o WhatsApp conectado via Evolution API.",
            confirmText: "Desconectar",
            cancelText: "Cancelar",
            variant: "danger",
        })
        if (!confirmed) return
        setEvoIsLoading(true)
        try {
            const res = await scopedDisconnectEvolution()
            if (!res.success) { toast.error(res.error); return }
            toast.success("WhatsApp desconectado")
            setEvoStatus("disconnected")
            setEvoQrCode(null)
            setEvoPhoneNumber(null)
            await refresh()
        } finally { setEvoIsLoading(false) }
    }

    const handleEvoTest = async () => {
        const phone = evoTestPhone.trim()
        if (!phone) { toast.error("Informe um telefone para teste"); return }
        setEvoTestSending(true)
        setEvoTestResult(null)
        try {
            const res = await testEvolutionConnectionAction(phone, storeId)
            if (!res.success) {
                setEvoTestResult({ ok: false, message: res.error })
                toast.error("Falha no teste de envio")
                return
            }
            const detail = [res.data.instanceName, res.data.apiHost].filter(Boolean).join(" · ")
            setEvoTestResult({
                ok: true,
                message: `Mensagem aceita pela API${detail ? ` (${detail})` : ""}. Confira no WhatsApp.`,
            })
            toast.success("Mensagem de teste enviada")
            await refresh()
        } finally {
            setEvoTestSending(false)
        }
    }

    const handleEvoRefreshStatus = async () => {
        setEvoIsLoading(true)
        try {
            const res = await scopedEvolutionStatus()
            if (!res.success) { toast.error(res.error); return }
            setEvoStatus(res.data.status)
            if (res.data.status === "connected") {
                setEvoQrCode(null)
            } else if (res.data.qrCode) {
                setEvoQrCode(res.data.qrCode)
            }
            setEvoPhoneNumber(res.data.phoneNumber)
            if (res.data.status === "connected") {
                toast.success("WhatsApp conectado!")
                await refresh()
            }
        } finally { setEvoIsLoading(false) }
    }

    const isMetaConnected = metaConnection?.hasToken && metaConnection?.status === "connected"
    const isEvoConnected = evoConnection?.status === "connected"

    return (
        <FadeIn className="h-full">
            <div className="flex flex-col h-full bg-white dark:bg-dark-background overflow-hidden transition-colors duration-500 ease-in-out">
                <Tabs value={activeTab} onValueChange={setActiveTab} className="flex flex-col h-full w-full">
                    <div ref={scrollContainerRef} onScroll={handleScroll} className="flex-1 overflow-y-auto w-full relative pb-24 md:pb-8 scroll-smooth no-scrollbar">

                        {/* Sticky Header */}
                        <div className="sticky top-0 z-30 w-full max-w-[1300px] mx-auto bg-white dark:bg-dark-surface border-b transition-all duration-500 ease-in-out">
                            <div className="max-w-[1300px] mx-auto relative px-4 md:px-6">

                                {/* Back button - desktop only */}
                                <div className={`absolute -left-12 top-3 h-full hidden xl:flex justify-center transition-all duration-500 ${isScrolled ? "scale-90" : "scale-100"}`}>
                                    <Link href="/erp/configuracoes?tab=integracoes">
                                        <Button variant="filled" className="w-10 h-10 p-0 flex items-center justify-center">
                                            <ChevronLeftIcon className="w-5 h-5 text-brand-inactive-text dark:text-dark-body" />
                                        </Button>
                                    </Link>
                                </div>

                                {/* Title row */}
                                <div className="hidden md:flex items-start justify-between">
                                    <div className="flex flex-col gap-1 overflow-hidden min-w-0">
                                        <h1 className={`font-bold text-brand-dark dark:text-dark-heading transition-all duration-500 flex items-center gap-3 ${isScrolled ? "text-xl" : "text-xl md:text-3xl"}`}>
                                            WhatsApp API
                                            {(isMetaConnected || isEvoConnected) && (
                                                <Badge variant="green">
                                                    <CheckCircleIcon size={12} className="mr-1" />
                                                    Ativo
                                                </Badge>
                                            )}
                                        </h1>

                                        <div className={`hidden md:block text-brand-inactive-text dark:text-dark-body text-[15px] font-medium transition-all duration-500 ease-in-out overflow-hidden ${isScrolled ? "max-h-0 opacity-0" : "max-h-20 opacity-100"}`}>
                                            Automação transacional e lembretes com WhatsApp
                                        </div>
                                    </div>
                                </div>

                                {/* Tabs */}
                                <div className={`w-full transition-all duration-500 ${isScrolled ? "md:mt-2" : "md:mt-4"}`}>
                                    <TabsList className="bg-transparent p-0 gap-6 w-full justify-start border-b-0">
                                        <TabsTrigger value="evolution">
                                            Evolution API
                                        </TabsTrigger>
                                        {/* <TabsTrigger value="meta">
                                    Meta API
                                </TabsTrigger> */}
                                    </TabsList>
                                </div>
                            </div>
                        </div>

                        {/* Content Body */}
                        <div className="px-3 md:px-6 py-6 max-w-[1300px] mx-auto min-h-[400px]">
                            <AnimatePresence mode="wait">
                                {/* ─── Evolution Tab ──────────────────────────────────────────── */}
                                <TabsContent value="evolution" className="mt-0 focus-visible:outline-none">
                                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                                        {/* Not configured */}
                                        {evoConfigured === false && (
                                            <div className="border border-brand-border dark:border-dark-border rounded-2xl p-5 bg-white dark:bg-dark-surface transition-all">
                                                <InfoCard
                                                    color="orange"
                                                    message={<>Integração Evolution API não disponível. As variáveis de ambiente não estão configuradas no servidor.</>}
                                                />
                                            </div>
                                        )}

                                        {/* Loading config check */}
                                        {evoConfigured === null && (
                                            <div className="border border-brand-border dark:border-dark-border rounded-2xl p-5 bg-white dark:bg-dark-surface transition-all flex items-center justify-center py-8">
                                                <div className="w-6 h-6 border-2 border-brand-border border-t-brand-dark rounded-full animate-spin" />
                                            </div>
                                        )}

                                        {evoConfigured === true && (
                                            <>
                                                {/* Connected state - full-width FormSection */}
                                                {evoStatus === "connected" && (
                                                    <FormSection
                                                        title="Integração WhatsApp"
                                                        titleRight={
                                                            <Button
                                                                variant="destructive"
                                                                onClick={handleEvoDisconnect}
                                                                disabled={evoIsLoading}
                                                                className="hidden md:flex h-[42px]"
                                                            >
                                                                Desconectar WhatsApp
                                                            </Button>
                                                        }
                                                    >
                                                        <ListItem
                                                            className="border-none bg-transparent hover:border-none p-0 cursor-default pointer-events-none"
                                                            icon={<img src="https://img.dudit.com.br/static/icons/WhatsApp.png" alt="WhatsApp" className="object-contain" />}
                                                            title={
                                                                formatBrazilPhone(evoPhoneNumber || evoConnection?.phoneNumber || "") || "WhatsApp Conectado"
                                                            }
                                                            description={
                                                                <div className="flex items-center gap-2 mt-1">
                                                                    <Badge variant="green">Conectado</Badge>
                                                                </div>
                                                            }
                                                        />

                                                        {SHOW_WHATSAPP_TEST_SEND && (
                                                            <div className="pt-5 border-t border-brand-border dark:border-dark-border">
                                                                <h3 className="text-sm font-bold text-brand-dark dark:text-dark-heading">Testar envio</h3>
                                                                <p className="text-xs text-brand-muted dark:text-dark-body mt-1">
                                                                    Envia uma mensagem real de WhatsApp pelo número conectado. Use o seu próprio número para conferir se a API está funcionando.
                                                                </p>
                                                                <div className="flex flex-col sm:flex-row sm:items-start gap-2 mt-3">
                                                                    <PhoneInput
                                                                        value={evoTestPhone}
                                                                        onChange={(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setEvoTestPhone(e.target.value)}
                                                                        disabled={evoTestSending}
                                                                        placeholder="(11) 99876-5432"
                                                                    />
                                                                    <Button
                                                                        variant="outline"
                                                                        onClick={handleEvoTest}
                                                                        disabled={evoTestSending || !evoTestPhone.trim()}
                                                                        className="h-[42px] shrink-0"
                                                                    >
                                                                        {evoTestSending ? "Enviando..." : "Enviar teste"}
                                                                    </Button>
                                                                </div>
                                                                {evoTestResult && (
                                                                    <p className={`text-xs mt-2 ${evoTestResult.ok ? "text-brand-green" : "text-brand-red"}`}>
                                                                        {evoTestResult.message}
                                                                    </p>
                                                                )}
                                                            </div>
                                                        )}
                                                        <div className="md:hidden">
                                                            <Button
                                                                variant="destructive"
                                                                onClick={handleEvoDisconnect}
                                                                disabled={evoIsLoading}
                                                                className="w-full h-[42px]"
                                                            >
                                                                Desconectar WhatsApp
                                                            </Button>
                                                        </div>
                                                    </FormSection>
                                                )}

                                                {/* Disconnected / QR state - two-column grid */}
                                                {evoStatus !== "connected" && (
                                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">

                                                        {/* Left Column - FormSection with borderless ListItem */}
                                                        <div className="border border-brand-border dark:border-dark-border rounded-2xl p-6 bg-white dark:bg-dark-surface transition-all">
                                                            <FormSection title="Integração WhatsApp">
                                                                <ListItem
                                                                    className="border-none bg-transparent hover:border-none p-0 cursor-default pointer-events-none"
                                                                    icon={<img src="https://img.dudit.com.br/static/icons/WhatsApp.png" alt="WhatsApp" className="object-contain" />}
                                                                    title="Sem conexão ativa"
                                                                    description={
                                                                        <div className="flex items-center gap-2 mt-1">
                                                                            <span className="text-xs text-brand-inactive-text dark:text-dark-body">Status: {STATUS_LABELS[evoStatus] || evoStatus}</span>
                                                                        </div>
                                                                    }
                                                                />
                                                            </FormSection>
                                                        </div>

                                                        {/* Right Column - QR code, and buttons */}
                                                        <div className="border border-brand-border dark:border-dark-border rounded-2xl p-6 bg-white dark:bg-dark-surface transition-all flex flex-col items-center justify-center min-h-[300px]">

                                                            {/* Disconnected / Error / Pending State */}
                                                            {(evoStatus === "disconnected" || evoStatus === "error" || evoStatus === "pending") && !evoQrCode && (
                                                                <IconPlaceholder
                                                                    icon={QRCodeIcon}
                                                                    title="WhatsApp Desconectado"
                                                                    subtitle="Conecte seu WhatsApp para habilitar o envio de notificações e lembretes."
                                                                    buttons={[
                                                                        {
                                                                            text: evoIsLoading ? "Conectando..." : "Conectar WhatsApp",
                                                                            action: handleEvoConnect,
                                                                            disabled: evoIsLoading,
                                                                            className: "w-full max-w-xs"
                                                                        }
                                                                    ]}
                                                                />
                                                            )}

                                                            {/* Connecting / QR Pending / Pairing State */}
                                                            {((evoStatus === "qr_pending" || evoStatus === "connecting") || evoQrCode) && evoStatus !== "connected" && (
                                                                <div className="flex flex-col items-center justify-center text-center w-full">
                                                                    <IconPlaceholder
                                                                        icon={QRCodeIcon}
                                                                        title="Escaneie o QR Code"
                                                                        subtitle="Abra o WhatsApp > Aparelhos Conectados > Conectar um Aparelho"
                                                                    />
                                                                    {evoQrCode ? (
                                                                        <div className="mt-6 bg-white p-4 rounded-2xl">
                                                                            <img
                                                                                src={evoQrCode.startsWith("data:") ? evoQrCode : `data:image/png;base64,${evoQrCode}`}
                                                                                alt="QR Code"
                                                                                className="w-64 h-64 object-contain mx-auto"
                                                                            />
                                                                        </div>
                                                                    ) : (
                                                                        <div className="mt-8 flex flex-col items-center justify-center gap-3 py-10">
                                                                            <Spinner />
                                                                            <p className="text-xs text-brand-inactive-text dark:text-dark-body">Gerando QR Code...</p>
                                                                        </div>
                                                                    )}
                                                                    <div className="flex gap-3 mt-6 w-full max-w-xs justify-center">
                                                                        <Button variant="outline" onClick={handleCancelEvoConnect} disabled={evoIsLoading} className="flex-1 h-12">
                                                                            Cancelar
                                                                        </Button>
                                                                        <Button onClick={handleEvoConnect} disabled={evoIsLoading} className="flex-1 h-12">
                                                                            Regerar QR
                                                                        </Button>
                                                                    </div>
                                                                </div>
                                                            )}

                                                        </div>
                                                    </div>
                                                )}
                                            </>
                                        )}
                                    </motion.div>
                                </TabsContent>

                                {/* ─── Meta Tab (desativado temporariamente) ─────────────── */}
                                {false && (
                                    <TabsContent value="meta">
                                        <AnimatePresence mode="wait">
                                            <motion.div
                                                key="meta"
                                                initial={{ opacity: 0, y: 8 }}
                                                animate={{ opacity: 1, y: 0 }}
                                                exit={{ opacity: 0, y: -8 }}
                                                transition={{ duration: 0.2 }}
                                                className="space-y-6"
                                            >
                                                <div className="border border-brand-border dark:border-dark-border rounded-2xl p-5 bg-white dark:bg-dark-surface transition-all">
                                                    <div className="flex items-center justify-between mb-5">
                                                        <div className="flex items-center gap-3">
                                                            <div className="w-10 h-10 rounded-xl bg-[#25D366] flex items-center justify-center text-white font-bold text-sm shrink-0">
                                                                WA
                                                            </div>
                                                            <div>
                                                                <h2 className="font-bold text-brand-dark dark:text-dark-heading">WhatsApp Cloud API</h2>
                                                                <p className="text-xs text-brand-inactive-text dark:text-dark-body">API Oficial da Meta</p>
                                                            </div>
                                                        </div>
                                                        <Badge variant={isMetaConnected ? "green" : "gray"}>
                                                            {isMetaConnected ? "Conectado" : "Desconectado"}
                                                        </Badge>
                                                    </div>

                                                    <p className="text-sm text-brand-inactive-text dark:text-dark-body mb-4 leading-relaxed">
                                                        Conecte o número oficial do seu negócio com um clique. Você será redirecionado para autorizar na Meta - sem precisar copiar tokens ou configurar webhooks.
                                                    </p>

                                                    {!isMetaConnected ? (
                                                        <WhatsappConnectButton onSuccess={refresh} className="w-full" />
                                                    ) : (
                                                        <div className="space-y-4">
                                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                                                {metaConnection?.wabaName && (
                                                                    <div>
                                                                        <span className="text-xs text-brand-inactive-text dark:text-dark-body block mb-1">Conta WhatsApp</span>
                                                                        <span className="text-sm font-medium text-brand-dark dark:text-dark-heading">{metaConnection!.wabaName}</span>
                                                                    </div>
                                                                )}
                                                                {metaConnection?.phoneNumber && (
                                                                    <div>
                                                                        <span className="text-xs text-brand-inactive-text dark:text-dark-body block mb-1">Número</span>
                                                                        <span className="text-sm font-medium text-brand-dark dark:text-dark-heading">{formatBrazilPhone(metaConnection!.phoneNumber || "")}</span>
                                                                    </div>
                                                                )}
                                                                {metaConnection?.lastSyncedAt && (
                                                                    <div>
                                                                        <span className="text-xs text-brand-inactive-text dark:text-dark-body block mb-1">Última sincronização</span>
                                                                        <span className="text-sm font-medium text-brand-dark dark:text-dark-heading">
                                                                            {new Date(metaConnection!.lastSyncedAt!).toLocaleString("pt-BR")}
                                                                        </span>
                                                                    </div>
                                                                )}
                                                            </div>

                                                            <hr className="border-brand-border dark:border-dark-border" />

                                                            <div className="flex items-center justify-between">
                                                                <span className="text-sm font-medium text-brand-dark dark:text-dark-heading">Automação ativa</span>
                                                                <Switch checked={metaConnection?.isActive || false} onCheckedChange={handleToggle} />
                                                            </div>

                                                            <div>
                                                                <h3 className="text-sm font-bold text-brand-dark dark:text-dark-heading mb-3">Testar envio</h3>
                                                                <div className="flex gap-2">
                                                                    <Input
                                                                        placeholder="Telefone para teste (com DDD)"
                                                                        value={testPhone}
                                                                        onChange={(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setTestPhone(e.target.value)}
                                                                        disabled={isLoading}
                                                                    />
                                                                    <Button variant="outline" onClick={handleTest} disabled={isLoading || !testPhone.trim()}>
                                                                        Testar
                                                                    </Button>
                                                                </div>
                                                            </div>

                                                            <Button variant="destructive" onClick={handleDisconnect} disabled={isLoading} className="w-full h-[42px]">
                                                                Desconectar
                                                            </Button>
                                                        </div>
                                                    )}
                                                </div>

                                                {/* Templates */}
                                                {isMetaConnected && (
                                                    <div className="border border-brand-border dark:border-dark-border rounded-2xl p-5 bg-white dark:bg-dark-surface transition-all">
                                                        <div className="flex items-center justify-between gap-3 mb-4">
                                                            <div>
                                                                <h2 className="font-bold text-brand-dark dark:text-dark-heading">Modelos de mensagem</h2>
                                                                <p className="text-sm text-brand-inactive-text dark:text-dark-body mt-1">
                                                                    Modelos aprovados na sua conta Meta.
                                                                </p>
                                                            </div>
                                                            <Button variant="outline" size="sm" onClick={handleSyncTemplates} disabled={isLoading}>
                                                                Sincronizar
                                                            </Button>
                                                        </div>
                                                        {templates.length === 0 ? (
                                                            <p className="text-sm text-brand-inactive-text dark:text-dark-body">Nenhum modelo sincronizado ainda.</p>
                                                        ) : (
                                                            <ul className="divide-y divide-brand-border dark:divide-dark-border">
                                                                {templates.map((t) => (
                                                                    <li key={t.id} className="py-3 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                                                                        <div>
                                                                            <p className="font-medium text-sm text-brand-dark dark:text-dark-heading">{t.templateName}</p>
                                                                            <p className="text-xs text-brand-inactive-text dark:text-dark-body">
                                                                                {t.language} · {t.category}
                                                                            </p>
                                                                        </div>
                                                                        <Badge
                                                                            variant={
                                                                                t.approvalStatus === "APPROVED" ? "green" : t.approvalStatus === "REJECTED" ? "red" : "gray"
                                                                            }
                                                                        >
                                                                            {TEMPLATE_STATUS_LABELS[t.approvalStatus || ""] || t.approvalStatus || "-"}
                                                                        </Badge>
                                                                    </li>
                                                                ))}
                                                            </ul>
                                                        )}
                                                    </div>
                                                )}
                                            </motion.div>
                                        </AnimatePresence>
                                    </TabsContent>
                                )}
                            </AnimatePresence>
                        </div>
                    </div>
                </Tabs >
            </div >
        </FadeIn >
    )
}
