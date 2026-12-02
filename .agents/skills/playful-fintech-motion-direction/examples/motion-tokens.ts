/**
 * Playful Fintech Motion Direction — Tokens de Movimento, Curvas e Paleta
 * Baseado em análise forense 30.0000 FPS CFR (432 quadros / 14,400 s).
 * Compatível com Framer Motion, CSS, GSAP e Remotion.
 */

export const FPS = 30 as const;
export const FRAME_MS = 1000 / FPS; // 33.333... ms

/** Converte quantidade de quadros (@30fps) para segundos (Framer Motion / GSAP / CSS). */
export const framesToSec = (frames: number): number => Number((frames / FPS).toFixed(4));

/** Loops polirrítmicos quase-coprimos (MDC global = 1) para composições 2x2 vivas. */
export const POLYRHYTHM_LOOPS = {
  /** Narrativa longa de produto (número primo) */
  narrativeProduct: { frames: 163, seconds: framesToSec(163) },
  /** Relógio mestre sincronizado à música (~133.33 BPM = 2 compassos 4/4) */
  masterLeaderboardCta: {
    frames: 108,
    seconds: framesToSec(108),
    subBeatsFrames: [43, 24, 41] as const,
  },
  /** Hardware / velocidade contínua em estúdio escuro (0 quadros estáticos) */
  darkHardwareSpeed: {
    frames: 82,
    seconds: framesToSec(82),
    subBeatsFrames: [4, 35, 13, 30] as const,
  },
  /** Mascote / metáfora física de entradas e saídas */
  mascotPortals: {
    frames: 111,
    seconds: framesToSec(111),
    subBeatsFrames: [21, 42, 22, 26] as const,
  },
} as const;

export type CubicBezierTuple = readonly [number, number, number, number];

/** As 8 assinaturas de curva de keyframes medidas no vídeo de referência. */
export const KEYFRAME_CURVES = {
  /** 1. Entrada editorial com recuo rápido de escala (10–12f) */
  expoOutRecede: [0.16, 1.0, 0.3, 1.0] as CubicBezierTuple,

  /** 2. Varredura diagonal de hardware 3D que freia 25:1 mas mantém cruzeiro vivo (24f) */
  heroSweepIn: [0.18, 0.82, 0.29, 1.0] as CubicBezierTuple,

  /** 3a. Entrada rápida da curva S do monólito 3D (25f) */
  monolithSCurveIn: [0.14, 0.88, 0.25, 1.0] as CubicBezierTuple,

  /** 3b. Saída acelerada da curva S do monólito 3D (28f, RMSE=0.0079) */
  monolithSCurveOut: [0.76, 0.24, 1.0, 0.85] as CubicBezierTuple,

  /** 4. Contador numérico (TOP 10→50 em 13f): arrancada linear + freio macio final */
  linearToFeatherCounter: [0.25, 0.46, 0.45, 0.94] as CubicBezierTuple,

  /** 5a. Freio exponencial de scroll com motion blur direcional (18f) */
  scrollBrakeExpoOut: [0.12, 0.85, 0.15, 1.0] as CubicBezierTuple,

  /** 5b. Ultrapassagem explosiva do card (You) até #1 (4f) */
  rankOvertakeSnap: [0.34, 1.35, 0.64, 1.0] as CubicBezierTuple,

  /** 6. Queda pesada de mascote/moeda 3D com overshoot contido (~6%) (20f) */
  weightedDropRebound: [0.22, 1.12, 0.36, 1.0] as CubicBezierTuple,

  /** 7. Queda por gravidade em portais ou saída pela borda inferior (9–15f) */
  gravityPortalPlunge: [0.55, 0.05, 0.85, 0.25] as CubicBezierTuple,

  /** 8. Acomodação vertical da 2ª palavra após drop-snap de 1f (+8–14px → 0px) */
  baselineDropSnap: [0.22, 1.0, 0.36, 1.0] as CubicBezierTuple,
} as const;

/** Helper para gerar strings CSS `cubic-bezier(...)`. */
export const toCssBezier = (curve: CubicBezierTuple): string =>
  `cubic-bezier(${curve.join(", ")})`;

/** Presets de mola (Framer Motion / Remotion spring) correspondentes às físicas 3D/UI. */
export const SPRING_PRESETS = {
  /** Queda de moeda 3D com rebote físico contido (~5.7% overshoot) */
  weightedMascotLand: { type: "spring" as const, stiffness: 260, damping: 20, mass: 1.1 },
  /** Salto rápido do card (You) para o 1º lugar (4f @30fps) */
  leaderboardOvertake: { type: "spring" as const, stiffness: 420, damping: 26, mass: 0.9 },
  /** Ajuste de kerning e alinhamento de linha de base de tipografia em par */
  kineticWordSnap: { type: "spring" as const, stiffness: 520, damping: 32, mass: 0.7 },
} as const;

/** Cadências de tipografia em degraus (Hold Keyframes / 0f crossfade) em quadros @30fps. */
export const STEPPED_COPY_CADENCE = {
  /** "Trade BNB / at / full / speed" — 4f totais (onomatopeia de alta velocidade) */
  hyperSpeedWords: [1, 1, 2] as const,
  /** "Built / to / set / the / pace" — 13f totais (3.25x mais cadenciado) */
  measuredPaceWords: [3, 3, 4, 3] as const,
  /** "TOP 50 (6f) / TRADERS (1f) / GET (2f) / REWARDED (18f)" */
  broadcastCtaStack: [6, 1, 2, 18] as const,
  /** Par editorial (ex.: "perps" → +1f "tools" com offset Y +10px → 3f settle) */
  pairedWordDropSnap: { delayFrames: 1, dropOffsetPx: 10, settleFrames: 3 },
} as const;

/** Paleta monocromática cobalto/periwinkle + obsidiana extraída dos quadros 4K. */
export const BRAND_PALETTE = {
  periwinkleGradient: "linear-gradient(180deg, #516BF4 0%, #7E91F6 50%, #A9B7F7 100%)",
  periwinkleTop: "#516BF4",
  periwinkleMid: "#7E91F6",
  periwinkleBottom: "#A9B7F7",
  cobaltHalftone: "#2C5AFD",
  cobaltHalftoneDot: "#7594FF",
  obsidianVoid: "#000000",
  ambientNavyGlow: "#050A18",
  sapphireMetal: {
    shadow: "#000832",
    body: "#002986",
    specular: "#5383E6",
    edgeHighlight: "#E4F1FF",
  },
  mascotIndigo: "#4053F7",
  pureWhite: "#FFFFFF",
  bullishMint: "#22DF58",
  bearishCoral: "#E8452A",
} as const;
