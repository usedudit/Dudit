import { createCipheriv, createHash, hkdfSync, randomBytes } from "crypto"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const ALL_CONTEXTS = [
  "cpf",
  "mercadopago",
  "whatsapp",
  "superfrete",
  "nfe_xml",
  "delivery_otp",
  "tiny",
  "bling",
  "compliance",
] as const

const HKDF_SALT = createHash("sha256")
  .update("dudit-crypto-service-hkdf-salt-v1")
  .digest()

function makeBase64Key(byteFill?: number): string {
  const buf = byteFill === undefined ? randomBytes(32) : Buffer.alloc(32, byteFill)
  return buf.toString("base64")
}

function decodePayload(encrypted: string) {
  const colonIdx = encrypted.indexOf(":")
  const version = encrypted.slice(0, colonIdx)
  const packed = Buffer.from(encrypted.slice(colonIdx + 1), "base64")
  return {
    version,
    iv: packed.subarray(0, 12),
    authTag: packed.subarray(12, 28),
    ciphertext: packed.subarray(28),
    packed,
  }
}

describe("cryptoService (AES-256-GCM + HKDF-SHA256)", () => {
  let keyV1: string
  let keyV2: string
  let keyV3: string

  beforeEach(() => {
    vi.resetModules()
    keyV1 = makeBase64Key(0x11)
    keyV2 = makeBase64Key(0x22)
    keyV3 = makeBase64Key(0x33)
    vi.stubEnv("MASTER_KEY_V1", keyV1)
    vi.stubEnv("MASTER_KEY_V2", keyV2)
    vi.stubEnv("MASTER_KEY_V3", keyV3)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it.each(ALL_CONTEXTS)(
    "round-trips UTF-8 plaintext under v3 for context '%s'",
    async (context) => {
      const { encrypt, decrypt } = await import("./cryptoService")
      const plaintext = `segredo-çãõ-🔑-${context}`

      const encrypted = encrypt(plaintext, context)
      expect(encrypted.startsWith("v3:")).toBe(true)
      expect(decrypt(encrypted, context)).toBe(plaintext)
    },
  )

  it("generates a unique 12-byte IV on every encrypt call", async () => {
    const { encrypt, decrypt } = await import("./cryptoService")
    const plaintext = "12345678901"

    const ivSet = new Set<string>()
    const payloads = new Set<string>()

    for (let i = 0; i < 20; i++) {
      const encrypted = encrypt(plaintext, "cpf")
      const { iv } = decodePayload(encrypted)
      expect(iv.length).toBe(12)
      ivSet.add(iv.toString("hex"))
      payloads.add(encrypted)
      expect(decrypt(encrypted, "cpf")).toBe(plaintext)
    }

    expect(ivSet.size).toBe(20)
    expect(payloads.size).toBe(20)
  })

  it("rejects payloads with tampered IV, authTag, or ciphertext", async () => {
    const { encrypt, decrypt } = await import("./cryptoService")
    const encrypted = encrypt("token-super-secreto", "mercadopago")
    const { version, packed } = decodePayload(encrypted)

    // Flip a bit in IV (byte 0), authTag (byte 12), and ciphertext (last byte)
    for (const byteOffset of [0, 12, packed.length - 1]) {
      const corrupted = Buffer.from(packed)
      corrupted[byteOffset] ^= 0x01
      const tamperedPayload = `${version}:${corrupted.toString("base64")}`
      expect(() => decrypt(tamperedPayload, "mercadopago")).toThrow()
    }
  })

  it("enforces HKDF context separation across domains", async () => {
    const { encrypt, decrypt } = await import("./cryptoService")

    const mpEncrypted = encrypt("mp-access-token", "mercadopago")
    expect(() => decrypt(mpEncrypted, "whatsapp")).toThrow()

    const tinyEncrypted = encrypt("tiny-token", "tiny")
    expect(() => decrypt(tinyEncrypted, "bling")).toThrow()

    const cpfEncrypted = encrypt("12345678901", "cpf")
    expect(() => decrypt(cpfEncrypted, "compliance")).toThrow()
  })

  it("decrypts legacy v1 payloads and rotates them to active v3 with a fresh IV", async () => {
    const { decrypt, reEncryptWithActiveVersion } = await import("./cryptoService")

    // Construct a valid v1 payload using MASTER_KEY_V1 + HKDF-SHA256
    const derivedV1 = Buffer.from(
      hkdfSync(
        "sha256",
        Buffer.from(keyV1, "base64"),
        HKDF_SALT,
        "mercadopago-token-encryption",
        32,
      ),
    )
    const legacyIv = randomBytes(12)
    const cipher = createCipheriv("aes-256-gcm", derivedV1, legacyIv, { authTagLength: 16 })
    const legacyCiphertext = Buffer.concat([cipher.update("legacy-mp-token", "utf8"), cipher.final()])
    const legacyPayload = `v1:${Buffer.concat([legacyIv, cipher.getAuthTag(), legacyCiphertext]).toString("base64")}`

    expect(decrypt(legacyPayload, "mercadopago")).toBe("legacy-mp-token")

    const rotated = reEncryptWithActiveVersion(legacyPayload, "mercadopago")
    expect(rotated.startsWith("v3:")).toBe(true)
    expect(decodePayload(rotated).iv.equals(legacyIv)).toBe(false)
    expect(decrypt(rotated, "mercadopago")).toBe("legacy-mp-token")
  })

  it("rejects empty inputs, missing version prefix, unsupported versions, and truncated payloads", async () => {
    const { encrypt, decrypt } = await import("./cryptoService")

    expect(() => encrypt("", "cpf")).toThrow("Cannot encrypt empty data")
    expect(() => decrypt("", "cpf")).toThrow("Cannot decrypt empty data")
    expect(() => decrypt("sem-prefixo", "cpf")).toThrow(/missing version prefix/)
    expect(() => decrypt("v99:AAAA", "cpf")).toThrow(/Unsupported key version 'v99'/)
    expect(() => decrypt("v3:", "cpf")).toThrow(/empty body/)

    const tooShort = Buffer.alloc(28).toString("base64") // needs >= 12 + 16 + 1 = 29 bytes
    expect(() => decrypt(`v3:${tooShort}`, "cpf")).toThrow(/payload too short/)
  })

  it("validates master key presence and minimum 32-byte length without leaking key material", async () => {
    vi.stubEnv("MASTER_KEY_V3", "")
    vi.resetModules()
    const modMissing = await import("./cryptoService")
    expect(() => modMissing.encrypt("dado", "cpf")).toThrow("MASTER_KEY_V3 is not set")

    const shortKey = Buffer.alloc(16, 0xab).toString("base64")
    vi.stubEnv("MASTER_KEY_V3", shortKey)
    vi.resetModules()
    const modShort = await import("./cryptoService")

    let caughtMessage = ""
    try {
      modShort.encrypt("dado", "cpf")
    } catch (err) {
      caughtMessage = err instanceof Error ? err.message : String(err)
    }
    expect(caughtMessage).toContain("MASTER_KEY_V3 must decode to at least 32 bytes")
    expect(caughtMessage).not.toContain(shortKey)
  })
})
