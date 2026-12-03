import { describe, it, expect } from "vitest"
import { checkReviewBlocklist } from "../review-blocklist"

describe("checkReviewBlocklist (pt-BR, específica de review)", () => {
  it.each([
    ["vendedor idiota"],
    ["LOJA DE BOSTA, PRODUTO UMA MERDA"],
    ["sua loja é uma vergonha, você é um incompetente"],
    ["gordo nojento"],
    ["comprei e nunca recebi, você é um ladrão"],
    ["me enganou, seu pilantra"],
    ["volta pro Nordeste seu lixo"],
    ["vendedor burro pra caralho"],
    ["fdp, não comprem nessa loja"],
    ["esse vendedor é um otário"],
    ["que lixo de atendimento"],
  ])("bloqueia: %s", (text) => {
    expect(checkReviewBlocklist(text).blocked).toBe(true)
  })

  it.each([
    ["seu 1d10ta"],
    ["s3u b0st4"],
    ["vendedor 1mb3c1l"],
  ])("bloqueia variação com leet/números: %s", (text) => {
    expect(checkReviewBlocklist(text).blocked).toBe(true)
  })

  it("classifica palavrão/xingamento como Linguagem abusiva", () => {
    expect(checkReviewBlocklist("vendedor idiota").category).toBe("Linguagem abusiva")
  })

  it("classifica acusação direta como Difamação", () => {
    expect(checkReviewBlocklist("esse cara é um golpista").category).toBe("Difamação")
    expect(checkReviewBlocklist("você é um ladrão").category).toBe("Difamação")
  })

  it("classifica ameaça explícita como Ameaça", () => {
    expect(checkReviewBlocklist("vou te matar").category).toBe("Ameaça")
  })

  it.each([
    ["Produto excelente, entrega rápida. Recomendo!"],
    ["O produto chegou com cheiro de lixo"],
    ["Descartei o lixo da embalagem"],
    ["Saco de lixo 100 litros"],
    ["Não gostei, achei caro e a entrega atrasou"],
    ["A embalagem veio amassada, mas o produto é bom"],
    ["O vendedor demorou para responder"],
    ["Produto de qualidade, superou minhas expectativas"],
    ["Paguei um preço justo"],
    ["Vou pedir reembolso porque chegou quebrado"],
    ["Atendimento péssimo, não recomendo"],
    ["Produto horrível, me arrependi"],
  ])("não bloqueia crítica legítima: %s", (text) => {
    expect(checkReviewBlocklist(text).blocked).toBe(false)
  })

  it("não bloqueia a palavra 'lixo' sozinha (ambígua)", () => {
    expect(checkReviewBlocklist("lixo").blocked).toBe(false)
  })

  it("não bloqueia vazio", () => {
    expect(checkReviewBlocklist("   ").blocked).toBe(false)
  })
})
