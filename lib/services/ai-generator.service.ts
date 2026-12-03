import "server-only"
import { redis } from "@/lib/redis"
import { getPartnerPlan } from "@/lib/services/subscription.service"
import { getAdminClient } from "@/lib/supabase/admin"
import { SecureLogger } from "@/lib/secure-logger"
import { getAiProvider, getGroqProvider } from "@/lib/ai/product-generation/providers"
import { extractLocalDataSimple } from "@/lib/ai/product-generation/local-extractor"
import crypto from "crypto"

// Configuração de limites diários por plano (geração por texto)
export const AI_GENERATION_LIMITS = {
  free: 0,
  crescer: 10,
  escalar: 50,
} as const

// Configuração de limites diários por plano (geração por imagem)
export const AI_IMAGE_GENERATION_LIMITS = {
  free: 3,
  crescer: 10,
  escalar: 25,
} as const

// Configuração de limites diários por plano (importação de cardápio com IA)
export const AI_MENU_IMPORT_LIMITS = {
  free: 1,
  crescer: 5,
  escalar: 15,
} as const

export interface GenerateInput {
  title: string
  itemType: "product" | "service"
  images?: string[]
}

export interface ImageInput {
  base64: string
  mimeType: string
}

export interface GenerateImageInput {
  title: string
  itemType: "product" | "service"
  images: ImageInput[]
}

export interface GeneratedDetails {
  name?: string
  brand: string
  description: string
  tags: string[]
  specs: Record<string, string>
  category: {
    id: string | null
    confidence: number
  }
}

export interface ExtractedMenuAddonOption {
  id: string
  name: string
  price: number
  is_available: boolean
}

export interface ExtractedMenuAddonGroup {
  id: string
  name: string
  required: boolean
  min_quantity: number
  max_quantity: number
  options: ExtractedMenuAddonOption[]
}

export interface ExtractedMenuProduct {
  name: string
  description: string
  price: number
  section: string
  category_id: string | null
  addon_groups: ExtractedMenuAddonGroup[]
}

export interface MenuExtractionResult {
  success: boolean
  data?: {
    products: ExtractedMenuProduct[]
    shared_addon_groups: ExtractedMenuAddonGroup[]
  }
  error?: string
  message?: string
}

export interface GenerationResult {
  success: boolean
  data?: GeneratedDetails
  error?: string
  message?: string
  cached?: boolean
}

// Helper para remover acentos
function removeAccents(str: string): string {
  return str.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
}

// Helper para gerar hash do título + tipo
function hashInput(title: string, itemType: string): string {
  return crypto.createHash("sha256").update(`${title.trim().toLowerCase()}:${itemType}`).digest("hex")
}

// Helper para obter data no fuso horário do parceiro
async function getPartnerDateStr(partnerId: string): Promise<string> {
  const { getPartnerTimezone } = await import("@/lib/date/server")
  const tz = await getPartnerTimezone(partnerId)
  const now = new Date()
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now) // Retorna "YYYY-MM-DD"
}

// Helper para remover formatações markdown de blocos de código JSON
function cleanJsonResponse(text: string): string {
  let cleaned = text.trim()
  if (cleaned.startsWith("```json")) {
    cleaned = cleaned.slice(7)
  } else if (cleaned.startsWith("```")) {
    cleaned = cleaned.slice(3)
  }
  if (cleaned.endsWith("```")) {
    cleaned = cleaned.slice(0, -3)
  }
  return cleaned.trim()
}

// Helper para obter o timeout de geração (configurável via env, default 30s)
function getAiTimeoutMs(): number {
  const parsed = Number(process.env.AI_PRODUCT_TIMEOUT_MS)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 30000
}

export class AiGeneratorService {
  /**
   * Gera detalhes (descrição, marca, tags, especificações e categoria)
   * a partir do título do produto/serviço com fallback de modelos.
   */
  static async generateProductDetails(
    partnerId: string,
    userId: string,
    input: GenerateInput
  ): Promise<GenerationResult> {
    const startTime = Date.now()
    const { title, itemType = "product" } = input

    if (!title || !title.trim()) {
      return { success: false, error: "invalid_input", message: "O título não pode ser vazio." }
    }

    const hashed = hashInput(title, itemType)
    const cacheKey = `ai:cache:prod_details:${partnerId}:${hashed}`
    const todayStr = await getPartnerDateStr(partnerId)
    const rateLimitKey = `ai:rate_limit:${partnerId}:${todayStr}`

    // 1. Verificar plano e limite de taxa diário
    try {
      const plan = await getPartnerPlan(partnerId)
      const planSlug = (plan?.slug || "free").toLowerCase() as keyof typeof AI_GENERATION_LIMITS
      const limit = AI_GENERATION_LIMITS[planSlug] ?? 0

      if (limit === 0) {
        return {
          success: false,
          error: "plan_blocked",
          message: "A geração por IA não está inclusa no seu plano atual. Faça upgrade para o plano Crescer ou superior."
        }
      }

      const currentUsage = (await redis.get<number>(rateLimitKey)) || 0
      if (currentUsage >= limit) {
        return {
          success: false,
          error: "limit_exceeded",
          message: `Você atingiu o limite diário de ${limit} gerações do seu plano.`
        }
      }

      // 2. Verificar cache (24 horas)
      const cachedData = await redis.get<GeneratedDetails>(cacheKey)
      if (cachedData) {
        SecureLogger.info("AI_GENERATION_CACHE_HIT", { partner_id: partnerId, user_id: userId, title })
        return {
          success: true,
          data: cachedData,
          cached: true
        }
      }

      // 3. Buscar categorias oficiais do banco de dados e formatar
      const admin = getAdminClient()
      const isProduct = itemType === "product"
      const { data: dbCategories, error: catError } = await admin
        .from(isProduct ? "marketplace_product_categories" : "marketplace_service_categories")
        .select("id, name, parent_id")

      if (catError) {
        SecureLogger.warn("[AI GENERATOR] Falha ao carregar categorias oficiais:", { error: catError.message })
      }

      const categoryList: Array<{ id: string; path: string }> = []
      const categoryIdSet = new Set<string>()

      if (dbCategories && dbCategories.length > 0) {
        const catMap = new Map(dbCategories.map((c: any) => [c.id, c]))
        for (const c of dbCategories) {
          categoryIdSet.add(c.id)
          // Montar o caminho hierárquico (ex: "Tecnologia & Eletrônicos > celular")
          let path = c.name
          let current = c
          while (current.parent_id && catMap.has(current.parent_id)) {
            current = catMap.get(current.parent_id)
            path = `${current.name} > ${path}`
          }
          categoryList.push({ id: c.id, path })
        }
      }

      const categoriesContext = categoryList
        .map((c) => `[ID: "${c.id}"] ${c.path}`)
        .join("\n")

      // 4. Montar o Prompt para interpretação semântica direta pela IA
      const prompt = `
        Você é um assistente especialista em e-commerce e marketplace local para cadastro de ${isProduct ? "produtos" : "serviços"}.
        Sua tarefa é analisar o título informado e gerar dados comerciais altamente atraentes, profissionais e otimizados para busca (SEO/GEO) em formato JSON.

        Título do ${isProduct ? "Produto" : "Serviço"}: "${title}"

        Lista Oficial de Categorias Disponíveis (Selecione o ID mais adequado da lista abaixo):
        ${categoriesContext || "Nenhuma categoria disponível."}

        Diretrizes de Geração:
        1. DESCRIÇÃO COMERCIAL:
           - Escreva em português do Brasil, com tom profissional, persuasivo e fluido (evite clichês vazios como "o melhor do mercado").
           ${isProduct ? `
           - Para PRODUTOS:
             a) Apresente o produto destacando utilidade prática, conforto, qualidade e diferenciais no dia a dia.
             b) Use linguagem comercial acolhedora e convidativa (1 a 2 parágrafos curtos e fluidos, máximo 600 caracteres).
             c) Não invente preço, não use links e evite excesso de jargões técnicos.
           ` : `
           - Para SERVIÇOS:
             a) Foque em confiança, pontualidade, atendimento sem complicação e solução rápida do problema.
             b) Destaque a facilidade de tirar dúvidas e alinhar detalhes diretamente com o profissional.
             c) Texto claro e profissional (1 a 2 parágrafos curtos, máximo 600 caracteres).
           `}

        2. MARCA:
           - Identifique a marca comercial ou fabricante com precisão mencionada no título ou modelo (ex: "Apple", "Samsung", "Nike", "Dell", "Sony", "Bosch", "Stanley", "Tramontina", "Natura", etc.).
           - Se for item genérico, artesanal ou sem marca, retorne string vazia "".

        3. TAGS ESTRATÉGICAS (SEO & IA):
           - Gere entre 6 e 10 tags relevantes para busca, em minúsculas e sem acentos.
           - Inclua: sinônimos populares, termos que clientes digitam em buscas (ex: 'celular', 'smartphone', 'troca de oleo', 'manutencao') e palavras de intenção de compra.
           - PROIBIDO tags genéricas inúteis como 'produto', 'servico', 'loja', 'qualidade', 'novo', 'venda'.

        4. ESPECIFICAÇÕES (Ficha técnica):
           - Extraia atributos técnicos sugeridos ou informados no título (ex: Cor, Capacidade, Voltagem, Modelo, Material, Tamanho).
           - Máximo de 8 atributos. Ignore campos vazios ou inventados.

        5. CATEGORIA:
           - Selecione o ID mais compatível da "Lista Oficial de Categorias Disponíveis" com confiança entre 0.0 e 1.0.
           - Se não houver correspondência ou tiver dúvida, retorne id "" e confidence 0.0.
           - NUNCA invente novos IDs. Use apenas os IDs da lista.

        Formato de Resposta (EXCLUSIVAMENTE JSON):
        {
          "description": string,
          "brand": string,
          "tags": string[],
          "specs": { [key: string]: string },
          "category": {
            "id": string,
            "confidence": number
          }
        }
      `

      // 5. Abstração de Provedor e Cadeia de Fallback de Modelos
      const provider = getAiProvider()

      // Modelo padrão do provedor + fallbacks do próprio provedor.
      // Se AI_PRODUCT_MODEL for definido, ele é usado como modelo padrão.
      const models = Array.from(new Set([provider.defaultModel, ...provider.fallbackModels]))

      let apiResponseText = ""
      let modelUsed = ""
      let tokensPrompt: number | null = null
      let tokensCompletion: number | null = null
      let lastError: any = null

      for (const currentModel of models) {
        try {
          SecureLogger.info(`[AI GENERATOR] Tentando geração com o modelo: ${currentModel}`)
          const apiResult = await provider.generate(prompt, currentModel, { timeout: getAiTimeoutMs() })

          apiResponseText = apiResult.text
          modelUsed = apiResult.modelUsed
          tokensPrompt = apiResult.tokensPrompt
          tokensCompletion = apiResult.tokensCompletion

          break // Sucesso!
        } catch (err: any) {
          lastError = err
          SecureLogger.warn(`[AI GENERATOR] Falha no modelo ${currentModel}: ${err.message}. Avançando para o próximo fallback...`)
          await new Promise((resolve) => setTimeout(resolve, 500))
        }
      }

      if (!apiResponseText) {
        throw new Error(`Falha em todos os modelos da cadeia de fallback. Último erro: ${lastError?.message || "Desconhecido"}`)
      }

      // 6. Limpar e parsear o retorno JSON
      const cleanedJson = cleanJsonResponse(apiResponseText)
      const aiResponseObj = JSON.parse(cleanedJson)

      const description = (aiResponseObj.description || "").trim().slice(0, 800)
      const brand = (aiResponseObj.brand || "").trim()

      let rawTags = Array.isArray(aiResponseObj.tags) ? aiResponseObj.tags : []
      const bannedTags = new Set(["produto", "produtos", "servico", "servicos", "loja", "lojas", "qualidade", "novo", "venda", "comprar"])
      const sanitizedTags = Array.from(
        new Set(
          rawTags
            .map((t: any) => removeAccents(String(t).toLowerCase().trim()))
            .filter((t: any) => t.length > 1 && !bannedTags.has(t))
        )
      ).slice(0, 10) as string[]

      const rawSpecs = typeof aiResponseObj.specs === "object" && aiResponseObj.specs !== null ? aiResponseObj.specs : {}
      const sanitizedSpecs: Record<string, string> = {}
      let specCount = 0
      for (const [key, val] of Object.entries(rawSpecs)) {
        if (specCount >= 10) break
        const cleanKey = String(key).trim()
        const cleanVal = String(val).trim()
        if (cleanKey && cleanVal) {
          sanitizedSpecs[cleanKey] = cleanVal
          specCount++
        }
      }

      // 7. Processar a Categoria com corte de Confiança (0.85) e verificar validade
      let finalCategoryId: string | null = null
      const aiCategory = aiResponseObj.category || {}
      const aiCategoryId = (aiCategory.id || "").trim()
      const aiConfidence = Number(aiCategory.confidence || 0)

      if (aiCategoryId && categoryIdSet.has(aiCategoryId) && aiConfidence >= 0.85) {
        finalCategoryId = aiCategoryId
      } else {
        SecureLogger.info("[AI GENERATOR] Categoria descartada (baixa confiança ou ID inválido)", {
          id: aiCategoryId,
          confidence: aiConfidence,
        })
      }

      const finalDetails: GeneratedDetails = {
        brand,
        description,
        tags: sanitizedTags,
        specs: sanitizedSpecs,
        category: {
          id: finalCategoryId,
          confidence: aiConfidence,
        }
      }

      // 8. Salvar no Cache
      await redis.set(cacheKey, finalDetails, { ex: 24 * 3600 })

      // 9. Incrementar Rate Limit diário
      await redis.incr(rateLimitKey)
      await redis.expire(rateLimitKey, 48 * 3600)

      const durationMs = Date.now() - startTime
      SecureLogger.info("AI_GENERATION_SUCCESS", {
        partner_id: partnerId,
        user_id: userId,
        model_used: modelUsed,
        duration_ms: durationMs,
        tokens_prompt: tokensPrompt,
        tokens_completion: tokensCompletion,
        success: true,
      })

      return {
        success: true,
        data: finalDetails
      }

    } catch (error: any) {
      const durationMs = Date.now() - startTime
      const errorMsg = error.message || "Erro na cadeia de geração da IA."

      SecureLogger.error("AI_GENERATION_FAILED", {
        partner_id: partnerId,
        user_id: userId,
        duration_ms: durationMs,
        success: false,
        error_message: errorMsg
      })

      // Fallback local simples por regex em caso de indisponibilidade ou erro
      SecureLogger.warn("[AI GENERATOR] IA indisponível. Executando fallback local básico por regex.", { error: errorMsg })
      const fallbackData = extractLocalDataSimple(title)

      return {
        success: true,
        data: fallbackData,
        message: "IA temporariamente indisponível. Alguns campos foram preenchidos de forma básica com base no título."
      }
    }
  }

  /**
   * Gera detalhes do produto analisando uma imagem via Groq + Qwen.
   * Retorna nome sugerido, preço, descrição, marca, tags, specs e categoria.
   * Suporta até 3 imagens por request (limite do Groq).
   */
  static async generateProductDetailsFromImage(
    partnerId: string,
    userId: string,
    input: GenerateImageInput
  ): Promise<GenerationResult> {
    const startTime = Date.now()
    const { title, itemType = "product", images } = input

    if (!title || !title.trim()) {
      return { success: false, error: "invalid_input", message: "O título não pode ser vazio." }
    }

    if (!images || images.length === 0) {
      return { success: false, error: "invalid_input", message: "A imagem é obrigatória para geração por IA." }
    }

    const imageHash = crypto.createHash("sha256").update(images.map((img) => img.base64).join(":")).digest("hex")
    const hashed = crypto.createHash("sha256").update(`${title.trim().toLowerCase()}:${itemType}:img:${imageHash}`).digest("hex")
    const cacheKey = `ai:cache:prod_details_img:${partnerId}:${hashed}`
    const todayStr = await getPartnerDateStr(partnerId)
    const rateLimitKey = `ai:rate_limit_img:${partnerId}:${todayStr}`

    try {
      const plan = await getPartnerPlan(partnerId)
      const planSlug = (plan?.slug || "free").toLowerCase() as keyof typeof AI_IMAGE_GENERATION_LIMITS
      const limit: number = AI_IMAGE_GENERATION_LIMITS[planSlug] ?? 0

      if (limit === 0) {
        return {
          success: false,
          error: "plan_blocked",
          message: "A geração por imagem não está inclusa no seu plano atual. Faça upgrade para o plano Crescer ou superior."
        }
      }

      const currentUsage = (await redis.get<number>(rateLimitKey)) || 0
      if (currentUsage >= limit) {
        return {
          success: false,
          error: "limit_exceeded",
          message: `Você atingiu o limite diário de ${limit} gerações por imagem do seu plano.`
        }
      }

      // Verificar cache (24 horas)
      const cachedData = await redis.get<GeneratedDetails>(cacheKey)
      if (cachedData) {
        SecureLogger.info("AI_IMAGE_GENERATION_CACHE_HIT", { partner_id: partnerId, user_id: userId, title })
        return { success: true, data: cachedData, cached: true }
      }

      // Buscar categorias oficiais
      const admin = getAdminClient()
      const isProduct = itemType === "product"
      const { data: dbCategories, error: catError } = await admin
        .from(isProduct ? "marketplace_product_categories" : "marketplace_service_categories")
        .select("id, name, parent_id")

      if (catError) {
        SecureLogger.warn("[AI IMAGE GENERATOR] Falha ao carregar categorias oficiais:", { error: catError.message })
      }

      const categoryList: Array<{ id: string; path: string }> = []
      const categoryIdSet = new Set<string>()

      if (dbCategories && dbCategories.length > 0) {
        const catMap = new Map(dbCategories.map((c: any) => [c.id, c]))
        for (const c of dbCategories) {
          categoryIdSet.add(c.id)
          let path = c.name
          let current = c
          while (current.parent_id && catMap.has(current.parent_id)) {
            current = catMap.get(current.parent_id)
            path = `${current.name} > ${path}`
          }
          categoryList.push({ id: c.id, path })
        }
      }

      const categoriesContext = categoryList
        .map((c) => `[ID: "${c.id}"] ${c.path}`)
        .join("\n")

      // Prompt multimodal para análise de imagem
      const prompt = `
        Você é um assistente especialista em e-commerce e marketplace local para cadastro de ${isProduct ? "produtos" : "serviços"}.
        Sua tarefa é analisar a imagem fornecida JUNTO COM o título e gerar dados comerciais completos em formato JSON.

        Título informado pelo usuário: "${title}"

        IMPORTANTE: Use a imagem como fonte principal de informação. O título é apenas uma referência complementar.

        Lista Oficial de Categorias Disponíveis (Selecione o ID mais adequado):
        ${categoriesContext || "Nenhuma categoria disponível."}

        Diretrizes de Geração:
        1. NOME DO PRODUTO:
           - Retorne o nome comercial correto do produto/serviço conforme identificado na imagem.
           - Se a imagem mostrar um produto específico com nome visível, use ele.
           - Caso contrário, melhore o título informado pelo usuário.

        2. DESCRIÇÃO COMERCIAL:
           - Escreva em português do Brasil, tom profissional e persuasivo.
           - ${isProduct ? "Maximo 600 caracteres. Destaque utilidade, qualidade e diferenciais." : "Maximo 600 caracteres. Foque em confiança e atendimento."}

        3. MARCA:
           - Identifique a marca/fabricante visível na imagem ou mencionada no título.
           - Se for genérico ou artesanal, retorne "".

        4. TAGS ESTRATÉGICAS (SEO):
           - Gere 6 a 10 tags em minúsculas e sem acentos.
           - PROIBIDO tags genéricas como 'produto', 'servico', 'loja'.

        5. ESPECIFICAÇÕES:
           - Extraia atributos técnicos visíveis na imagem (Cor, Capacidade, Material, Tamanho, etc.).
           - Máximo 8 atributos.

        6. CATEGORIA:
           - Selecione o ID mais compatível da lista oficial com confiança entre 0.0 e 1.0.
           - Se não houver correspondência, retorne id "" e confidence 0.0.

        Formato de Resposta (EXCLUSIVAMENTE JSON):
        {
          "name": string,
          "description": string,
          "brand": string,
          "tags": string[],
          "specs": { [key: string]: string },
          "category": {
            "id": string,
            "confidence": number
          }
        }
      `

      // Usar Groq para análise de imagem
      const groqProvider = getGroqProvider()
      let apiResponseText = ""

      try {
        SecureLogger.info("[AI IMAGE GENERATOR] Analisando imagem com Groq + Qwen")
        const imageBase64Arr = images.map((img) => img.base64)
        const imageMimeTypeArr = images.map((img) => img.mimeType)

        const apiResult = await groqProvider.generateWithImage(
          prompt,
          imageBase64Arr.length === 1 ? imageBase64Arr[0] : imageBase64Arr,
          imageMimeTypeArr.length === 1 ? imageMimeTypeArr[0] : imageMimeTypeArr,
          undefined,
          { timeout: getAiTimeoutMs() }
        )
        apiResponseText = apiResult.text

        const durationMs = Date.now() - startTime
        SecureLogger.info("AI_IMAGE_GENERATION_SUCCESS", {
          partner_id: partnerId,
          user_id: userId,
          model_used: apiResult.modelUsed,
          duration_ms: durationMs,
          tokens_prompt: apiResult.tokensPrompt,
          tokens_completion: apiResult.tokensCompletion,
        })
      } catch (err: any) {
        SecureLogger.warn(`[AI IMAGE GENERATOR] Falha no Groq: ${err.message}. Usando fallback por texto.`)
        // Fallback: usar geração por texto se a imagem falhar
        return this.generateProductDetails(partnerId, userId, { title, itemType })
      }

      if (!apiResponseText) {
        throw new Error("Resposta vazia do Groq na análise de imagem.")
      }

      // Parsear resposta
      const cleanedJson = cleanJsonResponse(apiResponseText)
      const aiResponseObj = JSON.parse(cleanedJson)

      const name = (aiResponseObj.name || "").trim().slice(0, 200)
      const description = (aiResponseObj.description || "").trim().slice(0, 800)
      const brand = (aiResponseObj.brand || "").trim()

      let rawTags = Array.isArray(aiResponseObj.tags) ? aiResponseObj.tags : []
      const bannedTags = new Set(["produto", "produtos", "servico", "servicos", "loja", "lojas", "qualidade", "novo", "venda", "comprar"])
      const sanitizedTags = Array.from(
        new Set(
          rawTags
            .map((t: any) => removeAccents(String(t).toLowerCase().trim()))
            .filter((t: any) => t.length > 1 && !bannedTags.has(t))
        )
      ).slice(0, 10) as string[]

      const rawSpecs = typeof aiResponseObj.specs === "object" && aiResponseObj.specs !== null ? aiResponseObj.specs : {}
      const sanitizedSpecs: Record<string, string> = {}
      let specCount = 0
      for (const [key, val] of Object.entries(rawSpecs)) {
        if (specCount >= 10) break
        const cleanKey = String(key).trim()
        const cleanVal = String(val).trim()
        if (cleanKey && cleanVal) {
          sanitizedSpecs[cleanKey] = cleanVal
          specCount++
        }
      }

      let finalCategoryId: string | null = null
      const aiCategory = aiResponseObj.category || {}
      const aiCategoryId = (aiCategory.id || "").trim()
      const aiConfidence = Number(aiCategory.confidence || 0)

      if (aiCategoryId && categoryIdSet.has(aiCategoryId) && aiConfidence >= 0.85) {
        finalCategoryId = aiCategoryId
      }

      const finalDetails: GeneratedDetails = {
        name: name || undefined,
        brand,
        description,
        tags: sanitizedTags,
        specs: sanitizedSpecs,
        category: {
          id: finalCategoryId,
          confidence: aiConfidence,
        }
      }

      // Salvar no cache
      await redis.set(cacheKey, finalDetails, { ex: 24 * 3600 })

      // Incrementar Rate Limit diário
      await redis.incr(rateLimitKey)
      await redis.expire(rateLimitKey, 48 * 3600)

      return { success: true, data: finalDetails }

    } catch (error: any) {
      const durationMs = Date.now() - startTime
      const errorMsg = error.message || "Erro na geração por imagem."

      SecureLogger.error("AI_IMAGE_GENERATION_FAILED", {
        partner_id: partnerId,
        user_id: userId,
        duration_ms: durationMs,
        success: false,
        error_message: errorMsg
      })

      // Fallback local
      const fallbackData = extractLocalDataSimple(title)
      return {
        success: true,
        data: fallbackData,
        message: "Análise de imagem indisponível. Campos preenchidos de forma básica com base no título."
      }
    }
  }

  /**
   * Extrai múltiplos produtos e grupos de complementos/adicionais a partir de
   * 1 a 3 fotos de um cardápio ou tabela de preços.
   */
  static async extractMenuFromImages(
    partnerId: string,
    userId: string,
    images: ImageInput[]
  ): Promise<MenuExtractionResult> {
    const startTime = Date.now()

    if (!images || images.length === 0) {
      return { success: false, error: "invalid_input", message: "Envie pelo menos uma foto do cardápio." }
    }

    const boundedImages = images.slice(0, 3)
    const todayStr = await getPartnerDateStr(partnerId)
    const rateLimitKey = `ai:rate_limit_menu:${partnerId}:${todayStr}`

    try {
      const plan = await getPartnerPlan(partnerId)
      const planSlug = (plan?.slug || "free").toLowerCase() as keyof typeof AI_MENU_IMPORT_LIMITS
      const limit = AI_MENU_IMPORT_LIMITS[planSlug] ?? AI_MENU_IMPORT_LIMITS.free

      const currentUsage = (await redis.get<number>(rateLimitKey)) || 0
      if (currentUsage >= limit) {
        return {
          success: false,
          error: "limit_exceeded",
          message: `Você atingiu o limite diário de ${limit} importação(ões) de cardápio com IA do seu plano.`,
        }
      }

      const admin = getAdminClient()
      const { data: dbCategories } = await admin
        .from("marketplace_product_categories")
        .select("id, name, parent_id")

      const categoryList: Array<{ id: string; path: string }> = []
      const categoryIdSet = new Set<string>()
      if (dbCategories && dbCategories.length > 0) {
        const catMap = new Map(dbCategories.map((c: any) => [c.id, c]))
        for (const c of dbCategories) {
          categoryIdSet.add(c.id)
          let path = c.name
          let current = c
          while (current.parent_id && catMap.has(current.parent_id)) {
            current = catMap.get(current.parent_id)
            path = `${current.name} > ${path}`
          }
          categoryList.push({ id: c.id, path })
        }
      }

      const categoriesContext = categoryList
        .map((c) => `[ID: "${c.id}"] ${c.path}`)
        .join("\n")

      const prompt = `
        Você é um especialista em extrair cardápios e tabelas de preços brasileiros para cadastro em marketplace/delivery.
        Analise as imagens do cardápio enviadas e extraia TODOS os produtos legíveis e TODOS os complementos/adicionais (como bordas, molhos, extras pagos, acompanhamentos, tamanhos/sabores opcionais).

        Lista Oficial de Categorias Disponíveis (use o ID mais compatível para cada produto, ou "" se não houver):
        ${categoriesContext || "Nenhuma categoria disponível."}

        REGRAS OBRIGATÓRIAS:
        1. Extraia cada item do cardápio como um produto separado em "products" (máximo 60 itens).
        2. "price" deve ser um número decimal em reais (ex: 29.9). Se o preço não estiver legível, retorne 0.
        3. "description" deve trazer os ingredientes/detalhes visíveis no cardápio (máximo 300 caracteres, "" se não houver).
        4. "section" é a seção/categoria escrita no cardápio (ex: "Hambúrgueres", "Bebidas", "Pizzas", "Porções", "Doces").
        5. COMPLEMENTOS / ADICIONAIS:
           - Se um produto específico tiver opções/complementos próprios no cardápio, coloque em "addon_groups" daquele produto.
           - Se houver um bloco geral de adicionais/complementos no cardápio (ex: "Adicionais: Bacon R$ 5, Ovo R$ 3" ou "Escolha sua calda"), coloque em "shared_addon_groups" E TAMBÉM vincule aos produtos da seção correspondente quando ficar claro a quais itens se aplica.
           - Cada grupo tem: "name" (máx 50 chars), "required" (boolean), "min_quantity" (int >= 0), "max_quantity" (int >= 1), e "options": [{ "name": string (máx 50 chars), "price": number (>= 0) }].
        6. Não invente itens ou preços que não existam na imagem.

        Responda EXCLUSIVAMENTE com um JSON válido neste formato:
        {
          "products": [
            {
              "name": "X-Bacon Artesanal",
              "description": "Pão brioche, blend 180g, queijo cheddar e bacon crocante",
              "price": 32.9,
              "section": "Hambúrgueres",
              "category_id": "",
              "addon_groups": [
                {
                  "name": "Adicionais",
                  "required": false,
                  "min_quantity": 0,
                  "max_quantity": 5,
                  "options": [
                    { "name": "Bacon extra", "price": 5.0 }
                  ]
                }
              ]
            }
          ],
          "shared_addon_groups": [
            {
              "name": "Adicionais",
              "required": false,
              "min_quantity": 0,
              "max_quantity": 5,
              "options": [
                { "name": "Bacon extra", "price": 5.0 }
              ]
            }
          ]
        }
      `

      const groqProvider = getGroqProvider()
      const imageBase64Arr = boundedImages.map((img) => img.base64)
      const imageMimeTypeArr = boundedImages.map((img) => img.mimeType)

      const apiResult = await groqProvider.generateWithImage(
        prompt,
        imageBase64Arr.length === 1 ? imageBase64Arr[0] : imageBase64Arr,
        imageMimeTypeArr.length === 1 ? imageMimeTypeArr[0] : imageMimeTypeArr,
        undefined,
        { timeout: Math.max(getAiTimeoutMs(), 45000) }
      )

      const cleanedText = cleanJsonResponse(apiResult.text)
      const parsed = JSON.parse(cleanedText)

      const sanitizeAddonGroups = (rawGroups: any, prefix: string): ExtractedMenuAddonGroup[] => {
        if (!Array.isArray(rawGroups)) return []
        const result: ExtractedMenuAddonGroup[] = []
        rawGroups.slice(0, 10).forEach((grp: any, gIdx: number) => {
          const grpName = String(grp?.name || "").trim().slice(0, 50)
          if (!grpName) return
          const rawOptions = Array.isArray(grp?.options) ? grp.options : []
          const options: ExtractedMenuAddonOption[] = []
          rawOptions.slice(0, 20).forEach((opt: any, oIdx: number) => {
            const optName = String(opt?.name || "").trim().slice(0, 50)
            if (!optName) return
            const rawPrice = Number(String(opt?.price ?? 0).replace(",", "."))
            const price = Number.isFinite(rawPrice) && rawPrice >= 0 ? Math.round(rawPrice * 100) / 100 : 0
            options.push({
              id: `opt_${prefix}_${gIdx}_${oIdx}_${Date.now()}`,
              name: optName,
              price,
              is_available: true,
            })
          })
          if (options.length === 0) return
          const required = Boolean(grp?.required)
          const rawMin = Math.max(0, Math.floor(Number(grp?.min_quantity ?? (required ? 1 : 0)) || 0))
          const min_quantity = required && rawMin === 0 ? 1 : rawMin
          const rawMax = Math.max(min_quantity || 1, Math.floor(Number(grp?.max_quantity ?? options.length) || 1))
          result.push({
            id: `addon_grp_${prefix}_${gIdx}_${Date.now()}`,
            name: grpName,
            required,
            min_quantity,
            max_quantity: Math.min(rawMax, options.length),
            options,
          })
        })
        return result
      }

      const rawProducts = Array.isArray(parsed?.products) ? parsed.products : []
      const products: ExtractedMenuProduct[] = []
      rawProducts.slice(0, 60).forEach((item: any, idx: number) => {
        const name = String(item?.name || "").trim().slice(0, 120)
        if (!name) return
        const rawPrice = Number(String(item?.price ?? 0).replace(",", "."))
        const price = Number.isFinite(rawPrice) && rawPrice >= 0 ? Math.round(rawPrice * 100) / 100 : 0
        const description = String(item?.description || "").trim().slice(0, 600)
        const section = String(item?.section || "").trim().slice(0, 60)
        const rawCatId = String(item?.category_id || "").trim()
        const category_id = rawCatId && categoryIdSet.has(rawCatId) ? rawCatId : null
        const addon_groups = sanitizeAddonGroups(item?.addon_groups, `p${idx}`)

        products.push({
          name,
          description,
          price,
          section,
          category_id,
          addon_groups,
        })
      })

      const shared_addon_groups = sanitizeAddonGroups(parsed?.shared_addon_groups, "shared")

      if (products.length === 0) {
        return {
          success: false,
          error: "empty_menu",
          message: "Não conseguimos identificar produtos legíveis nesta imagem. Tente enviar uma foto mais nítida do cardápio.",
        }
      }

      await redis.incr(rateLimitKey)
      await redis.expire(rateLimitKey, 48 * 3600)

      SecureLogger.info("AI_MENU_EXTRACTION_SUCCESS", {
        partner_id: partnerId,
        user_id: userId,
        products_count: products.length,
        shared_addons_count: shared_addon_groups.length,
        duration_ms: Date.now() - startTime,
      })

      return {
        success: true,
        data: { products, shared_addon_groups },
      }
    } catch (error: any) {
      SecureLogger.error("AI_MENU_EXTRACTION_FAILED", {
        partner_id: partnerId,
        user_id: userId,
        duration_ms: Date.now() - startTime,
        error_message: error?.message || "Erro na extração de cardápio",
      })
      return {
        success: false,
        error: "extraction_failed",
        message: "Não foi possível ler o cardápio agora. Verifique se a foto está nítida e tente novamente.",
      }
    }
  }
}
