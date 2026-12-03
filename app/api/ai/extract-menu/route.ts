import { type NextRequest, NextResponse } from "next/server"
import { getCurrentUser, requirePartnerAccess } from "@/lib/auth/authorization"
import { withCSRFProtection } from "@/lib/security/csrf-middleware"
import { AiGeneratorService } from "@/lib/services/ai-generator.service"

async function handleExtractMenu(req: NextRequest) {
  try {
    const user = await getCurrentUser()
    if (!user) {
      return NextResponse.json({ error: "Não autenticado" }, { status: 401 })
    }

    let body: any
    try {
      body = await req.json()
    } catch {
      return NextResponse.json({ error: "Corpo da requisição inválido" }, { status: 400 })
    }

    const { partnerId, images } = body

    if (!partnerId) {
      return NextResponse.json({ error: "partnerId é obrigatório." }, { status: 400 })
    }

    if (!Array.isArray(images) || images.length === 0) {
      return NextResponse.json({ error: "Envie pelo menos uma foto do cardápio." }, { status: 400 })
    }

    try {
      await requirePartnerAccess(partnerId)
    } catch {
      return NextResponse.json({ error: "Acesso negado para este parceiro." }, { status: 403 })
    }

    const validImages = images
      .filter((img: any) => img?.base64 && img?.mimeType)
      .slice(0, 3)
      .map((img: any) => ({
        base64: String(img.base64),
        mimeType: String(img.mimeType),
      }))

    if (validImages.length === 0) {
      return NextResponse.json({ error: "Nenhuma imagem válida enviada." }, { status: 400 })
    }

    const result = await AiGeneratorService.extractMenuFromImages(partnerId, user.id, validImages)

    if (!result.success) {
      const status =
        result.error === "limit_exceeded"
          ? 403
          : result.error === "invalid_input" || result.error === "empty_menu"
            ? 422
            : 500
      return NextResponse.json({ error: result.message, code: result.error }, { status })
    }

    return NextResponse.json({ data: result.data })
  } catch (error: any) {
    console.error("[API_EXTRACT_MENU] Erro Fatal:", error)
    return NextResponse.json({ error: "Ocorreu um erro interno ao ler o cardápio." }, { status: 500 })
  }
}

export const POST = withCSRFProtection(handleExtractMenu)
