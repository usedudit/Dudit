/**
 * Normalização compartilhada entre as camadas de blocklist.
 * Fica em módulo próprio para evitar dependência circular entre
 * `moderation-service` e `review-blocklist`.
 */

/** Normaliza para comparação: minúsculas, sem acento, sem espaços duplicados. */
export const normalizeText = (s: string) =>
  s.normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ")

/**
 * Normaliza para a blocklist: sem acento, com "leet speak" desfeito
 * (v1ado -> viado, $eu -> seu) e só alfanuméricos separados por espaço.
 */
export function normalizeForMatch(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[0]/g, "o")
    .replace(/[1!|]/g, "i")
    .replace(/[3]/g, "e")
    .replace(/[4@]/g, "a")
    .replace(/[5$]/g, "s")
    .replace(/[7]/g, "t")
    .replace(/[8]/g, "b")
    .replace(/[9]/g, "g")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
}
