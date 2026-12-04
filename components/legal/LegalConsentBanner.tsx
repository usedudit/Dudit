"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useSupabase } from "@/providers/supabase-provider"
import {
  getPendingLegalConsents,
  recordLegalConsent,
} from "@/app/actions/auth/legal-consent"
import type { PendingLegalConsent } from "@/lib/legal/pending"
import { DefaultModal, ListItem, Button } from "@/components/reusable"
import { FileTextIcon } from "@/lib/icons"

const DOCUMENT_LABELS: Record<string, string> = {
  terms: "Termos de Uso",
  privacy: "Política de Privacidade",
  dpa: "Acordo de Tratamento de Dados (DPA)",
}

/**
 * Banner modal bloqueante de re-consentimento dos documentos legais.
 * Aparece quando existe uma versão em vigor que o usuário ainda não aceitou.
 * Não aparece em páginas institucionais (/institucional/*) e central de ajuda (/ajuda/*).
 */
export function LegalConsentBanner() {
  const pathname = usePathname()
  const { user, isLoading: isAuthLoading } = useSupabase()
  const queryClient = useQueryClient()
  const [accepting, setAccepting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Não mostrar banner em páginas institucionais e central de ajuda
  const isExcludedPath =
    pathname?.startsWith("/institucional/") ||
    pathname?.startsWith("/ajuda/") ||
    pathname?.startsWith("/print")

  const queryKey = ["legal", "pending-consents", user?.id] as const
  const sessionOkKey = user?.id ? `dudit_legal_consents_ok_${user.id}` : null
  const alreadyCheckedOkInSession = (() => {
    if (typeof window === "undefined" || !sessionOkKey) return false
    try {
      return window.sessionStorage.getItem(sessionOkKey) === "1"
    } catch {
      return false
    }
  })()

  const { data: pending = null } = useQuery<PendingLegalConsent[]>({
    queryKey,
    queryFn: async () => {
      try {
        const res = await getPendingLegalConsents()
        if (res.length === 0 && typeof window !== "undefined" && sessionOkKey) {
          try {
            window.sessionStorage.setItem(sessionOkKey, "1")
          } catch { }
        }
        return res
      } catch {
        return []
      }
    },
    enabled: Boolean(user?.id && !isExcludedPath && !alreadyCheckedOkInSession),
    staleTime: 10 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  })

  const isOpen = Boolean(!isAuthLoading && user && pending && pending.length > 0 && !isExcludedPath)

  // Bloqueia o scroll enquanto o modal está aberto
  useEffect(() => {
    if (!isOpen) return
    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = originalOverflow
    }
  }, [isOpen])

  const handleAccept = async () => {
    if (!pending || pending.length === 0) return
    setAccepting(true)
    setError(null)
    try {
      const results = await Promise.all(
        pending.map((doc) =>
          recordLegalConsent({ tipo: doc.tipo, versao: doc.versao, origem: "reconsent" })
        )
      )
      const failedResult = results.find((result) => !result.success)
      if (failedResult) {
        setError(failedResult.error || "Não foi possível registrar o aceite. Tente novamente.")
        return
      }
      queryClient.setQueryData<PendingLegalConsent[]>(queryKey, [])
      if (typeof window !== "undefined" && sessionOkKey) {
        try {
          window.sessionStorage.setItem(sessionOkKey, "1")
        } catch { }
      }
    } catch {
      setError("Não foi possível registrar o aceite. Tente novamente.")
    } finally {
      setAccepting(false)
    }
  }

  return (
    <DefaultModal
      isOpen={isOpen}
      onClose={() => { }}
      title="Documentos atualizados"
      maxWidth="md"
      footer={
        <div className="w-full">
          <Button onClick={handleAccept} isLoading={accepting} className="w-full">
            Aceito os documentos atualizados
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-brand-inactive-text dark:text-dark-body">
          Nossos documentos legais foram atualizados. Para continuar usando a Dudit,
          aceite a nova versão:
        </p>

        <div className="space-y-3">
          {(pending ?? []).map((doc) => {
            const url = doc.url
            return (
              <ListItem
                key={doc.tipo}
                icon={FileTextIcon}
                title={DOCUMENT_LABELS[doc.tipo] ?? doc.tipo}
                description={doc.versao ? `Versão ${doc.versao}` : undefined}
                onClick={
                  url
                    ? () => window.open(url, "_blank", "noopener,noreferrer")
                    : undefined
                }
                right={
                  url ? (
                    <Link
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="text-xs font-bold text-brand-green hover:underline shrink-0"
                    >
                      Ler documento
                    </Link>
                  ) : null
                }
                className="px-4 py-3"
              />
            )
          })}
        </div>

        {error && <p className="text-sm text-brand-red">{error}</p>}
      </div>
    </DefaultModal>
  )
}
