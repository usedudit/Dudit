import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const OG_SIZE = {
    width: 1200,
    height: 630,
} as const;

export const OG_CONTENT_TYPE = "image/png" as const;

export interface DuditOgImageOptions {
    eyebrow: string;
    title: string;
    highlight?: string;
    subtitle: string;
    pills: string[];
    urlPath?: string;
}

let cachedLogoDataUri: string | null = null;

async function getDuditLogoDataUri(): Promise<string> {
    if (cachedLogoDataUri) return cachedLogoDataUri;
    const buffer = await readFile(join(process.cwd(), "public", "og-image.png"));
    cachedLogoDataUri = `data:image/png;base64,${buffer.toString("base64")}`;
    return cachedLogoDataUri;
}

/**
 * Gera uma capa Open Graph (1200x630 PNG) padronizada com a identidade visual da Dudit.
 */
export async function createDuditOgImage({
    eyebrow,
    title,
    highlight,
    subtitle,
    pills,
    urlPath = "dudit.com.br",
}: DuditOgImageOptions): Promise<ImageResponse> {
    const logoDataUri = await getDuditLogoDataUri();

    return new ImageResponse(
        (
            <div
                style={{
                    width: "100%",
                    height: "100%",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    padding: "54px 64px",
                    background: "linear-gradient(135deg, #09211b 0%, #0d3329 65%, #071915 100%)",
                    color: "#ffffff",
                    position: "relative",
                    overflow: "hidden",
                    fontFamily: "sans-serif",
                }}
            >
                <div
                    style={{
                        position: "absolute",
                        top: -160,
                        right: -120,
                        width: 520,
                        height: 520,
                        borderRadius: 999,
                        border: "2px solid rgba(121, 195, 37, 0.16)",
                        background: "radial-gradient(circle, rgba(121, 195, 37, 0.16) 0%, rgba(121, 195, 37, 0) 70%)",
                        display: "flex",
                    }}
                />
                <div
                    style={{
                        position: "absolute",
                        top: -60,
                        right: -20,
                        width: 320,
                        height: 320,
                        borderRadius: 999,
                        border: "2px solid rgba(121, 195, 37, 0.14)",
                        display: "flex",
                    }}
                />

                {/* Topo: Logo + Eyebrow */}
                <div
                    style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        width: "100%",
                    }}
                >
                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            backgroundColor: "#ffffff",
                            borderRadius: 16,
                            padding: "8px 20px",
                            height: 58,
                        }}
                    >
                        <img
                            src={logoDataUri}
                            alt="Dudit"
                            width={100}
                            height={44}
                            style={{ objectFit: "contain" }}
                        />
                    </div>

                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            backgroundColor: "rgba(121, 195, 37, 0.18)",
                            border: "1px solid rgba(121, 195, 37, 0.45)",
                            color: "#a7e85a",
                            fontSize: 18,
                            fontWeight: 700,
                            letterSpacing: 1.5,
                            textTransform: "uppercase",
                            padding: "10px 20px",
                            borderRadius: 999,
                        }}
                    >
                        {eyebrow}
                    </div>
                </div>

                {/* Centro: Titulo + Subtitulo */}
                <div
                    style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: 20,
                        maxWidth: 1020,
                    }}
                >
                    <div
                        style={{
                            display: "flex",
                            flexDirection: "column",
                            fontSize: 58,
                            fontWeight: 700,
                            lineHeight: 1.12,
                            color: "#ffffff",
                        }}
                    >
                        <div style={{ display: "flex" }}>{title}</div>
                        {highlight ? (
                            <div style={{ display: "flex", color: "#79c325" }}>{highlight}</div>
                        ) : null}
                    </div>

                    <div
                        style={{
                            display: "flex",
                            fontSize: 27,
                            lineHeight: 1.4,
                            color: "#d4e6df",
                        }}
                    >
                        {subtitle}
                    </div>
                </div>

                {/* Rodape: Pilulas + Dominio */}
                <div
                    style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        width: "100%",
                        borderTop: "1px solid rgba(255, 255, 255, 0.14)",
                        paddingTop: 26,
                    }}
                >
                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 12,
                        }}
                    >
                        {pills.map((pill) => (
                            <div
                                key={pill}
                                style={{
                                    display: "flex",
                                    alignItems: "center",
                                    backgroundColor: "rgba(255, 255, 255, 0.08)",
                                    border: "1px solid rgba(255, 255, 255, 0.16)",
                                    color: "#ffffff",
                                    fontSize: 20,
                                    fontWeight: 600,
                                    padding: "10px 18px",
                                    borderRadius: 999,
                                }}
                            >
                                {pill}
                            </div>
                        ))}
                    </div>

                    <div
                        style={{
                            display: "flex",
                            fontSize: 22,
                            fontWeight: 700,
                            color: "#79c325",
                        }}
                    >
                        {urlPath}
                    </div>
                </div>
            </div>
        ),
        {
            ...OG_SIZE,
        }
    );
}
