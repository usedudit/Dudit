"use client"

import React, { useEffect, useMemo, useState } from "react"
import { SearchIcon, XIcon, BoxIcon } from "@/lib/icons"
import { Button, Checkbox, Input, IconPlaceholder } from "@/components/reusable"
import Portal from "@/components/Portal"
import BottomSheet from "@/components/BottomSheet"
import { useMediaQuery } from "@/components/erp/hooks"
import { useModalLayer } from "@/lib/modal-stack"
import { getR2ImageUrl } from "@/lib/utils/get-r2-image-url"
import { formatCurrency } from "@/lib/utils/formatters"

const Div = (props: any) => React.createElement("div", props)
const Header = (props: any) => React.createElement("header", props)
const H2 = (props: any) => React.createElement("h2", props)
const Span = (props: any) => React.createElement("span", props)
const P = (props: any) => React.createElement("p", props)
const Img = (props: any) => React.createElement("img", props)

const PLACEHOLDER_IMAGE = "https://img.dudit.com.br/static/Placeholder.png"

export interface ScopeItem {
  id: string
  name: string
  image?: string | null
  isActive?: boolean
  sku?: string | null
  category?: string | null
  price?: number | null
}

interface SelectPromotionProductsSheetProps {
  isOpen: boolean
  onClose: () => void
  products: ScopeItem[]
  selectedIds: string[]
  onSave: (ids: string[]) => void
  isLoading?: boolean
}

function ProductRowSkeleton() {
  return (
    <Div className="flex animate-pulse items-center gap-4 border-b border-brand-border p-3.5 last:border-0 dark:border-dark-border">
      <Div className="h-12 w-12 shrink-0 rounded-full bg-gray-100 dark:bg-dark-border" />
      <Div className="min-w-0 flex-1 space-y-2">
        <Div className="h-4 w-2/3 rounded bg-gray-100 dark:bg-dark-border" />
        <Div className="h-3 w-1/2 rounded bg-gray-100 dark:bg-dark-border" />
      </Div>
    </Div>
  )
}

export default function SelectPromotionProductsSheet({
  isOpen,
  onClose,
  products,
  selectedIds,
  onSave,
  isLoading = false,
}: SelectPromotionProductsSheetProps) {
  const [search, setSearch] = useState("")
  // Seleção local: só é aplicada na campanha ao clicar em "Salvar".
  const [draftIds, setDraftIds] = useState<string[]>(selectedIds)
  const isMobile = useMediaQuery("(max-width: 1023px)")

  // z-index dinâmico: esta sheet abre acima de tudo que já estava aberto.
  const zIndex = useModalLayer(isOpen)

  // Ao abrir, parte da seleção atual da campanha (descartando alterações não salvas).
  useEffect(() => {
    if (!isOpen) return
    setDraftIds(selectedIds)
    setSearch("")
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen])

  const toggleDraft = (id: string) => {
    setDraftIds((prev) => (prev.includes(id) ? prev.filter((itemId) => itemId !== id) : [...prev, id]))
  }

  const handleSave = () => {
    onSave(draftIds)
    onClose()
  }

  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase()

    const list = products.filter((item) => {
      // Somente produtos realmente ativos (exclui inativos, arquivados e excluídos)
      if (item.isActive === false) return false
      return true
    })

    const sorted = [...list].sort((a, b) => a.name.localeCompare(b.name))

    if (!term) return sorted

    return sorted.filter((item) => {
      return (
        item.name.toLowerCase().includes(term) ||
        String(item.category || "").toLowerCase().includes(term) ||
        String(item.sku || "").toLowerCase().includes(term)
      )
    })
  }, [products, search])

  const content = (
    <Div className="flex h-full flex-col bg-white dark:bg-dark-surface">
      <Header className="z-10 flex shrink-0 items-center justify-between border-b border-brand-border bg-white p-6 dark:border-dark-border dark:bg-dark-surface">
        <H2 className="text-xl font-bold text-brand-dark dark:text-dark-heading">Selecionar Produtos</H2>
        <Button variant="filled" type="button" onClick={onClose} size="icon" className="hidden lg:flex">
          <XIcon className="h-5 w-5" />
        </Button>
      </Header>

      <Div className="z-10 shrink-0 border-b border-brand-border bg-white p-6 dark:border-dark-border dark:bg-dark-surface">
        <Input
          label=""
          name="promoProductSearch"
          placeholder="Buscar por nome, categoria ou SKU..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          prefix={<SearchIcon size={18} className="text-brand-inactive-text" />}
          className="mb-0"
          variant="full-rounded"
        />
      </Div>

      <Div className="custom-scrollbar flex-1 overflow-y-auto p-0">
        {isLoading ? (
          <Div className="flex flex-col">
            {Array.from({ length: 8 }).map((_, i) => (
              <ProductRowSkeleton key={i} />
            ))}
          </Div>
        ) : filteredProducts.length > 0 ? (
          <Div className="flex flex-col px-2 pb-2">
            {filteredProducts.map((product) => {
              const isSelected = draftIds.includes(product.id)
              const imageUrl = getR2ImageUrl(product.image || null, "thumbnail") || PLACEHOLDER_IMAGE

              return (
                <Div
                  key={product.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => toggleDraft(product.id)}
                  onKeyDown={(e: React.KeyboardEvent) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault()
                      toggleDraft(product.id)
                    }
                  }}
                  className={`group flex items-center gap-4 border-b border-brand-border p-3.5 transition-colors last:border-0 dark:border-dark-border ${
                    isSelected
                      ? "bg-brand-primary/5 dark:bg-brand-primary/10"
                      : "cursor-pointer hover:bg-gray-50 dark:hover:bg-dark-border/40"
                  }`}
                >
                  <Div
                    className="flex shrink-0 items-center"
                    onClick={(e: { stopPropagation: () => any }) => e.stopPropagation()}
                    onKeyDown={(e: { stopPropagation: () => any }) => e.stopPropagation()}
                  >
                    <Checkbox
                      checked={isSelected}
                      onChange={() => toggleDraft(product.id)}
                    />
                  </Div>
                  <Img
                    src={imageUrl}
                    alt={product.name}
                    className={`h-12 w-12 shrink-0 rounded-full border border-brand-border dark:border-dark-border ${
                      product.image ? "object-cover" : "object-contain"
                    }`}
                  />
                  <Div className="min-w-0 flex-1">
                    <Div className="flex min-w-0 flex-wrap items-center gap-2">
                      <Span className="truncate text-sm font-bold text-brand-dark dark:text-dark-heading">
                        {product.name}
                      </Span>
                    </Div>
                    <P className="truncate text-sm font-medium text-brand-inactive-text dark:text-dark-body">
                      {product.sku ? `SKU: ${product.sku}` : "Sem SKU"}
                      {product.category ? ` • ${product.category}` : ""}
                    </P>
                    <P className="truncate text-sm font-medium text-brand-inactive-text dark:text-dark-body">
                      {product.price != null ? formatCurrency(product.price) : "Sem valor"}
                    </P>
                  </Div>
                </Div>
              )
            })}
          </Div>
        ) : (
          <Div className="px-4 py-12">
            <IconPlaceholder
              icon={BoxIcon}
              title="Nenhum produto encontrado"
              subtitle="Tente outro termo de busca."
            />
          </Div>
        )}
      </Div>

      <footer className="shrink-0 border-t border-brand-border bg-white p-4 dark:border-dark-border dark:bg-dark-surface">
        <div className="flex items-center gap-4">
          <Button variant="outline" type="button" className="h-12 flex-1" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="filled" type="button" className="h-12 flex-1" onClick={handleSave}>
            Salvar{draftIds.length > 0 ? ` (${draftIds.length})` : ""}
          </Button>
        </div>
      </footer>
    </Div>
  )

  if (isMobile) {
    return (
      <BottomSheet isOpen={isOpen} onClose={onClose}>
        {content}
      </BottomSheet>
    )
  }

  return (
    <Portal>
      <Div
        className={`fixed inset-0 z-[80] bg-black/50 transition-opacity duration-300 ${isOpen ? "opacity-100" : "pointer-events-none opacity-0"}`}
        style={{ zIndex }}
        onClick={onClose}
      >
        <Div
          className={`fixed right-4 top-4 bottom-4 z-[81] w-[450px] overflow-hidden rounded-2xl bg-white shadow-2xl transition-transform duration-300 dark:bg-dark-surface ${
            isOpen ? "translate-x-0" : "translate-x-[120%]"
          }`}
          style={{ zIndex: zIndex ? zIndex + 1 : undefined }}
          onClick={(e: { stopPropagation: () => any }) => e.stopPropagation()}
        >
          {content}
        </Div>
      </Div>
    </Portal>
  )
}
