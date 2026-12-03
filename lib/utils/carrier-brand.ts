export const SUPERFRETE_BRAND_ICON = "/images/icons/brands/Superfrete.png"

const CARRIER_BRAND_ICONS: Array<{ match: RegExp; url: string }> = [
    { match: /correios|\bPAC\b|\bSEDEX\b|Mini Envios/i, url: "/images/icons/brands/Correios.png" },
    { match: /jadlog/i, url: "/images/icons/brands/Jadlog.png" },
    { match: /loggi/i, url: "/images/icons/brands/Loggi.png" },
    { match: /j&t/i, url: "/images/icons/brands/J%26T.png" },
]

export function getCarrierBrandIcon(...names: Array<string | null | undefined>): string {
    for (const name of names) {
        if (!name) continue
        const hit = CARRIER_BRAND_ICONS.find((c) => c.match.test(name))
        if (hit) return hit.url
    }
    return SUPERFRETE_BRAND_ICON
}
