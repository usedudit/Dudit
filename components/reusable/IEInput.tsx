"use client"

import { cn } from "@/lib/utils"
import React, { forwardRef, useId } from "react"
import { Input } from "@/components/reusable/Input"
import { Checkbox } from "@/components/ui/checkbox"
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip"

interface IEInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string
  placeholder?: string
  value?: string
  onChange?: (value: string, isExempt: boolean) => void
  isExempt?: boolean
  onExemptChange?: (isExempt: boolean) => void
  disabled?: boolean
  error?: boolean
  errorMessage?: string
  required?: boolean
  className?: string
  name?: string
  id?: string
}

export const IEInput = forwardRef<HTMLInputElement, IEInputProps>(
  (
    {
      label,
      placeholder = "Número da IE",
      value = "",
      onChange,
      isExempt = false,
      onExemptChange,
      disabled = false,
      error = false,
      errorMessage,
      required = false,
      className,
      name = "inscricaoEstadual",
      id,
      ...props
    },
    ref
  ) => {
    const inputId = id || name || useId()
    const checkboxId = `${inputId}-isento`
    const isLocked = disabled || isExempt

    const handleCheckboxChange = (checked: boolean) => {
      onExemptChange?.(checked)
      if (checked && onChange) {
        onChange("", true)
      }
    }

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      if (!isExempt && onChange) {
        onChange(e.target.value, false)
      }
    }

    return (
      <div className={cn("flex-1 w-full", className)} data-field={name}>
        {label && (
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor={inputId}
              className="text-sm font-medium text-brand-dark dark:text-dark-heading truncate"
            >
              {label}
              {required && <span className="text-brand-red"> *</span>}
            </label>
          </div>
        )}

        <div className="relative">
          <input
            ref={ref}
            id={inputId}
            name={name}
            type="text"
            value={isExempt ? "" : value}
            placeholder={placeholder}
            onChange={handleInputChange}
            disabled={isLocked}
            readOnly={isExempt}
            required={required}
            autoComplete="off"
            className={cn(
              `
              w-full h-[42px]
              bg-brand-gray dark:bg-dark-border/30
              border
              ${error ? "border-brand-red" : "border-brand-border dark:border-dark-border"}
              rounded-lg
              text-sm
              text-brand-dark dark:text-dark-heading
              placeholder:text-brand-inactive-text
              focus:outline-none
              focus:border-brand-dark dark:focus:border-dark-body
              focus:bg-white dark:focus:bg-dark-surface
              transition-colors
              ${isLocked ? "cursor-not-allowed pointer-events-none opacity-80" : ""}
              pr-28
              py-2
            `
            )}
            {...props}
          />

          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5 pointer-events-none">
            <Tooltip text="Inscrição Estadual isenta">
              <TooltipTrigger asChild>
                <Checkbox
                  id={checkboxId}
                  checked={isExempt}
                  onCheckedChange={handleCheckboxChange}
                  disabled={disabled}
                  className={cn(
                    "size-4 shrink-0 pointer-events-auto transition-all",
                    isExempt ? "data-[state=checked]:bg-brand-primary data-[state=checked]:text-primary-foreground" : ""
                  )}
                  aria-label="Marcar como isento de Inscrição Estadual"
                />
              </TooltipTrigger>
              <TooltipContent side="top" align="end">
                <p className="text-xs">Inscrição Estadual isenta</p>
              </TooltipContent>
            </Tooltip>
            <span
              className={cn(
                "text-[11px] font-medium whitespace-nowrap transition-opacity",
                isExempt
                  ? "text-brand-primary opacity-100"
                  : "text-brand-inactive-text opacity-60"
              )}
            >
              Isento
            </span>
          </div>
        </div>

        <div className="flex justify-between mt-1">
          {error && errorMessage ? (
            <p className="text-xs text-brand-red">{errorMessage}</p>
          ) : (
            <div />
          )}
        </div>
      </div>
    )
  }
)

IEInput.displayName = "IEInput"

export default IEInput