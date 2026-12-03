import { describe, expect, it } from "vitest"

import {
  absoluteAsset,
  asset,
  rewriteLegacyStaticUrl,
  SITE_URL,
} from "@/lib/assets/static-assets"

describe("static-assets", () => {
  describe("asset", () => {
    it("prefixa caminhos relativos com /images/", () => {
      expect(asset("Logo.png")).toBe("/images/Logo.png")
      expect(asset("mascots/Ops.png")).toBe("/images/mascots/Ops.png")
    })

    it("mantém caminhos locais, URLs absolutas e data URIs", () => {
      expect(asset("/images/Logo.png")).toBe("/images/Logo.png")
      expect(asset("https://example.com/a.png")).toBe("https://example.com/a.png")
      expect(asset("data:image/png;base64,abc")).toBe("data:image/png;base64,abc")
    })

    it("cai no placeholder quando vazio", () => {
      expect(asset("")).toBe("/images/Placeholder.png")
    })
  })

  describe("absoluteAsset", () => {
    it("monta URL absoluta com SITE_URL", () => {
      expect(absoluteAsset("/images/Logo.png")).toBe(`${SITE_URL}/images/Logo.png`)
      expect(absoluteAsset("Logo.png")).toBe(`${SITE_URL}/images/Logo.png`)
    })

    it("não altera URLs absolutas", () => {
      expect(absoluteAsset("https://cdn.example.com/a.png")).toBe(
        "https://cdn.example.com/a.png",
      )
    })
  })

  describe("rewriteLegacyStaticUrl", () => {
    it("reescreve URLs antigas do CDN para o caminho local", () => {
      expect(
        rewriteLegacyStaticUrl("https://img.dudit.com.br/static/Logo.png"),
      ).toBe("/images/Logo.png")
    })

    it("preserva encoding do caminho", () => {
      expect(
        rewriteLegacyStaticUrl(
          "https://img.dudit.com.br/static/icons/brands/J%26T.png",
        ),
      ).toBe("/images/icons/brands/J%26T.png")
    })

    it("ignora query string", () => {
      expect(
        rewriteLegacyStaticUrl("https://img.dudit.com.br/static/Logo.png?v=3"),
      ).toBe("/images/Logo.png")
    })

    it("reescreve variantes cdn-cgi/image", () => {
      expect(
        rewriteLegacyStaticUrl(
          "https://img.dudit.com.br/cdn-cgi/image/width=1200,format=auto/static/mascots/Ops.png",
        ),
      ).toBe("/images/mascots/Ops.png")
    })

    it("não mexe em conteúdo de usuário nem hosts externos", () => {
      expect(rewriteLegacyStaticUrl("products/abc/foto.webp")).toBe(
        "products/abc/foto.webp",
      )
      expect(
        rewriteLegacyStaticUrl("https://example.com/static/Logo.png"),
      ).toBe("https://example.com/static/Logo.png")
    })

    it("mantém nulos e vazios", () => {
      expect(rewriteLegacyStaticUrl(null)).toBeNull()
      expect(rewriteLegacyStaticUrl(undefined)).toBeUndefined()
      expect(rewriteLegacyStaticUrl("")).toBe("")
    })
  })
})
