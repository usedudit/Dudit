"use client"

import { formatCurrency } from "@/lib/utils"

interface FreePriceStackProps {
  /** Preço original (riscado) exibido abaixo do "Grátis". */
  originalPrice?: number | null
  /** Rótulo principal. Padrão: "Grátis". */
  label?: string
  className?: string
  /** Classes do rótulo "Grátis". */
  priceClassName?: string
  /** Classes do preço original riscado. */
  originalClassName?: string
}

/**
 * Exibe "Grátis" acima do preço original riscado.
 * Layout vertical: ocupa menos espaço horizontal e deixa o "Grátis" em destaque.
 */
export function FreePriceStack({
  originalPrice,
  label = "Grátis",
  className = "",
  priceClassName = "text-sm font-bold text-brand-green",
  originalClassName = "text-xs line-through text-brand-inactive-text dark:text-dark-body font-normal",
}: FreePriceStackProps) {
  const hasOriginal = originalPrice != null && Number(originalPrice) > 0

  return (
    <span className={`flex flex-col items-end leading-tight ${className}`}>
      <span className={priceClassName}>{label}</span>
      {hasOriginal && (
        <span className={originalClassName}>{formatCurrency(Number(originalPrice))}</span>
      )}
    </span>
  )
}
