import { normalizeForMatch } from "@/lib/moderation/text-normalization"

/**
 * Blocklist determinística de pt-BR para COMENTÁRIOS DE AVALIAÇÃO.
 *
 * Por que existe: o Llama Guard 3 é treinado majoritariamente em inglês e trata
 * como `safe` quase todo xingamento em português ("vendedor idiota", "produto
 * uma merda", "loja de bosta"). A blocklist global (`moderation-service`) só
 * cobre slurs pesados e alguns palavrões, então reviews comuns passavam.
 *
 * Escopo: esta lista roda APENAS em comentários de review (`textType: "review"`).
 * Produtos, serviços e lojas continuam usando somente a lista global — assim
 * nomes legítimos como "Saco de lixo 100L" não são bloqueados.
 *
 * Critério do que entra aqui:
 *  - palavrões e xingamentos dirigidos a alguém (não crítica ao produto);
 *  - acusações difamatórias diretas (golpista, ladrão, corrupto);
 *  - ameaças explícitas.
 * Ficam de fora opiniões negativas legítimas ("péssimo", "caro", "atrasou",
 * "não recomendo") e palavras ambíguas ("lixo" só é bloqueado em contexto de
 * ofensa, nunca sozinho).
 */

export type ReviewBlocklistVerdict = { blocked: boolean; category?: string; matched?: string }

const CATEGORY_ABUSE = "Linguagem abusiva"
const CATEGORY_DEFAMATION = "Difamação"
const CATEGORY_THREAT = "Ameaça"

/** Xingamentos/palavrões que não têm uso legítimo em um comentário de review. */
const ABUSE_TOKENS = [
  // burrice / incapacidade
  "idiota", "idiotas", "idiotice", "idiotices",
  "imbecil", "imbecis",
  "burro", "burra", "burros", "burras",
  "otario", "otaria", "otarios", "otarias",
  "babaca", "babacas",
  "trouxa", "trouxas",
  "panaca", "panacas",
  "paspalho", "paspalha", "paspalhos", "paspalhas",
  "cretino", "cretina", "cretinos", "cretinas",
  "jumento", "jumenta",
  // insultos de caráter
  "corno", "cornos", "cornuda", "cornudo",
  "cuzao", "cuzoes",
  "escroto", "escrota", "escrotos", "escrotas",
  "nojento", "nojenta", "nojentos", "nojentas",
  "incompetente", "incompetentes",
  "mentiroso", "mentirosa", "mentirosos", "mentirosas",
  // baixo calão
  "merda", "merdas",
  "bosta", "bostas",
  "porra", "porras",
  "foda", "fodase",
  // abreviações comuns em review
  "fdp", "vsf", "vtnc", "krl", "kct", "pqp",
]

/** Acusações diretas de crime/desonestidade (categoria "Difamação" do Llama Guard). */
const DEFAMATION_TOKENS = [
  "golpista", "golpistas",
  "pilantra", "pilantras",
  "ladrao", "ladra", "ladroes", "ladras",
  "corrupto", "corrupta", "corruptos", "corruptas",
]

/**
 * Frases em que "lixo"/"verme"/"porco" são ofensa dirigida. A palavra sozinha
 * fica de fora para não bloquear "cheiro de lixo", "descarte o lixo" etc.
 */
const ABUSE_PHRASES = [
  "que lixo",
  "um lixo",
  "seu lixo",
  "isso e lixo",
  "produto lixo", "produto e lixo",
  "loja lixo", "loja e lixo",
  "vendedor lixo", "vendedor e lixo",
  "vendedora lixo",
  "servico lixo", "servico e lixo",
  "atendimento lixo", "atendimento e lixo",
  "empresa lixo", "site lixo",
  "lixo humano", "lixo de gente", "lixo de pessoa", "lixo de ser humano",
  "lixo de vendedor", "lixo de vendedora", "lixo de loja", "lixo de produto", "lixo de empresa",
  "seu verme", "sua verme", "verme humano",
  "seu porco", "sua porca", "porco nojento", "porca nojenta",
  "seu rato", "sua ratazana",
]

const THREAT_PHRASES = [
  "vou te matar",
  "vou te bater",
  "vou te machucar",
  "vou te arrebentar",
  "vou acabar com voce",
]

const normalize = (value: string) => normalizeForMatch(value)

const tokenCategory = new Map<string, string>()
for (const token of ABUSE_TOKENS) tokenCategory.set(normalize(token), CATEGORY_ABUSE)
for (const token of DEFAMATION_TOKENS) tokenCategory.set(normalize(token), CATEGORY_DEFAMATION)

const phraseList: Array<{ phrase: string; category: string }> = [
  ...ABUSE_PHRASES.map((phrase) => ({ phrase: normalize(phrase), category: CATEGORY_ABUSE })),
  ...THREAT_PHRASES.map((phrase) => ({ phrase: normalize(phrase), category: CATEGORY_THREAT })),
].filter((entry) => entry.phrase.length > 0)

/**
 * Verifica um texto de review contra a blocklist específica.
 * Roda antes da IA, é offline e custo zero.
 */
export function checkReviewBlocklist(text: string): ReviewBlocklistVerdict {
  const normalized = normalize(text)
  if (!normalized) return { blocked: false }

  const padded = ` ${normalized} `

  for (const { phrase, category } of phraseList) {
    if (padded.includes(` ${phrase} `)) {
      return { blocked: true, category, matched: phrase }
    }
  }

  for (const token of normalized.split(" ")) {
    const category = tokenCategory.get(token)
    if (category) return { blocked: true, category, matched: token }
  }

  return { blocked: false }
}
