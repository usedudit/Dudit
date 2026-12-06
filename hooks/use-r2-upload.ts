"use client"

import { useCallback, useState, useRef } from "react"
import type { SignedUrlResponse } from "@/lib/r2/server"
import {
  ALL_ALLOWED_MIME_TYPES,
  DANGEROUS_EXTENSIONS,
  getUploadValidationRules,
  getUploadKindFromMimeType,
} from "@/lib/r2/config"

export interface UseR2UploadOptions {
  prefix?: string
  partnerId?: string
  partnerPermission?: "create" | "edit"
  endpoint?: string
  allowedTypes?: string[]
  maxSize?: number
  onSuccess?: (result: SignedUrlResponse & { fileName: string }) => void
  onError?: (error: Error) => void
}

export interface UploadFileExtraMetadata {
  contentType?: string
  duration?: number
  firstBytesBase64?: string
}

export interface UseR2UploadReturn {
  uploadFile: (file: File, extra?: UploadFileExtraMetadata) => Promise<SignedUrlResponse & { fileName: string }>
  cancelUpload: () => void
  isLoading: boolean
  error: Error | null
  progress: number
}

export function useR2Upload(options?: UseR2UploadOptions): UseR2UploadReturn {
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const [progress, setProgress] = useState(0)
  const abortRef = useRef<AbortController | null>(null)

  const cancelUpload = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort()
    }
  }, [])

  const uploadFile = useCallback(async (file: File, extra?: UploadFileExtraMetadata) => {
    setIsLoading(true)
    setError(null)
    setProgress(0)

    try {
      const effectiveType = extra?.contentType || file.type
      const resolvedKind = getUploadKindFromMimeType(effectiveType)
      const rules = resolvedKind ? getUploadValidationRules(resolvedKind) : null

      const allowedTypes = (options?.allowedTypes || ALL_ALLOWED_MIME_TYPES) as readonly string[]
      const maxSize = options?.maxSize || rules?.maxSize || 5 * 1024 * 1024 // 5MB fallback

      if (!allowedTypes.includes(effectiveType)) {
        throw new Error(`Tipo de arquivo não permitido: ${effectiveType || file.name}.`)
      }

      if (file.size > maxSize) {
        const sizeMB = (file.size / (1024 * 1024)).toFixed(1)
        const maxMB = (maxSize / (1024 * 1024)).toFixed(0)
        throw new Error(`Arquivo muito grande (${sizeMB}MB). Limite: ${maxMB}MB.`)
      }

      if (file.size === 0) throw new Error("Arquivo vazio não é permitido")

      const ext = file.name.toLowerCase().substring(file.name.lastIndexOf("."))
      if (DANGEROUS_EXTENSIONS.includes(ext as any)) {
        throw new Error(`Extensão de arquivo não permitida: ${ext}`)
      }

      const endpoint = options?.endpoint || "/api/r2/get-signed-url"
      let signedUrlResponse: Response

      if (endpoint.endsWith("get-signed-url")) {
        const queryObj: Record<string, string> = {
          fileName: file.name,
          fileType: effectiveType,
          fileSize: String(file.size),
        }
        if (options?.prefix) {
          queryObj.prefix = options.prefix
        }
        if (options?.partnerId) {
          queryObj.partnerId = options.partnerId
        }
        if (options?.partnerPermission) {
          queryObj.partnerPermission = options.partnerPermission
        }
        const searchParams = new URLSearchParams(queryObj)
        signedUrlResponse = await fetch(`${endpoint}?${searchParams}`, { method: "GET" })
      } else {
        signedUrlResponse = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            filename: file.name,
            contentType: effectiveType,
            fileSize: file.size,
            ...(extra?.duration !== undefined ? { duration: extra.duration } : {}),
            ...(extra?.firstBytesBase64 ? { firstBytesBase64: extra.firstBytesBase64 } : {}),
          }),
        })
      }

      if (!signedUrlResponse.ok) {
        const errorData = await signedUrlResponse.json().catch(() => ({}))
        throw new Error(errorData.error || "Falha ao gerar URL de upload")
      }

      const signedUrlData = (await signedUrlResponse.json()) as SignedUrlResponse

      // Upload via fetch (avoids CORS issues with presigned URLs vs XMLHttpRequest)
      setProgress(0)

      const res = await fetch(signedUrlData.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": signedUrlData.contentType || effectiveType },
        body: file,
      })

      if (!res.ok) {
        const errorText = await res.text().catch(() => "")
        throw new Error(`Erro no upload para storage: ${res.status} ${res.statusText}${errorText ? ` - ${errorText}` : ""}`)
      }

      setProgress(100)

      const result = {
        ...signedUrlData,
        fileName: file.name,
      }
      options?.onSuccess?.(result)
      return result
    } catch (err) {
      const errorObj = err instanceof Error ? err : new Error("Erro desconhecido no upload")
      setError(errorObj)
      options?.onError?.(errorObj)
      throw errorObj
    } finally {
      setIsLoading(false)
      abortRef.current = null
    }
  }, [options])

  return { uploadFile, cancelUpload, isLoading, error, progress }
}
