"use client"

import React, { useState, useRef } from "react"
import { Button, Checkbox, Input, FormSection, FormTextarea, ListItem, MoneyInput } from "@/components/reusable"
import DefaultModal from "@/components/reusable/DefaultModal"
import { UploadIcon, TrashIcon, ChevronDownIcon, StarIcon, CheckCircleIcon } from "@/lib/icons"
import { fetchJSONWithCSRF } from "@/lib/utils/fetch-with-csrf"
import { fetchCSRFTokenSingleton } from "@/hooks/use-csrf-token"
import { createProductComprehensiveAction } from "@/app/actions/erp/products"
import { useNotification } from "@/hooks/use-notification"
import { formatCurrency } from "@/lib/utils"
import type { ExtractedMenuAddonGroup, ExtractedMenuProduct } from "@/lib/services/ai-generator.service"

interface ImportMenuModalProps {
    isOpen: boolean
    onClose: () => void
    partnerId: string
    storeId: string
    onImportSuccess: () => void
}

interface EditableMenuProduct extends ExtractedMenuProduct {
    _uid: string
    selected: boolean
}

const MAX_IMAGES = 3

async function compressImageToBase64(file: File): Promise<{ base64: string; mimeType: string; preview: string }> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onerror = () => reject(new Error("Falha ao ler imagem."))
        reader.onload = () => {
            const dataUrl = String(reader.result || "")
            const img = new Image()
            img.onerror = () => reject(new Error("Imagem inválida."))
            img.onload = () => {
                const maxDim = 1600
                let { width, height } = img
                if (width > maxDim || height > maxDim) {
                    const ratio = Math.min(maxDim / width, maxDim / height)
                    width = Math.round(width * ratio)
                    height = Math.round(height * ratio)
                }
                const canvas = document.createElement("canvas")
                canvas.width = width
                canvas.height = height
                const ctx = canvas.getContext("2d")
                if (!ctx) {
                    const base64 = dataUrl.split(",")[1] || ""
                    resolve({ base64, mimeType: file.type || "image/jpeg", preview: dataUrl })
                    return
                }
                ctx.drawImage(img, 0, 0, width, height)
                const compressedUrl = canvas.toDataURL("image/jpeg", 0.85)
                const base64 = compressedUrl.split(",")[1] || ""
                resolve({ base64, mimeType: "image/jpeg", preview: compressedUrl })
            }
            img.src = dataUrl
        }
        reader.readAsDataURL(file)
    })
}

export function ImportMenuModal({
    isOpen,
    onClose,
    partnerId,
    storeId,
    onImportSuccess,
}: ImportMenuModalProps) {
    const { success: notifySuccess, error: notifyError } = useNotification()
    const fileInputRef = useRef<HTMLInputElement>(null)

    const [step, setStep] = useState<"upload" | "review">("upload")
    const [selectedImages, setSelectedImages] = useState<Array<{ name: string; base64: string; mimeType: string; preview: string }>>([])
    const [isAnalyzing, setIsAnalyzing] = useState(false)
    const [isImporting, setIsImporting] = useState(false)
    const [importProgress, setImportProgress] = useState({ current: 0, total: 0 })

    const [products, setProducts] = useState<EditableMenuProduct[]>([])
    const [sharedAddonGroups, setSharedAddonGroups] = useState<ExtractedMenuAddonGroup[]>([])
    const [expandedProductIds, setExpandedProductIds] = useState<Record<string, boolean>>({})
    const [publishInMarketplace, setPublishInMarketplace] = useState(true)
    const [allowSellWithoutStock, setAllowSellWithoutStock] = useState(true)

    const resetAndClose = () => {
        if (isAnalyzing || isImporting) return
        setStep("upload")
        setSelectedImages([])
        setProducts([])
        setSharedAddonGroups([])
        setExpandedProductIds({})
        setImportProgress({ current: 0, total: 0 })
        onClose()
    }

    const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files || [])
        if (files.length === 0) return

        const remainingSlots = MAX_IMAGES - selectedImages.length
        if (remainingSlots <= 0) {
            notifyError("Limite de fotos", `Você pode enviar até ${MAX_IMAGES} fotos por análise.`)
            return
        }

        const toProcess = files.slice(0, remainingSlots)
        const processed: Array<{ name: string; base64: string; mimeType: string; preview: string }> = []

        for (const file of toProcess) {
            if (!file.type.startsWith("image/")) {
                notifyError("Arquivo inválido", `"${file.name}" não é uma imagem. Envie fotos em JPG, PNG ou WEBP.`)
                continue
            }
            try {
                const compressed = await compressImageToBase64(file)
                processed.push({ name: file.name, ...compressed })
            } catch {
                notifyError("Erro ao ler imagem", `Não foi possível processar "${file.name}".`)
            }
        }

        if (processed.length > 0) {
            setSelectedImages((prev) => [...prev, ...processed].slice(0, MAX_IMAGES))
        }
        if (fileInputRef.current) fileInputRef.current.value = ""
    }

    const removeImage = (idx: number) => {
        setSelectedImages((prev) => prev.filter((_, i) => i !== idx))
    }

    const handleAnalyzeMenu = async () => {
        if (selectedImages.length === 0) return
        setIsAnalyzing(true)
        try {
            const res = await fetchJSONWithCSRF<{
                data?: {
                    products: ExtractedMenuProduct[]
                    shared_addon_groups: ExtractedMenuAddonGroup[]
                }
                error?: string
            }>("/api/ai/extract-menu", {
                method: "POST",
                body: {
                    partnerId,
                    images: selectedImages.map((img) => ({
                        base64: img.base64,
                        mimeType: img.mimeType,
                    })),
                },
            })

            const extractedProducts = res?.data?.products || []
            const extractedShared = res?.data?.shared_addon_groups || []

            if (extractedProducts.length === 0) {
                notifyError("Nenhum item encontrado", "Não conseguimos identificar produtos legíveis nas fotos enviadas.")
                return
            }

            setProducts(
                extractedProducts.map((p, idx) => ({
                    ...p,
                    _uid: `menu_item_${idx}_${Date.now()}`,
                    selected: true,
                }))
            )
            setSharedAddonGroups(extractedShared)
            setStep("review")
            notifySuccess(
                "Cardápio lido com IA!",
                `${extractedProducts.length} produto(s) identificado(s). Revise antes de cadastrar.`
            )
        } catch (err: any) {
            notifyError("Erro ao analisar cardápio", err?.message || "Tente novamente com uma foto mais nítida.")
        } finally {
            setIsAnalyzing(false)
        }
    }

    const updateProduct = (uid: string, patch: Partial<EditableMenuProduct>) => {
        setProducts((prev) => prev.map((p) => (p._uid === uid ? { ...p, ...patch } : p)))
    }

    const removeAddonGroupFromProduct = (uid: string, groupId: string) => {
        setProducts((prev) =>
            prev.map((p) =>
                p._uid === uid
                    ? { ...p, addon_groups: p.addon_groups.filter((g) => g.id !== groupId) }
                    : p
            )
        )
    }

    const applySharedAddonsToSelected = () => {
        if (sharedAddonGroups.length === 0) return
        setProducts((prev) =>
            prev.map((p) => {
                if (!p.selected) return p
                const existingNames = new Set(p.addon_groups.map((g) => g.name.toLowerCase()))
                const toAdd = sharedAddonGroups
                    .filter((g) => !existingNames.has(g.name.toLowerCase()))
                    .map((g, idx) => ({
                        ...g,
                        id: `${g.id}_${p._uid}_${idx}`,
                    }))
                return toAdd.length > 0 ? { ...p, addon_groups: [...p.addon_groups, ...toAdd] } : p
            })
        )
        notifySuccess("Complementos aplicados", "Os grupos gerais de adicionais foram vinculados aos produtos selecionados.")
    }

    const selectedProducts = products.filter((p) => p.selected && p.name.trim())

    const handleConfirmImport = async () => {
        if (selectedProducts.length === 0) {
            notifyError("Nenhum produto selecionado", "Marque pelo menos um produto para cadastrar.")
            return
        }
        if (!storeId) {
            notifyError("Loja não identificada", "Selecione uma loja antes de importar o cardápio.")
            return
        }

        setIsImporting(true)
        setImportProgress({ current: 0, total: selectedProducts.length })

        let createdCount = 0
        let failedCount = 0
        let stopReason: string | null = null

        try {
            const csrfToken = (await fetchCSRFTokenSingleton()) || ""

            for (let i = 0; i < selectedProducts.length; i++) {
                const item = selectedProducts[i]
                setImportProgress({ current: i + 1, total: selectedProducts.length })

                try {
                    const res = await createProductComprehensiveAction({
                        partnerId,
                        storeId,
                        name: item.name.trim(),
                        description: item.description.trim() || undefined,
                        price: Math.max(0, Number(item.price) || 0),
                        stockQuantity: 1,
                        isActive: true,
                        showInMarketplace: publishInMarketplace,
                        allow_sell_without_stock: allowSellWithoutStock,
                        marketplaceCategoryId: item.category_id || null,
                        technicalSpecs:
                            item.addon_groups.length > 0
                                ? { addon_groups: item.addon_groups }
                                : {},
                        csrf_token: csrfToken,
                    })

                    if (res?.success) {
                        createdCount++
                    } else {
                        failedCount++
                        const errMsg = String((res as any)?.error || "")
                        if (errMsg.toLowerCase().includes("limite")) {
                            stopReason = errMsg
                            break
                        }
                    }
                } catch {
                    failedCount++
                }
            }

            if (createdCount > 0) {
                notifySuccess(
                    "Cardápio importado!",
                    `${createdCount} produto(s) cadastrado(s) com sucesso${failedCount > 0 ? ` (${failedCount} não puderam ser salvos)` : ""}.`
                )
                onImportSuccess()
                resetAndClose()
            } else {
                notifyError(
                    "Não foi possível cadastrar",
                    stopReason || "Verifique os dados dos produtos ou o limite do seu plano."
                )
            }
        } finally {
            setIsImporting(false)
        }
    }

    const toggleAll = (checked: boolean) => {
        setProducts((prev) => prev.map((p) => ({ ...p, selected: checked })))
    }

    if (step === "review") {
        return (
            <div className="fixed inset-0 z-[100] flex flex-col bg-brand-gray dark:bg-dark-background">
                <header className="flex-none border-b border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface px-4 py-4 sm:px-8">
                    <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
                        <div className="min-w-0">
                            <h1 className="text-xl font-semibold text-brand-dark dark:text-dark-heading">Revisar cardápio importado</h1>
                            <p className="mt-1 text-sm text-brand-inactive-text dark:text-dark-body">
                                {products.length} produtos identificados. Revise nome, preço e descrição antes de cadastrar.
                            </p>
                        </div>
                        <Button variant="outline" onClick={resetAndClose} disabled={isImporting}>Fechar</Button>
                    </div>
                </header>

                <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
                    <div className="mx-auto max-w-6xl space-y-7 pb-8">
                        <FormSection title="Opções de importação" description="Estas opções serão aplicadas aos produtos selecionados.">
                            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                <ListItem
                                    title="Publicar na vitrine"
                                    description="Exibir os produtos na vitrine da loja."
                                    className="px-4 py-3"
                                    right={<Checkbox checked={publishInMarketplace} onChange={setPublishInMarketplace} />}
                                />
                                <ListItem
                                    title="Permitir venda sem estoque"
                                    description="Aceitar pedidos mesmo quando o estoque chegar a zero."
                                    className="px-4 py-3"
                                    right={<Checkbox checked={allowSellWithoutStock} onChange={setAllowSellWithoutStock} />}
                                />
                            </div>
                            <ListItem
                                title={`Selecionar todos (${selectedProducts.length}/${products.length})`}
                                description="Marque ou desmarque todos os produtos encontrados."
                                className="px-4 py-3"
                                right={<Checkbox checked={selectedProducts.length === products.length && products.length > 0} onChange={(checked) => toggleAll(checked)} />}
                            />
                            {sharedAddonGroups.length > 0 && (
                                <Button size="sm" variant="outline" onClick={applySharedAddonsToSelected} disabled={isImporting}>
                                    Aplicar {sharedAddonGroups.length} grupo(s) de adicionais aos selecionados
                                </Button>
                            )}
                        </FormSection>

                        <FormSection title="Produtos encontrados" description="A descrição será salva junto com cada produto.">
                            <div className="space-y-3">
                                {products.map((item) => {
                                    const isExpanded = Boolean(expandedProductIds[item._uid])
                                    return (
                                        <div key={item._uid} className={item.selected ? "" : "opacity-60"}>
                                            <div className="rounded-xl border border-brand-border bg-white p-4 dark:border-dark-border dark:bg-dark-surface">
                                                <div className="flex items-start gap-3">
                                                    <div className="pt-2"><Checkbox checked={item.selected} onChange={(checked) => updateProduct(item._uid, { selected: checked })} /></div>
                                                    <div className="min-w-0 flex-1 space-y-3">
                                                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_180px]">
                                                            <Input value={item.name} onChange={(e) => updateProduct(item._uid, { name: e.target.value })} placeholder="Nome do produto" disabled={isImporting} />
                                                            <MoneyInput value={item.price} onChange={(price) => updateProduct(item._uid, { price: Math.max(0, price) })} placeholder="Preço" disabled={isImporting} />
                                                        </div>
                                                        <FormTextarea value={item.description} onChange={(e) => updateProduct(item._uid, { description: e.target.value })} placeholder="Ingredientes / descrição (opcional)" rows={2} maxLength={600} disabled={isImporting} />
                                                        <div className="flex flex-wrap items-center gap-3">
                                                            {item.section && <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] dark:bg-dark-border/60">{item.section}</span>}
                                                            {item.addon_groups.length > 0 && <button type="button" onClick={() => setExpandedProductIds((prev) => ({ ...prev, [item._uid]: !prev[item._uid] }))} className="text-xs font-semibold text-brand-green hover:underline">{item.addon_groups.length} grupo(s) de complementos {isExpanded ? "▲" : "▼"}</button>}
                                                        </div>
                                                        {isExpanded && item.addon_groups.map((group) => (
                                                            <div key={group.id} className="rounded-lg border border-brand-border p-3 text-xs dark:border-dark-border">
                                                                <div className="mb-2 flex items-center justify-between gap-3"><span className="font-semibold">{group.name} · {group.required ? "obrigatório" : "opcional"}</span><button type="button" onClick={() => removeAddonGroupFromProduct(item._uid, group.id)} className="text-brand-red">Remover</button></div>
                                                                <div>{group.options.map((option) => `${option.name}${option.price > 0 ? ` (+${formatCurrency(option.price)})` : ""}`).join(" · ")}</div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    )
                                })}
                            </div>
                        </FormSection>
                    </div>
                </main>

                <footer className="flex-none border-t border-brand-border bg-white px-4 py-3 dark:border-dark-border dark:bg-dark-surface sm:px-8">
                    <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
                        <Button variant="outline" onClick={() => setStep("upload")} disabled={isImporting}>Voltar</Button>
                        <Button onClick={handleConfirmImport} disabled={isImporting || selectedProducts.length === 0}>
                            {isImporting ? `Importando ${importProgress.current}/${importProgress.total}...` : `Cadastrar ${selectedProducts.length} produto(s)`}
                        </Button>
                    </div>
                </footer>
            </div>
        )
    }

    return (
        <DefaultModal
            isOpen={isOpen}
            onClose={resetAndClose}
            title="Importar Cardápio com IA"
            maxWidth={step === "review" ? "3xl" : "xl"}
        >
            <p className="text-sm text-brand-inactive-text dark:text-dark-body mb-4">
                {step === "upload"
                    ? "Envie fotos do seu cardápio ou tabela de preços para cadastrar produtos e complementos em lote."
                    : `Revise os ${products.length} itens encontrados pela IA antes de salvar no seu catálogo.`}
            </p>
            {step === "upload" ? (
                <div className="space-y-5">
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={handleFilesSelected}
                    />

                    <div
                        onClick={() => fileInputRef.current?.click()}
                        className="border-2 border-dashed border-brand-border dark:border-dark-border hover:border-brand-green rounded-xl p-6 text-center cursor-pointer transition-colors bg-gray-50/50 dark:bg-dark-surface/40"
                    >
                        <div className="w-11 h-11 rounded-full bg-brand-green/10 text-brand-green flex items-center justify-center mx-auto mb-3">
                            <UploadIcon size={22} />
                        </div>
                        <p className="text-sm font-semibold text-brand-dark dark:text-dark-heading">
                            Clique para selecionar fotos do cardápio
                        </p>
                        <p className="text-xs text-brand-inactive-text dark:text-dark-body mt-1">
                            Envie até {MAX_IMAGES} fotos nítidas (JPG, PNG ou WEBP). A IA identifica pratos, preços, descrições e complementos/adicionais.
                        </p>
                    </div>

                    {selectedImages.length > 0 && (
                        <div className="grid grid-cols-3 gap-3">
                            {selectedImages.map((img, idx) => (
                                <div key={`${img.name}-${idx}`} className="relative group rounded-lg overflow-hidden border border-brand-border dark:border-dark-border aspect-[3/4] bg-gray-100 dark:bg-dark-surface">
                                    <img src={img.preview} alt={img.name} className="w-full h-full object-cover" />
                                    <button
                                        type="button"
                                        onClick={() => removeImage(idx)}
                                        disabled={isAnalyzing}
                                        className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-brand-red transition-colors"
                                        title="Remover foto"
                                    >
                                        <TrashIcon size={14} />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}

                    <div className="flex items-center justify-end gap-3 pt-2">
                        <Button variant="outline" onClick={resetAndClose} disabled={isAnalyzing}>
                            Cancelar
                        </Button>
                        <Button
                            onClick={handleAnalyzeMenu}
                            disabled={selectedImages.length === 0 || isAnalyzing}
                            leftIcon={<StarIcon size={16} />}
                        >
                            {isAnalyzing ? "Lendo cardápio com IA..." : "Analisar cardápio com IA"}
                        </Button>
                    </div>
                </div>
            ) : (
                <div className="space-y-4">
                    {/* Opções globais */}
                    <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-gray-50 dark:bg-dark-surface/60 border border-brand-border/60 dark:border-dark-border">
                        <div className="flex flex-wrap items-center gap-4">
                            <label className="inline-flex items-center gap-2 text-xs font-medium text-brand-dark dark:text-dark-heading cursor-pointer">
                                <Checkbox
                                    checked={selectedProducts.length === products.length && products.length > 0}
                                    onChange={(checked) => toggleAll(checked)}
                                />
                                Selecionar todos ({selectedProducts.length}/{products.length})
                            </label>
                            <label className="inline-flex items-center gap-2 text-xs text-brand-inactive-text dark:text-dark-body cursor-pointer">
                                <Checkbox
                                    checked={publishInMarketplace}
                                    onChange={(checked) => setPublishInMarketplace(checked)}
                                />
                                Publicar na vitrine
                            </label>
                            <label className="inline-flex items-center gap-2 text-xs text-brand-inactive-text dark:text-dark-body cursor-pointer">
                                <Checkbox
                                    checked={allowSellWithoutStock}
                                    onChange={(checked) => setAllowSellWithoutStock(checked)}
                                />
                                Vender sem trava de estoque
                            </label>
                        </div>

                        {sharedAddonGroups.length > 0 && (
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={applySharedAddonsToSelected}
                                disabled={isImporting}
                            >
                                Aplicar {sharedAddonGroups.length} grupo(s) de adicionais a todos
                            </Button>
                        )}
                    </div>

                    {/* Lista editável */}
                    <div className="max-h-[420px] overflow-y-auto space-y-2.5 pr-1">
                        {products.map((item) => {
                            const isExpanded = Boolean(expandedProductIds[item._uid])
                            return (
                                <div
                                    key={item._uid}
                                    className={`rounded-xl border p-3 transition-colors ${
                                        item.selected
                                            ? "border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface"
                                            : "border-gray-100 dark:border-dark-border/40 bg-gray-50/50 dark:bg-dark-surface/20 opacity-60"
                                    }`}
                                >
                                    <div className="flex items-start gap-3">
                                        <div className="pt-2">
                                            <Checkbox
                                                checked={item.selected}
                                                onChange={(checked) => updateProduct(item._uid, { selected: checked })}
                                            />
                                        </div>
                                        <div className="flex-1 min-w-0 space-y-2">
                                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                                <div className="sm:col-span-8">
                                                    <Input
                                                        value={item.name}
                                                        onChange={(e) => updateProduct(item._uid, { name: e.target.value })}
                                                        placeholder="Nome do produto"
                                                        disabled={isImporting}
                                                    />
                                                </div>
                                                <div className="sm:col-span-4">
                                                    <Input
                                                        type="number"
                                                        step="0.01"
                                                        min="0"
                                                        value={item.price}
                                                        onChange={(e) =>
                                                            updateProduct(item._uid, {
                                                                price: Math.max(0, Number(e.target.value) || 0),
                                                            })
                                                        }
                                                        placeholder="Preço (R$)"
                                                        disabled={isImporting}
                                                    />
                                                </div>
                                            </div>
                                            <Input
                                                value={item.description}
                                                onChange={(e) => updateProduct(item._uid, { description: e.target.value })}
                                                placeholder="Ingredientes / descrição (opcional)"
                                                disabled={isImporting}
                                            />
                                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                                {item.section && (
                                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-gray-100 dark:bg-dark-border/60 text-brand-dark dark:text-dark-heading">
                                                        {item.section}
                                                    </span>
                                                )}
                                                {item.addon_groups.length > 0 && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setExpandedProductIds((prev) => ({
                                                                ...prev,
                                                                [item._uid]: !prev[item._uid],
                                                            }))
                                                        }
                                                        className="inline-flex items-center gap-1 text-xs font-semibold text-brand-green hover:underline"
                                                    >
                                                        {item.addon_groups.length} grupo(s) de complementos
                                                        <ChevronDownIcon
                                                            size={14}
                                                            className={`transition-transform ${isExpanded ? "rotate-180" : ""}`}
                                                        />
                                                    </button>
                                                )}
                                            </div>

                                            {isExpanded && item.addon_groups.length > 0 && (
                                                <div className="mt-2 pt-2 border-t border-gray-100 dark:border-dark-border space-y-2">
                                                    {item.addon_groups.map((grp) => (
                                                        <div
                                                            key={grp.id}
                                                            className="p-2.5 rounded-lg bg-gray-50 dark:bg-dark-background/50 text-xs space-y-1"
                                                        >
                                                            <div className="flex items-center justify-between gap-2">
                                                                <span className="font-semibold text-brand-dark dark:text-dark-heading">
                                                                    {grp.name}{" "}
                                                                    <span className="font-normal text-brand-inactive-text dark:text-dark-body">
                                                                        ({grp.required ? "obrigatório" : "opcional"} · máx {grp.max_quantity})
                                                                    </span>
                                                                </span>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => removeAddonGroupFromProduct(item._uid, grp.id)}
                                                                    className="text-brand-red hover:underline text-[11px]"
                                                                >
                                                                    Remover
                                                                </button>
                                                            </div>
                                                            <div className="flex flex-wrap gap-1.5">
                                                                {grp.options.map((opt) => (
                                                                    <span
                                                                        key={opt.id}
                                                                        className="px-2 py-0.5 rounded bg-white dark:bg-dark-surface border border-brand-border/60 dark:border-dark-border text-[11px]"
                                                                    >
                                                                        {opt.name}
                                                                        {opt.price > 0 ? ` (+${formatCurrency(opt.price)})` : ""}
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )
                        })}
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-2 border-t border-gray-100 dark:border-dark-border">
                        <Button
                            variant="outline"
                            onClick={() => setStep("upload")}
                            disabled={isImporting}
                        >
                            Voltar
                        </Button>
                        <div className="flex items-center gap-2">
                            <Button variant="outline" onClick={resetAndClose} disabled={isImporting}>
                                Cancelar
                            </Button>
                            <Button
                                onClick={handleConfirmImport}
                                disabled={selectedProducts.length === 0 || isImporting}
                                leftIcon={<CheckCircleIcon size={16} />}
                            >
                                {isImporting
                                    ? `Cadastrando ${importProgress.current}/${importProgress.total}...`
                                    : `Cadastrar ${selectedProducts.length} produto(s)`}
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </DefaultModal>
    )
}
