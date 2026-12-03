import type { ModerationResult } from "@/lib/types/moderation"
import { checkTextSafety, type TextModerationOptions } from "@/lib/moderation/moderation-service"

/**
 * Modera uma lista de campos de texto livres (nome, descrição, comentário...).
 * Campos vazios/undefined são ignorados.
 */
export async function moderateFields(
  fields: Array<string | null | undefined>,
  options?: Pick<TextModerationOptions, "asyncMode" | "textType"> & { userId?: string }
): Promise<ModerationResult> {
  try {
    const texts = fields
      .map((f) => (typeof f === "string" ? f.trim() : ""))
      .filter((f) => f.length > 0)

    if (texts.length === 0) return { valid: true }

    const asyncMode = options?.asyncMode ?? false
    const result = await checkTextSafety(texts, options?.userId, {
      asyncMode,
      textType: options?.textType,
    })

    if (!result.passed) {
      return {
        valid: false,
        error: result.reason || "Conteúdo não aprovado pela moderação",
        flaggedTexts: result.flaggedTexts as any,
        infraFailure: result.degraded || undefined,
      }
    }

    return { valid: true, infraFailure: result.degraded || undefined }
  } catch (err) {
    console.error("[moderateFields] Error:", err)
    // Fail-open: não bloqueia o usuário se a moderação quebrar.
    // `infraFailure` permite que o chamador registre/alerta.
    return { valid: true, infraFailure: true }
  }
}

/**
 * Compatibilidade: moderação de produto/serviço (nome + descrição).
 */
export async function moderateProductContent(data: {
  name?: string
  description?: string
  imageKeysForModeration?: string[]
  userId?: string
  asyncMode?: boolean
}): Promise<ModerationResult> {
  return moderateFields([data.name, data.description], { userId: data.userId, asyncMode: data.asyncMode })
}

/**
 * Moderação de conteúdo público de loja/perfil (nome, descrição/bio).
 */
export async function moderateStoreContent(data: {
  name?: string | null
  description?: string | null
  userId?: string
  asyncMode?: boolean
}): Promise<ModerationResult> {
  return moderateFields([data.name, data.description], { userId: data.userId, asyncMode: data.asyncMode })
}

/**
 * Moderação de comentário de avaliação (review).
 */
export async function moderateReviewContent(data: {
  comment?: string | null
  userId?: string
  asyncMode?: boolean
}): Promise<ModerationResult> {
  return moderateFields([data.comment], {
    userId: data.userId,
    asyncMode: data.asyncMode,
    textType: "review",
  })
}
