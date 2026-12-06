"use client"

import React, { useState, useEffect, useRef } from "react"
import { Button, Spinner, DefaultModal, IconPlaceholder, AlertModal, FormSection, ListItem } from "@/components/reusable"
import { UploadIcon, TrashIcon, FileIcon, XIcon, VideoIcon } from "@/lib/icons"
import { useToast } from "@/hooks/use-toast"
import { usePermissions } from "@/lib/permission-context"
import { hasMinimumPlan, getPlanImageAttachmentLimit } from "@/lib/subscription/plan-tier"
import { isGifFile } from "@/lib/security/file-validator"
import { usePlanUpgrade } from "@/components/erp/subscription/PlanUpgradeModal"
import { formatFileSize } from "@/components/erp/orders/OrderAttachmentsTab"
import ProductImagesSection from "@/components/erp/product/ProductImagesSection"
import ImageCropperModal from "@/components/ImageCropperModal"
import { dataUrlToFile } from "@/lib/utils/image-resize"
import { R2_PREFIXES, MIN_VIDEO_DURATION_SECONDS, MAX_VIDEO_DURATION_SECONDS } from "@/lib/r2/config"
import { validateVideoFile } from "@/lib/video/client"


// Import order actions
import {
    getOrderAttachmentsAction,
    getOrderAttachmentUrlAction,
    saveOrderAttachmentAction,
    deleteOrderAttachmentAction,
    getOrderPresignedUploadUrlAction
} from "@/app/actions/erp/orders"

// Import service order actions
import {
    getServiceOrderAttachmentsAction,
    getServiceOrderAttachmentUrlAction,
    saveAttachmentAction,
    deleteAttachmentAction,
    getPresignedUploadUrlAction
} from "@/app/actions/erp/service-orders"

// Import stock movement actions
import {
    getStockMovementAttachmentsAction,
    getStockMovementAttachmentUrlAction,
    saveStockMovementAttachmentAction,
    deleteStockMovementAttachmentAction,
    getStockMovementPresignedUploadUrlAction
} from "@/app/actions/erp/stock-movements"

// Import transaction actions
import {
    getTransactionAttachmentsAction,
    getTransactionAttachmentUrlAction,
    saveTransactionAttachmentAction,
    deleteTransactionAttachmentAction,
    getTransactionPresignedUploadUrlAction
} from "@/app/actions/erp/transactions"

// Import return actions
import {
    getReturnEvidenceAction,
    getReturnEvidenceUrlAction,
    saveReturnEvidenceAction,
    deleteReturnEvidenceAction,
    getReturnEvidencePresignedUploadUrlAction
} from "@/app/actions/erp/returns"

import { getR2ImageUrl } from "@/lib/utils/get-r2-image-url"

export type AttachmentEntityType = "order" | "service_order" | "stock_movement" | "transaction" | "return"

export interface StagedVideoFile {
    file: File
    duration: number
    previewUrl: string
}

interface GenericAttachmentsTabProps {
    entityId?: string
    partnerId: string
    entityType: AttachmentEntityType
    title?: string
    subtitle?: string
    isEditing?: boolean
    readOnly?: boolean
    isNew?: boolean
    allowVideos?: boolean
    stagedFiles?: File[]
    onStagedFilesChange?: (files: File[]) => void
    stagedImages?: (string | File)[]
    onStagedImagesChange?: (images: (string | File)[]) => void
    stagedVideos?: StagedVideoFile[]
    onStagedVideosChange?: (videos: StagedVideoFile[]) => void
    onMutation?: () => void
}

interface PendingFile {
    id: string
    file: File
    name: string
    size: number
    progress: number
    status: "pending" | "uploading" | "completed" | "failed"
    error?: string
}

const ACTIONS_MAP: Record<AttachmentEntityType, {
    fetch: (id: string, partnerId?: string) => Promise<{ success: boolean; data?: any[]; error?: string }>
    presigned: (partnerId: string, entityId: string, name: string, type: string, size: number) => Promise<any>
    save: (partnerId: string, entityId: string, key: string, name: string, type: string, size: number, hash: string) => Promise<any>
    delete: (partnerId: string, id: string, entityId: string) => Promise<any>
    url: (entityId: string, key: string, partnerId?: string) => Promise<{ success: boolean; downloadUrl?: string; error?: string }>
}> = {
    order: {
        fetch: getOrderAttachmentsAction,
        presigned: (pid, eid, name, type, size) => getOrderPresignedUploadUrlAction(pid, eid, name, type, size),
        save: (pid, eid, key, name, type, size, hash) => saveOrderAttachmentAction(pid, eid, key, name, type, size, hash),
        delete: deleteOrderAttachmentAction,
        url: getOrderAttachmentUrlAction
    },
    service_order: {
        fetch: getServiceOrderAttachmentsAction,
        presigned: (pid, eid, name, type, size) => getPresignedUploadUrlAction(pid, R2_PREFIXES.serviceOrderAttachments, name, type, size),
        save: (pid, eid, key, name, type, size, hash) => saveAttachmentAction(pid, eid, key, name, type, size, "normal", hash),
        delete: deleteAttachmentAction,
        url: (entityId, key, partnerId) => getServiceOrderAttachmentUrlAction(partnerId || "", entityId, key)
    },
    stock_movement: {
        fetch: getStockMovementAttachmentsAction,
        presigned: (pid, eid, name, type, size) => getStockMovementPresignedUploadUrlAction(pid, eid, name, type, size),
        save: (pid, eid, key, name, type, size, hash) => saveStockMovementAttachmentAction(pid, eid, key, name, type, size, hash),
        delete: deleteStockMovementAttachmentAction,
        url: getStockMovementAttachmentUrlAction
    },
    transaction: {
        fetch: getTransactionAttachmentsAction,
        presigned: (pid, eid, name, type, size) => getTransactionPresignedUploadUrlAction(pid, eid, name, type, size),
        save: (pid, eid, key, name, type, size, hash) => saveTransactionAttachmentAction(pid, eid, key, name, type, size, hash),
        delete: deleteTransactionAttachmentAction,
        url: getTransactionAttachmentUrlAction
    },
    return: {
        fetch: getReturnEvidenceAction,
        presigned: (pid, eid, name, type, size) => getReturnEvidencePresignedUploadUrlAction(pid, name, type, size),
        save: (pid, eid, key, name, type, size, hash) => saveReturnEvidenceAction(pid, eid, key, name, type, size, hash),
        delete: deleteReturnEvidenceAction,
        url: getReturnEvidenceUrlAction
    }
}

const isImageFile = (att: any) => {
    const type = String(att.file_type || att.file?.type || "").toLowerCase()
    const name = String(att.file_name || att.name || "").toLowerCase()
    return (
        type.startsWith("image/") ||
        /\.(jpg|jpeg|png|webp|gif|avif|bmp|svg)$/i.test(name)
    )
}

const isVideoFile = (att: any) => {
    const type = String(att.file_type || att.file?.type || "").toLowerCase()
    const name = String(att.file_name || att.name || "").toLowerCase()
    return (
        type.startsWith("video/") ||
        /\.(mp4|webm|mov)$/i.test(name)
    )
}

export function GenericAttachmentsTab({
    entityId,
    partnerId,
    entityType,
    title = "Anexos",
    subtitle = "Gerencie contratos, faturas, ordens ou comprovantes deste registro.",
    isEditing = true,
    readOnly = false,
    isNew: isNewProp,
    allowVideos: allowVideosProp,
    stagedFiles: externalStagedFiles,
    onStagedFilesChange,
    stagedImages: externalStagedImages,
    onStagedImagesChange,
    stagedVideos: externalStagedVideos,
    onStagedVideosChange,
    onMutation
}: GenericAttachmentsTabProps) {
    const isNewMode = isNewProp ?? (!entityId || entityId.startsWith("draft-"))
    const allowVideos = allowVideosProp ?? (entityType === "return")
    const canEdit = isEditing && !readOnly
    const { toast } = useToast()
    const { planSlug } = usePermissions()
    const { openPlanUpgrade } = usePlanUpgrade()
    const fileInputRef = useRef<HTMLInputElement>(null)
    const videoInputRef = useRef<HTMLInputElement>(null)
    const dropZoneRef = useRef<HTMLDivElement>(null)

    const [attachments, setAttachments] = useState<any[]>([])
    const [imageUrlMap, setImageUrlMap] = useState<Record<string, string>>({})
    const [videoUrlMap, setVideoUrlMap] = useState<Record<string, string>>({})
    const [loading, setLoading] = useState(false)
    const [isValidatingVideo, setIsValidatingVideo] = useState(false)
    const [isModalOpen, setIsModalOpen] = useState(false)
    const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([])

    // Image Cropper States
    const [showCropper, setShowCropper] = useState(false)
    const [imageForCrop, setImageForCrop] = useState<File | null>(null)
    const [pendingImageFiles, setPendingImageFiles] = useState<File[]>([])

    // Local staged states when not controlled by parent
    const [internalStagedFiles, setInternalStagedFiles] = useState<File[]>([])
    const [internalStagedImages, setInternalStagedImages] = useState<(string | File)[]>([])
    const [internalStagedVideos, setInternalStagedVideos] = useState<StagedVideoFile[]>([])

    const currentStagedFiles = externalStagedFiles !== undefined ? externalStagedFiles : internalStagedFiles
    const updateStagedFiles = (newFiles: File[]) => {
        if (onStagedFilesChange) {
            onStagedFilesChange(newFiles)
        } else {
            setInternalStagedFiles(newFiles)
        }
    }

    const currentStagedImages = externalStagedImages !== undefined ? externalStagedImages : internalStagedImages
    const updateStagedImages = (newImages: (string | File)[]) => {
        if (onStagedImagesChange) {
            onStagedImagesChange(newImages)
        } else {
            setInternalStagedImages(newImages)
        }
    }

    const currentStagedVideos = externalStagedVideos !== undefined ? externalStagedVideos : internalStagedVideos
    const updateStagedVideos = (newVideos: StagedVideoFile[]) => {
        if (onStagedVideosChange) {
            onStagedVideosChange(newVideos)
        } else {
            setInternalStagedVideos(newVideos)
        }
    }

    const [deleteModalOpen, setDeleteModalOpen] = useState(false)
    const [deletingId, setDeletingId] = useState<string | null>(null)

    const actions = ACTIONS_MAP[entityType]
    const advancedEnabled = hasMinimumPlan(planSlug, "crescer")
    const planLimit = planSlug === "crescer" ? 5 : planSlug === "escalar" ? 15 : 0
    const imagePlanLimit = getPlanImageAttachmentLimit(planSlug)

    const loadAttachments = async () => {
        if (!entityId || isNewMode) {
            setAttachments([])
            setImageUrlMap({})
            setVideoUrlMap({})
            return
        }
        setLoading(true)
        try {
            const res = await actions.fetch(entityId, partnerId)
            if (res.success && res.data) {
                setAttachments(res.data)

                // Imagens e vídeos ficam em buckets privados: resolve URL assinada para exibir.
                const imageRows = res.data.filter(isImageFile)
                const videoRows = res.data.filter(isVideoFile)
                if (imageRows.length > 0) {
                    const entries = await Promise.all(
                        imageRows.map(async (att: any) => {
                            if (!att?.file_key) return [att?.id, ""] as const
                            try {
                                const urlRes = await actions.url(entityId, att.file_key, partnerId)
                                return [att.id, urlRes.success ? (urlRes.downloadUrl || "") : ""] as const
                            } catch {
                                return [att.id, ""] as const
                            }
                        }),
                    )
                    setImageUrlMap(Object.fromEntries(entries.filter(([, url]) => Boolean(url))))
                } else {
                    setImageUrlMap({})
                }

                if (videoRows.length > 0) {
                    const videoEntries = await Promise.all(
                        videoRows.map(async (att: any) => {
                            if (!att?.file_key) return [att?.id, ""] as const
                            try {
                                const urlRes = await actions.url(entityId, att.file_key, partnerId)
                                return [att.id, urlRes.success ? (urlRes.downloadUrl || "") : ""] as const
                            } catch {
                                return [att.id, ""] as const
                            }
                        }),
                    )
                    setVideoUrlMap(Object.fromEntries(videoEntries.filter(([, url]) => Boolean(url))))
                } else {
                    setVideoUrlMap({})
                }
            } else {
                toast({ description: `Erro ao carregar anexos de ${entityType}.` })
            }
        } catch (err) {
            console.error(err)
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        loadAttachments()
    }, [entityId, entityType, isNewMode])

    const handleDownloadDoc = async (fileKey: string) => {
        if (!entityId || isNewMode) return
        try {
            const res = await actions.url(entityId, fileKey, partnerId)
            if (res.success && res.downloadUrl) {
                window.open(res.downloadUrl, "_blank")
            } else {
                toast({ description: res.error || "Erro ao obter arquivo." })
            }
        } catch (err) {
            toast({ description: "Erro ao abrir documento." })
        }
    }

    const requestDeleteDoc = (id: string) => {
        if (!canEdit) return
        setDeletingId(id)
        setDeleteModalOpen(true)
    }

    const confirmDeleteDoc = async () => {
        if (!deletingId || !canEdit) return

        // Check if deleting a staged video
        if (deletingId.startsWith("staged-video-")) {
            const indexStr = deletingId.replace("staged-video-", "")
            const index = parseInt(indexStr, 10)
            if (!isNaN(index)) {
                const target = currentStagedVideos[index]
                if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl)
                const nextVideos = currentStagedVideos.filter((_, i) => i !== index)
                updateStagedVideos(nextVideos)
                toast({ description: "Vídeo pendente removido." })
            }
            setDeleteModalOpen(false)
            setDeletingId(null)
            return
        }

        // Check if deleting a staged file
        if (deletingId.startsWith("staged-doc-")) {
            const indexStr = deletingId.replace("staged-doc-", "")
            const index = parseInt(indexStr, 10)
            if (!isNaN(index)) {
                const nextDocs = currentStagedFiles.filter((_, i) => i !== index)
                updateStagedFiles(nextDocs)
                toast({ description: "Anexo pendente removido." })
            }
            setDeleteModalOpen(false)
            setDeletingId(null)
            return
        }

        if (!entityId) return

        try {
            const res = await actions.delete(partnerId, deletingId, entityId)
            if (res.success) {
                toast({ description: "Anexo removido com sucesso." })
                loadAttachments()
                onMutation?.()
            } else {
                toast({ description: res.error || "Erro ao remover anexo." })
            }
        } catch (err) {
            toast({ description: "Erro ao excluir anexo." })
        } finally {
            setDeleteModalOpen(false)
            setDeletingId(null)
        }
    }

    const handleUploadClick = () => {
        if (!canEdit) return
        if (!advancedEnabled) {
            openPlanUpgrade("crescer")
            return
        }
        setPendingFiles([])
        setIsModalOpen(true)
    }

    const addFilesToPending = (files: FileList | File[]) => {
        const totalCurrent = (attachments.filter(att => !isImageFile(att))).length + currentStagedFiles.length
        const totalPending = pendingFiles.length
        const newFilesList: PendingFile[] = []

        const allowedDocExts = [".pdf", ".doc", ".docx", ".xls", ".xlsx", ".csv", ".txt", ".odt", ".ppt", ".pptx", ".zip", ".rar"]

        for (let i = 0; i < files.length; i++) {
            const file = files[i]

            if (isGifFile(file)) {
                toast({ description: "Arquivos GIF não são permitidos no sistema." })
                continue
            }

            const isImg = file.type.startsWith("image/") || /\.(jpg|jpeg|png|webp|gif|avif|bmp|svg)$/i.test(file.name)
            if (isImg) {
                toast({ description: `Arquivos de imagem não são permitidos na seção de Anexos. Para enviar imagens, utilize a seção de Imagens abaixo.` })
                continue
            }

            const ext = file.name.substring(file.name.lastIndexOf(".")).toLowerCase()
            if (!allowedDocExts.includes(ext)) {
                toast({ description: `Tipo de arquivo não permitido: ${file.name}. Envie apenas documentos (PDF, Word, Excel, CSV, Zip, etc.).` })
                continue
            }

            const maxSize = 10 * 1024 * 1024
            if (file.size > maxSize) {
                toast({ description: `Arquivo muito grande (${formatFileSize(file.size)}). Máximo: 10MB.` })
                continue
            }

            if (totalCurrent + totalPending + newFilesList.length >= planLimit) {
                toast({ description: `Você atingiu o limite de ${planLimit} anexos para o seu plano.` })
                break
            }

            newFilesList.push({
                id: `pending-${Date.now()}-${Math.random()}`,
                file,
                name: file.name,
                size: file.size,
                progress: 0,
                status: "pending"
            })
        }

        if (newFilesList.length > 0) {
            setPendingFiles((prev) => [...prev, ...newFilesList])
        }
    }

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files) {
            addFilesToPending(e.target.files)
        }
        if (fileInputRef.current) fileInputRef.current.value = ""
    }

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault()
    }

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault()
        if (e.dataTransfer.files) {
            addFilesToPending(e.dataTransfer.files)
        }
    }

    const handleRemovePending = (id: string) => {
        setPendingFiles((prev) => prev.filter((f) => f.id !== id))
    }

    const handleSaveUploads = async () => {
        if (pendingFiles.length === 0) return

        const newFiles = pendingFiles.map(pf => pf.file)
        updateStagedFiles([...currentStagedFiles, ...newFiles])
        toast({ description: `${newFiles.length} documento(s) adicionado(s). Eles serão salvos ao guardar o registro.` })
        setIsModalOpen(false)
        setPendingFiles([])
    }

    // Image, Video & Document section handling
    const dbImageAttachments = (attachments || []).filter(isImageFile)
    const dbVideoAttachments = (attachments || []).filter(isVideoFile)
    const dbDocAttachments = (attachments || []).filter((att) => !isImageFile(att) && !isVideoFile(att))

    const handleVideoInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!canEdit || !allowVideos) return
        const files = e.target.files
        if (!files || files.length === 0) return

        const selected = Array.from(files)
        if (videoInputRef.current) videoInputRef.current.value = ""

        const maxVideos = Math.max(1, planLimit || 5)
        const currentTotalVideos = dbVideoAttachments.length + currentStagedVideos.length
        const remaining = Math.max(0, maxVideos - currentTotalVideos)
        if (remaining <= 0) {
            toast({ description: `Você atingiu o limite de ${maxVideos} vídeo(s) para o seu plano.` })
            return
        }

        setIsValidatingVideo(true)
        try {
            const validated: StagedVideoFile[] = []
            for (const file of selected.slice(0, remaining)) {
                try {
                    const { duration } = await validateVideoFile(file)
                    validated.push({
                        file,
                        duration,
                        previewUrl: URL.createObjectURL(file),
                    })
                } catch (err: any) {
                    toast({
                        description: err?.message || `O vídeo "${file.name}" deve ter entre ${MIN_VIDEO_DURATION_SECONDS} e ${MAX_VIDEO_DURATION_SECONDS} segundos.`,
                    })
                }
            }
            if (validated.length > 0) {
                updateStagedVideos([...currentStagedVideos, ...validated])
                toast({ description: `${validated.length} vídeo(s) adicionado(s). Eles serão enviados ao salvar o registro.` })
            }
        } finally {
            setIsValidatingVideo(false)
        }
    }

    const allImages: (string | File)[] = [
        ...dbImageAttachments.map(att => imageUrlMap[att.id] || att.file_key),
        ...currentStagedImages
    ]

    const handleImageSectionUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!canEdit) return
        const files = e.target.files
        if (!files || files.length === 0) return

        const fileArr = Array.from(files)
        const hasGif = fileArr.some(f => isGifFile(f))
        if (hasGif) {
            toast({ description: "Arquivos GIF não são permitidos no sistema." })
        }

        let newFiles = fileArr.filter(f => f.type.startsWith("image/") && !isGifFile(f))
        if (newFiles.length === 0) {
            if (!hasGif) toast({ description: "Selecione apenas arquivos de imagem." })
            return
        }

        const currentImageCount = allImages.length
        if (currentImageCount + newFiles.length > imagePlanLimit) {
            toast({ description: `Você atingiu o limite de ${imagePlanLimit} imagem(ns) para o seu plano.` })
            const allowedCount = imagePlanLimit - currentImageCount
            if (allowedCount <= 0) return
            newFiles = newFiles.slice(0, allowedCount)
        }

        setImageForCrop(newFiles[0])
        setPendingImageFiles(newFiles.slice(1))
        setShowCropper(true)
    }

    const processCroppedImage = async (croppedFile: File) => {
        updateStagedImages([...currentStagedImages, croppedFile])
        toast({ description: "Imagem adicionada aos anexos pendentes." })
    }

    const handleCropComplete = async (croppedDataUrl: string) => {
        try {
            const croppedFile = dataUrlToFile(croppedDataUrl, "attachment")
            await processCroppedImage(croppedFile)
        } catch (err) {
            toast({ description: "Erro ao recortar imagem." })
        }

        if (pendingImageFiles.length > 0) {
            const nextFile = pendingImageFiles[0]
            setPendingImageFiles(prev => prev.slice(1))
            setImageForCrop(nextFile)
        } else {
            setShowCropper(false)
            setImageForCrop(null)
        }
    }

    const handleRemoveImageFromSection = async (index: number) => {
        if (!canEdit) return

        const dbImgCount = dbImageAttachments.length
        if (index < dbImgCount) {
            // It's a DB image
            const target = dbImageAttachments[index]
            if (target && entityId) {
                try {
                    const res = await actions.delete(partnerId, target.id, entityId)
                    if (res.success) {
                        toast({ description: "Imagem removida com sucesso." })
                        loadAttachments()
                        onMutation?.()
                    } else {
                        toast({ description: res.error || "Erro ao remover imagem." })
                    }
                } catch (err) {
                    toast({ description: "Erro ao remover imagem." })
                }
            }
        } else {
            // It's a staged image
            const stagedIndex = index - dbImgCount
            const nextStaged = currentStagedImages.filter((_, idx) => idx !== stagedIndex)
            updateStagedImages(nextStaged)
            toast({ description: "Imagem pendente removida." })
        }
    }

    if (!advancedEnabled) {
        return (
            <div className="flex flex-col items-center justify-center text-center min-h-[400px] px-4">
                <IconPlaceholder
                    placeholderType="image"
                    imageSrc="/images/mascots/PlanoVender.png"
                    imageAlt="Recurso bloqueado"
                    title="Anexos"
                    subtitle="Adição de anexos disponível nos planos Crescer e Escalar."
                    itemButton={{
                        text: "Fazer upgrade",
                        action: () => openPlanUpgrade("crescer")
                    }}
                />
            </div>
        )
    }

    return (
        <div className="space-y-8">
            {loading ? (
                <div className="flex justify-center py-8">
                    <Spinner className="w-8 h-8 text-brand-primary animate-spin" />
                </div>
            ) : (
                <>
                    {/* Seção 1: Imagens usando ProductImagesSection */}
                    {(canEdit || allImages.length > 0) && (
                        <FormSection title="Imagens">
                            <ProductImagesSection
                                images={allImages}
                                onImageUpload={handleImageSectionUpload}
                                onRemoveImage={handleRemoveImageFromSection}
                                onSetPrimaryImage={() => { }}
                                isEditing={canEdit}
                                isSaving={false}
                            />
                        </FormSection>
                    )}

                    {/* Seção 1.5: Vídeos (apenas quando habilitado, ex.: evidências de devolução) */}
                    {allowVideos && (canEdit || dbVideoAttachments.length > 0 || currentStagedVideos.length > 0) && (
                        <FormSection
                            title="Vídeos"
                            description={`MP4, WebM ou MOV • Mínimo ${MIN_VIDEO_DURATION_SECONDS}s, máximo ${MAX_VIDEO_DURATION_SECONDS}s (até 100MB).`}
                        >
                            <input
                                ref={videoInputRef}
                                type="file"
                                accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                                multiple
                                onChange={handleVideoInputChange}
                                disabled={!canEdit || isValidatingVideo}
                                className="hidden"
                            />
                            {dbVideoAttachments.length === 0 && currentStagedVideos.length === 0 ? (
                                canEdit && (
                                    <div className="flex flex-col items-center justify-center text-center py-8">
                                        <IconPlaceholder
                                            icon={VideoIcon}
                                            title="Nenhum vídeo adicionado"
                                            subtitle={`Adicione vídeos em MP4, WebM ou MOV de ${MIN_VIDEO_DURATION_SECONDS} a ${MAX_VIDEO_DURATION_SECONDS} segundos.`}
                                            itemButton={{
                                                text: isValidatingVideo ? "Validando vídeo..." : "Adicionar Vídeo",
                                                action: () => videoInputRef.current?.click(),
                                                variant: "outline",
                                            }}
                                        />
                                    </div>
                                )
                            ) : (
                                <div className="space-y-4">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        {dbVideoAttachments.map((att) => (
                                            <div
                                                key={att.id}
                                                className="rounded-xl overflow-hidden border border-brand-border dark:border-dark-border bg-brand-gray/20 dark:bg-dark-border/20"
                                            >
                                                {videoUrlMap[att.id] ? (
                                                    <video
                                                        src={videoUrlMap[att.id]}
                                                        controls
                                                        playsInline
                                                        preload="metadata"
                                                        className="w-full h-44 object-cover bg-black"
                                                    />
                                                ) : (
                                                    <div className="w-full h-44 flex items-center justify-center bg-black/80 text-white/70 text-xs">
                                                        Carregando vídeo...
                                                    </div>
                                                )}
                                                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                                                    <div className="min-w-0">
                                                        <p className="text-xs font-medium text-brand-dark dark:text-dark-heading truncate">
                                                            {att.file_name || "Vídeo"}
                                                        </p>
                                                        <p className="text-[11px] text-brand-inactive-text dark:text-dark-body">
                                                            {formatFileSize(att.file_size)}
                                                        </p>
                                                    </div>
                                                    {canEdit && (
                                                        <Button
                                                            type="button"
                                                            variant="ghostred"
                                                            size="icon"
                                                            onClick={() => requestDeleteDoc(att.id)}
                                                            title="Remover vídeo"
                                                        >
                                                            <TrashIcon className="w-4 h-4" />
                                                        </Button>
                                                    )}
                                                </div>
                                            </div>
                                        ))}

                                        {currentStagedVideos.map((vid, index) => (
                                            <div
                                                key={`staged-video-${index}`}
                                                className="rounded-xl overflow-hidden border border-brand-border dark:border-dark-border bg-brand-gray/20 dark:bg-dark-border/20"
                                            >
                                                <video
                                                    src={vid.previewUrl}
                                                    controls
                                                    playsInline
                                                    preload="metadata"
                                                    className="w-full h-44 object-cover bg-black"
                                                />
                                                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                                                    <div className="min-w-0">
                                                        <p className="text-xs font-medium text-brand-dark dark:text-dark-heading truncate">
                                                            {vid.file.name}
                                                        </p>
                                                        <p className="text-[11px] text-brand-inactive-text dark:text-dark-body">
                                                            {Math.round(vid.duration)}s • {formatFileSize(vid.file.size)} • Pendente de envio
                                                        </p>
                                                    </div>
                                                    {canEdit && (
                                                        <Button
                                                            type="button"
                                                            variant="ghostred"
                                                            size="icon"
                                                            onClick={() => requestDeleteDoc(`staged-video-${index}`)}
                                                            title="Remover vídeo pendente"
                                                        >
                                                            <TrashIcon className="w-4 h-4" />
                                                        </Button>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                    {canEdit && (
                                        <div className="flex justify-end pt-2">
                                            <Button
                                                type="button"
                                                variant="link"
                                                disabled={isValidatingVideo}
                                                onClick={() => videoInputRef.current?.click()}
                                                className="text-xs gap-1.5"
                                            >
                                                <VideoIcon className="w-4 h-4" />
                                                {isValidatingVideo ? "Validando..." : "Adicionar Vídeo"}
                                            </Button>
                                        </div>
                                    )}
                                </div>
                            )}
                        </FormSection>
                    )}

                    {/* Seção 2: Anexos (Documentos) */}
                    {(canEdit || dbDocAttachments.length > 0 || currentStagedFiles.length > 0) && (
                        <FormSection title="Anexos" description="Documentos em PDF, Word, Excel, CSV, Zip, etc.">
                            {dbDocAttachments.length === 0 && currentStagedFiles.length === 0 ? (
                                canEdit && (
                                    <div className="flex flex-col items-center justify-center text-center py-8">
                                        <IconPlaceholder
                                            icon={FileIcon}
                                            title="Nenhum documento adicionado"
                                            subtitle="Adicione documentos em PDF, Word, Excel, CSV, Zip, etc."
                                            itemButton={{
                                                text: "Adicionar Documento",
                                                action: handleUploadClick,
                                                variant: "outline",
                                            }}
                                        />
                                    </div>
                                )
                            ) : (
                                <div className="space-y-4">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                                        {/* Documentos salvos no banco */}
                                        {dbDocAttachments.map((att) => (
                                            <ListItem
                                                key={att.id}
                                                icon={FileIcon}
                                                title={att.file_name || "Anexo"}
                                                description={formatFileSize(att.file_size)}
                                                onClick={() => handleDownloadDoc(att.file_key)}
                                                className="p-3.5"
                                                right={
                                                    canEdit ? (
                                                        <Button
                                                            type="button"
                                                            variant="ghostred"
                                                            size="icon"
                                                            onClick={(e) => {
                                                                e.stopPropagation()
                                                                requestDeleteDoc(att.id)
                                                            }}
                                                            title="Remover anexo"
                                                        >
                                                            <TrashIcon className="w-4 h-4" />
                                                        </Button>
                                                    ) : undefined
                                                }
                                            />
                                        ))}

                                        {/* Documentos staged/pendentes de envio */}
                                        {currentStagedFiles.map((stagedFile, index) => (
                                            <ListItem
                                                key={`staged-doc-${index}`}
                                                icon={FileIcon}
                                                title={stagedFile.name}
                                                description={`${formatFileSize(stagedFile.size)} • Pendente de envio`}
                                                className="p-3.5"
                                                right={
                                                    canEdit ? (
                                                        <Button
                                                            type="button"
                                                            variant="ghostred"
                                                            size="icon"
                                                            onClick={(e) => {
                                                                e.stopPropagation()
                                                                requestDeleteDoc(`staged-doc-${index}`)
                                                            }}
                                                            title="Remover anexo pendente"
                                                        >
                                                            <TrashIcon className="w-4 h-4" />
                                                        </Button>
                                                    ) : undefined
                                                }
                                            />
                                        ))}
                                    </div>
                                    {canEdit && (
                                        <div className="flex justify-end pt-2">
                                            <Button
                                                type="button"
                                                variant="link"
                                                onClick={handleUploadClick}
                                                className="text-xs gap-1.5"
                                            >
                                                <UploadIcon className="w-4 h-4" />
                                                Adicionar Documento
                                            </Button>
                                        </div>
                                    )}
                                </div>
                            )}
                        </FormSection>
                    )}

                    {!canEdit && dbDocAttachments.length === 0 && currentStagedFiles.length === 0 && allImages.length === 0 && dbVideoAttachments.length === 0 && currentStagedVideos.length === 0 && (
                        <div className="flex flex-col items-center justify-center text-center py-8">
                            <IconPlaceholder
                                icon={FileIcon}
                                title="Nenhum anexo ou imagem"
                                subtitle="Não foram encontrados anexos para este registro."
                            />
                        </div>
                    )}
                </>
            )}

            {/* Modal de upload de documentos */}
            {isModalOpen && (
                <DefaultModal
                    isOpen={isModalOpen}
                    onClose={() => setIsModalOpen(false)}
                    title="Adicionar Documentos"
                    maxWidth="md"
                >
                    <div className="space-y-6">
                        <p className="text-sm text-brand-inactive-text dark:text-dark-body">
                            Selecione os documentos desejados (PDF, Word, Excel, CSV, Zip, etc.). Eles serão salvos ao guardar o registro. Limite: máximo de {planLimit} anexos.
                        </p>

                        <div
                            ref={dropZoneRef}
                            onDragOver={handleDragOver}
                            onDrop={handleDrop}
                            onClick={() => fileInputRef.current?.click()}
                            className="border-2 border-dashed border-brand-border dark:border-dark-border hover:border-brand-primary dark:hover:border-brand-primary rounded-2xl p-8 flex flex-col items-center justify-center cursor-pointer bg-brand-gray/30 dark:bg-dark-border/10 hover:bg-brand-gray/50 transition-colors"
                        >
                            <input
                                type="file"
                                ref={fileInputRef}
                                onChange={handleFileChange}
                                className="hidden"
                                multiple
                                accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.odt,.ppt,.pptx,.zip,.rar,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,text/plain,application/zip,application/x-rar-compressed"
                            />

                            <IconPlaceholder icon={UploadIcon} title="Upload de Documentos" subtitle="Selecione os documentos desejados (PDF, Word, Excel, CSV, Zip, etc). Max 10MB cada" />
                        </div>

                        {pendingFiles.length > 0 && (
                            <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
                                {pendingFiles.map((pf) => (
                                    <ListItem
                                        key={pf.id}
                                        icon={FileIcon}
                                        title={pf.name}
                                        description={formatFileSize(pf.size)}
                                        className="p-3.5"
                                        right={
                                            <Button
                                                type="button"
                                                variant="ghostred"
                                                size="icon"
                                                onClick={(e) => {
                                                    e.stopPropagation()
                                                    handleRemovePending(pf.id)
                                                }}
                                                title="Remover"
                                            >
                                                <XIcon className="w-4 h-4" />
                                            </Button>
                                        }
                                    />
                                ))}
                            </div>
                        )}

                        <div className="flex justify-end gap-3 pt-4 border-t border-brand-border dark:border-dark-border">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setIsModalOpen(false)}
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="button"
                                disabled={pendingFiles.length === 0}
                                onClick={handleSaveUploads}
                                className="flex items-center gap-2"
                            >
                                <span>Adicionar</span>
                            </Button>
                        </div>
                    </div>
                </DefaultModal>
            )}

            {deleteModalOpen && (
                <AlertModal
                    isOpen={deleteModalOpen}
                    onClose={() => setDeleteModalOpen(false)}
                    onConfirm={confirmDeleteDoc}
                    title="Excluir Anexo"
                    description="Tem certeza que deseja excluir este anexo? Esta ação não pode ser desfeita."
                    confirmText="Confirmar Exclusão"
                    cancelText="Cancelar"
                    variant="danger"
                />
            )}

            {showCropper && imageForCrop && (
                <ImageCropperModal
                    isOpen={showCropper}
                    onClose={() => {
                        setShowCropper(false)
                        setImageForCrop(null)
                        setPendingImageFiles([])
                    }}
                    imageFile={imageForCrop}
                    onCropComplete={handleCropComplete}
                />
            )}
        </div>
    )
}

