"use client"

import { useState, useMemo, useEffect } from "react"
import { StarIcon, XIcon, FlagIcon } from "@/lib/icons"
import { DefaultModal } from "@/components/reusable"
import { UserProfileImage } from "@/lib/utils/UserProfileImage"
import { anonymizeName } from "@/lib/utils/avatar"
import Pagination from "@/components/reusable/Pagination"
import { getPrimaryProductDisplayImage } from "@/lib/utils/product-display-images"
import { formatQuantityWithUnit } from "@/lib/utils/formatters"
import { ReportModal } from "./ReportModal"
import { FormDropdown } from "@/components/reusable"

interface ReviewItem {
    id: string
    rating: number
    comment?: string | null
    created_at: string
    profiles?: {
        full_name?: string | null
        avatar_url?: string | null
    } | null
    products?: { name: string; images?: string[] | null; unit?: string | null } | null
    services?: { name: string; images?: string[] | null; unit?: string | null } | null
    product_name?: string | null
    service_name?: string | null
    quantity?: number | null
    variant_name?: string | null
    variant_options?: any
    unit?: string | null
    itemUrl?: string | null
}

interface AllReviewsModalProps {
    isOpen: boolean
    onClose: () => void
    reviews: ReviewItem[]
    title?: string
    showItemInfo?: boolean
}

type SortOption = "recentes" | "maior_nota" | "menor_nota" | "relevancia"
type RatingFilter = "todas" | "5" | "4" | "3" | "2" | "1"

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
    { value: "recentes", label: "Mais recentes" },
    { value: "maior_nota", label: "Maior nota" },
    { value: "menor_nota", label: "Menor nota" },
    { value: "relevancia", label: "Mais relevantes" },
]

const RATING_FILTERS: { value: RatingFilter; label: string }[] = [
    { value: "todas", label: "Todas" },
    { value: "5", label: "5 ⭐" },
    { value: "4", label: "4 ⭐" },
    { value: "3", label: "3 ⭐" },
    { value: "2", label: "2 ⭐" },
    { value: "1", label: "1 ⭐" },
]

const REVIEWS_PER_PAGE = 8

function StarRow({ rating, size = 14 }: { rating: number; size?: number }) {
    return (
        <div className="flex gap-0.5">
            {[...Array(5)].map((_, i) => (
                <StarIcon key={i} size={size} strokeWidth={0}
                    className={i < Math.round(rating) ? "text-brand-green fill-brand-green" : "text-gray-300 fill-gray-300"} />
            ))}
        </div>
    )
}

function formatReviewDate(dateStr: string) {
    try {
        return new Date(dateStr).toLocaleDateString("pt-BR")
    } catch {
        return dateStr
    }
}

const formatQty = (qty: number, unit?: string | null) => {
    return formatQuantityWithUnit(qty, unit);
};

function getVariantLabel(v: any): string | null {
    if (typeof v === "string" && v.trim()) return v.trim()
    if (typeof v === "object" && v !== null) {
        const opts = v.variant_options || v
        const parts: string[] = []
        Object.entries(opts).forEach(([k, val]) => {
            if (k !== "image" && val) parts.push(`${k}: ${val}`)
        })
        if (parts.length > 0) return parts.join(", ")
    }
    return null
}

export function AllReviewsModal({
    isOpen,
    onClose,
    reviews,
    title = "Todas as avaliações",
    showItemInfo = false,
}: AllReviewsModalProps) {
    const [currentPage, setCurrentPage] = useState(1)
    const [sortBy, setSortBy] = useState<SortOption>("recentes")
    const [ratingFilter, setRatingFilter] = useState<RatingFilter>("todas")
    const [reportTarget, setReportTarget] = useState<{ id: string; name: string } | null>(null)

    // Reset page when filters/sort change
    useEffect(() => {
        setCurrentPage(1)
    }, [sortBy, ratingFilter])

    const filteredAndSortedReviews = useMemo(() => {
        let result = [...reviews]

        // Apply rating filter
        if (ratingFilter !== "todas") {
            result = result.filter(r => r.rating === parseInt(ratingFilter))
        }

        // Apply sorting
        switch (sortBy) {
            case "recentes":
                result.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
                break
            case "maior_nota":
                result.sort((a, b) => b.rating - a.rating || new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
                break
            case "menor_nota":
                result.sort((a, b) => a.rating - b.rating || new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
                break
            case "relevancia":
            default:
                // Relevância: prioriza avaliações com comentário e mais recentes
                result.sort((a, b) => {
                    const aHasComment = !!a.comment?.trim()
                    const bHasComment = !!b.comment?.trim()
                    if (aHasComment !== bHasComment) return bHasComment ? 1 : -1
                    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
                })
                break
        }

        return result
    }, [reviews, sortBy, ratingFilter])

    const totalPages = Math.max(1, Math.ceil(filteredAndSortedReviews.length / REVIEWS_PER_PAGE))

    const displayedReviews = useMemo(() => {
        const start = (currentPage - 1) * REVIEWS_PER_PAGE
        return filteredAndSortedReviews.slice(start, start + REVIEWS_PER_PAGE)
    }, [filteredAndSortedReviews, currentPage])

    // Options for FormDropdown
    const sortOptions = SORT_OPTIONS.map(o => ({ value: o.value, label: o.label }))
    const filterOptions = RATING_FILTERS.map(o =>
        o.value === "todas"
            ? { value: o.value, label: "Todas" }
            : {
                value: o.value,
                label: (
                    <span className="flex items-center gap-1.5">
                        <span>{o.value}</span>
                        <StarIcon size={13} className="text-brand-green fill-brand-green" strokeWidth={0} />
                    </span>
                ),
            }
    )

    return (
        <>
            <DefaultModal
                isOpen={isOpen}
                onClose={onClose}
                title={title}
                description={`${filteredAndSortedReviews.length} ${filteredAndSortedReviews.length === 1 ? "avaliação" : "avaliações"}`}
                maxWidth="lg"
                className="max-h-[90vh]"
                hideHeader
                contentClassName="p-0 overflow-hidden"
            >
                <div className="flex flex-col h-full">
                    {/* Header: title row + sort/filter row - OUTSIDE scrollable area */}
                    <div className="shrink-0 px-6 pt-4 pb-3 border-b border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface">
                        {/* Title row: title + count + close */}
                        <div className="flex items-start justify-between gap-3">
                            <div className="flex items-baseline gap-2 min-w-0">
                                <h3 className="text-xl font-bold text-brand-dark dark:text-dark-heading truncate">{title}</h3>
                                <span className="text-sm text-brand-inactive-text dark:text-dark-body shrink-0">
                                    {filteredAndSortedReviews.length} {filteredAndSortedReviews.length === 1 ? "avaliação" : "avaliações"}
                                </span>
                            </div>
                            <button
                                onClick={onClose}
                                className="w-10 h-10 flex items-center justify-center rounded-lg text-brand-inactive-text dark:text-dark-body hover:bg-brand-gray dark:hover:bg-dark-border/30 transition-colors shrink-0 -mt-1 -mr-1"
                                aria-label="Fechar"
                            >
                                <XIcon size={20} />
                            </button>
                        </div>

                        {/* Sort and Filter dropdowns - below the title, each half width */}
                        <div className="flex flex-col sm:flex-row gap-3 mt-3">
                            <FormDropdown
                                label="Ordenar"
                                options={sortOptions}
                                value={sortBy}
                                setValue={(v: string) => setSortBy(v as SortOption)}
                                placeholder="Ordenar"
                                className="flex-1"
                            />
                            <FormDropdown
                                label="Filtrar"
                                options={filterOptions}
                                value={ratingFilter}
                                setValue={(v: string) => setRatingFilter(v as RatingFilter)}
                                placeholder="Filtrar"
                                className="flex-1"
                            />
                        </div>
                    </div>

                    {/* Reviews List - scrollable content */}
                    <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 space-y-6 pr-2 custom-scrollbar">
                        {filteredAndSortedReviews.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-12 text-center">
                                <div className="w-16 h-16 bg-brand-gray/50 dark:bg-dark-border/30 rounded-full flex items-center justify-center mb-4">
                                    <StarIcon size={32} className="text-brand-inactive-text dark:text-dark-body fill-gray-300" strokeWidth={0} />
                                </div>
                                <h3 className="text-lg font-semibold text-brand-dark dark:text-dark-heading mb-1">
                                    {ratingFilter !== "todas" ? "Nenhuma avaliação com este filtro" : "Nenhuma avaliação encontrada"}
                                </h3>
                                <p className="text-brand-inactive-text dark:text-dark-body text-sm">
                                    {ratingFilter !== "todas"
                                        ? "Tente alterar o filtro de nota ou remova o filtro para ver todas as avaliações."
                                        : "Seja o primeiro a avaliar este item!"}
                                </p>
                            </div>
                        ) : (
                            <>
                                {displayedReviews.map((rev) => {
                                    const itemName = rev.products?.name || rev.services?.name || rev.product_name || rev.service_name
                                    const itemImages = rev.products?.images || rev.services?.images || null
                                    const unit = rev.unit || rev.products?.unit || rev.services?.unit
                                    const variantLabel = rev.variant_name || getVariantLabel(rev.variant_options)
                                    const fallbackVariantImg = rev.variant_options?.image || null
                                    const itemImage = getPrimaryProductDisplayImage({
                                        images: itemImages,
                                        video_thumbnail: null,
                                        fallback_variant_image: fallbackVariantImg,
                                    })

                                    return (
                                        <div key={rev.id} className="border-b border-brand-border pb-6 last:border-0">
                                            <div className="flex items-start gap-3 mb-3">
                                                <UserProfileImage
                                                    fullName={anonymizeName(rev.profiles?.full_name || "Usuário")}
                                                    imageUrl={rev.profiles?.avatar_url || null}
                                                    className="w-9 h-9 rounded-full shrink-0"
                                                />
                                                <div className="flex-1 min-w-0">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="font-semibold text-sm text-brand-dark dark:text-dark-heading truncate">
                                                            {anonymizeName(rev.profiles?.full_name || "Usuário")}
                                                        </span>
                                                        <span className="text-xs text-brand-inactive-text dark:text-dark-body shrink-0">
                                                            {formatReviewDate(rev.created_at)}
                                                        </span>
                                                    </div>
                                                    <div className="flex items-center justify-between">
                                                        <StarRow rating={rev.rating} size={11} />
                                                        <button
                                                            onClick={() => setReportTarget({ id: rev.id, name: anonymizeName(rev.profiles?.full_name || "Usuário") })}
                                                            className="text-brand-inactive-text dark:text-dark-body hover:text-brand-red transition-colors mt-1"
                                                            title="Denunciar avaliação"
                                                        >
                                                            <FlagIcon size={14} />
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                            {rev.comment && (
                                                <p className="text-brand-inactive-text dark:text-dark-body text-sm">{rev.comment}</p>
                                            )}

                                            {showItemInfo && itemName && (
                                                <div className="mt-4">
                                                    {(() => {
                                                        const card = (
                                                            <>
                                                                <div className="w-12 h-12 bg-white dark:bg-dark-border/50 border border-brand-border dark:border-dark-border rounded-[8px] flex items-center justify-center shrink-0">
                                                                    <img src={itemImage} alt={itemName} className="w-full h-full object-contain mix-blend-multiply dark:mix-blend-normal rounded-[4px]" />
                                                                </div>
                                                                <div className="flex-1 min-w-0 flex flex-col justify-center">
                                                                    <h4 className="font-bold text-sm text-brand-dark dark:text-dark-heading mb-0.5 truncate">{itemName}</h4>
                                                                    {variantLabel && (
                                                                        <div className="text-xs text-brand-inactive-text dark:text-dark-body mt-0.5 truncate">{variantLabel}</div>
                                                                    )}
                                                                    {rev.quantity != null && (
                                                                        <div className="flex items-center gap-2 text-xs mt-1">
                                                                            <span className="text-brand-inactive-text dark:text-dark-body truncate">
                                                                                {formatQty(rev.quantity, unit)}
                                                                            </span>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </>
                                                        )
                                                        if (rev.itemUrl) {
                                                            return (
                                                                <a href={rev.itemUrl} className="flex gap-4 p-2 -mx-2 rounded-lg hover:bg-gray-50 dark:hover:bg-dark-border/30 transition-colors group">
                                                                    {card}
                                                                </a>
                                                            )
                                                        }
                                                        return (
                                                            <div className="flex gap-4 p-2 -mx-2 rounded-lg">
                                                                {card}
                                                            </div>
                                                        )
                                                    })()}
                                                </div>
                                            )}
                                        </div>
                                    )
                                })}

                                {/* Pagination */}
                                {totalPages > 1 && (
                                    <div className="pt-4 border-t border-brand-border dark:border-dark-border">
                                        <Pagination
                                            currentPage={currentPage}
                                            totalPages={totalPages}
                                            onPageChange={setCurrentPage}
                                            inline={true}
                                            fixedUntil="lg"
                                        />
                                    </div>
                                )}
                            </>
                        )}
                    </div>

                    {reportTarget && (
                        <ReportModal
                            isOpen={!!reportTarget}
                            onClose={() => setReportTarget(null)}
                            targetType="review"
                            targetId={reportTarget.id}
                            targetName={`Avaliação de ${reportTarget.name}`}
                        />
                    )}
                </div>
            </DefaultModal>
        </>
    )
}