# Referência Forense: Taxa de Quadros, Polirritmia e Curvas de Keyframes

Dados obtidos por análise direta via `ffprobe`, `ffmpeg -fps_mode passthrough` e rastreamento de pixels/centróides nos **432 quadros originais** do vídeo de referência (`https://x.com/leomeethewoo/status/2127816502976078039`).

---

## 1. Telemetria de Container & Taxa de Quadros (FFprobe)

| Parâmetro | Valor Medido | Interpretação Motion Design |
| :--- | :--- | :--- |
| **Resolução / Aspecto** | `3840 × 2160` (`16:9`, SAR `1:1`) | 4K UHD nativo -> cada quadrante do split 2×2 tem `1920 × 1080` Full HD exato |
| **Codec / Espaço de Cor** | `H.264 High L5.1`, `yuv420p`, `BT.709`, 8-bit progressive | Contraste digital limpo sem entrelaçamento |
| **FPS Nominal (`r_frame_rate`)** | `30/1` (`30.0000 FPS`) | Base temporal padrão web/social de alta nitidez |
| **FPS Médio (`avg_frame_rate`)** | `30/1` (`30.0000 FPS`) | Idêntico ao nominal |
| **Modo de FPS (CFR vs VFR)** | **CFR Exato** (`delta = 0.033333s`, `stdev = 0.00000047s`) | Zero variação de cadência; seguro para divisão 1:1 com `-fps_mode passthrough` |
| **Duração / Total de Quadros** | `14.400 s` vídeo (`14.419 s` áudio AAC 44.1 kHz) / **`432` quadros** | `14.400 × 30 = 432` exato (`4 × 108f`) |
| **I-Frames H.264 (GOP)** | 7 quadros-chave de codec: `[0, 90, 150, 180, 270, 300, 360]` | GOP de 30–90 quadros (independente dos cortes criativos) |
| **Quadros Estáticos Globais** | **`0 / 431`** (`MAD < 0.5: 0`, `MAD < 1.0: 0`) | 100% dos quadros têm movimento ativo real (`on-1s`) |
| **Tempo Musical Estimado** | `~133.33 BPM` (`0.450 s/beat = 13.5f/beat`) | 1 ciclo `TR` (`108f = 3.600s`) = exatamente **8 tempos (2 compassos 4/4)** |

### Comando FFmpeg Canônico (Divisão no FPS Original)
```bash
# Extrai 100% dos 432 quadros respeitando o FPS original (30/1 CFR) sem duplicar nem descartar quadros
ffmpeg -i video_4k.mp4 -fps_mode passthrough -q:v 2 frames_30fps/frame_%04d.jpg

# Gera folhas de contato 6x6 rotuladas com número do quadro e timestamp
ffmpeg -i video_4k.mp4 -fps_mode passthrough \
  -vf "scale=480:270,drawtext=fontfile='C\:/Windows/Fonts/consolab.ttf':text='F%{eif\:n+1\:d\:3} %{pts\:flt}s':x=8:y=8:fontsize=22:fontcolor=yellow:box=1:boxcolor=black@0.75,tile=6x6" \
  -q:v 3 contact_sheets/sheet_%02d.jpg
```

---

## 2. Motor Polirrítmico (4 Loops Independentes Verificados)

Medição de autocorrelação por quadrante (`MAD` médio sobre toda a sobreposição temporal; valores `~0.3–0.6` equivalem ao piso de compressão H.264, comprovando repetição exata quadro a quadro):

| Quadrante | Tema | Período Exato | Ciclos em `432f` | MAD de Loop | Quadros Calmos (`MAD < 0.3`) | Função Rítmica |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **TL (Topo-Esq)** | Perps / Hyperliquid `HYPE` | **`163f`** (`5,433 s`) | `2,65×` | `0,359` | `66 / 431` (`15,3%`) | Âncora narrativa longa + ticker ao vivo (`+$0.030/f`) |
| **TR (Topo-Dir)** | Leaderboard & `TOP 50` | **`108f`** (`3,600 s`) | **`4,00×` exato** | `0,630` | `4 / 431` (`0,9%`) | Relógio mestre sincronizado à música (`43f + 24f + 41f`) |
| **BL (Base-Esq)** | BNB Speed Monolith | **`82f`** (`2,733 s`) | `5,27×` | `0,424` | **`0 / 431`** (`0,0%`) | Pulso contínuo mais rápido; contraste escuro constante |
| **BR (Base-Dir)** | `fomo` Coin & Portais | **`111f`** (`3,700 s`) | `3,89×` | `0,334` | `50 / 431` (`11,6%`) | Deriva `+3f/ciclo` em relação ao `TR`, evitando cortes gêmeos |

> **Regra de Engenharia de Loops**: Escolher períodos com `MDC(P1, P2, P3, P4) = 1` (`163` primo, `108 = 4×27`, `82 = 2×41`, `111 = 3×37`) faz o ciclo composto ultrapassar 400.000 quadros, criando variação visual perpétua a partir de apenas 4 loops curtos de 2,7s–5,4s.

---

## 3. Decupagem Canônica de 1 Loop Completo por Quadrante

### TL — Perps & Hyperliquid `HYPE` (`163f` = `5,433 s`)
| Janela (Relativa) | Duração | Ação & Curva |
| :--- | :--- | :--- |
| `01–02` | `2f` | Respiro em gradiente periwinkle limpo (`#516BF4 → #A9B7F7`). |
| `03–12` | `10f` | `advanced` surge em `~1.35×` e recua para `1.0×` via **Expo-Out** (`RMSE=0.0018`). |
| `13–29` | `17f` | 3 candlesticks translúcidos sobem da base em paralaxe; pavio central **oclui frontalmente** `advanced` (`25–29`) enquanto o texto apaga. |
| `30–59` | `30f` | Candlesticks atravessam o topo com estrelas `✦` cintilando nas bordas e colapsam ao centro no final da passagem. |
| `60–85` | `26f` | `perps` corta seco (`60`) → `tools` + mini-ícone candlestick entram `+1f` depois abaixo da linha de base e sobem em `3f` (`61–64`) → hold limpo (`21f`). |
| `86–98` | `13f` | `now` + `fomo` (wordmark bold) + halo circular concêntrico (`86`) → `on` abre o espaçamento entre elas (`87–89`) + 6 sparkles `✦` → hold (`9f`). |
| `99–122` | `24f` | **Varredura 3D do iPhone** (`~35–38°` CCW): entra rápido pelo canto inferior direito (`v_peak = 2.99 diag/s`), oclui `now on fomo` da direita para a esquerda e freia em **Expo-Out**. |
| `123–163` | `41f` | **Cruzeiro contínuo (`v_cruise = 0.12 diag/s`)**: aparelho flutua suavemente enquanto o preço `HYPE` sobe **a cada quadro** (`+$0.030/f`, ex.: `$68.513 → $70.204+`) até sair pelo topo-esquerdo (`163`) e cortar limpo para o respiro (`01`). |

### TR — Leaderboard & Recompensas (`108f` = `3,600 s`)
| Janela (Relativa) | Duração | Ação & Curva |
| :--- | :--- | :--- |
| `01–18` | `18f` | Tabela branca entra inclinada em 3D (`~70° → 0°` X-pitch) enquanto linhas de fundo rolam com **motion blur vertical intenso** atrás do card flutuante nítido `0x19... (You)` (Rank `#33 → #21 → #13`). |
| `19–36` | `18f` | **Scroll Brake Expo-Out**: motion blur limpa (`19–22`) e rolagem freia suavemente (`MAD: 11.7 → 2.0`). |
| `37–43` | `7f` | **Spring Overtake (`4f`)**: card `0x19... (You)` dispara da posição #3 para `#1` (`37–40`) empurrando rivais (`GalaxyGain`, `NovaBlazer`) para baixo e estabiliza (`41–43`). |
| `44–67` | `24f` | **Hard Punch-In (`2.2×`)**: corte seco para close-up Top 4; medalha ouro `#1` + brilho azul-lavanda percorrendo horizontalmente a linha `0x19... (You)` (`2.493B`). |
| `68–69` | `2f` | Corte seco para fundo azul cobalto halftone + troféu 3D pontilhado rotacionando; entra `TOP`. |
| `70–82` | `13f` | **Contador `TOP 10 → 50`** (`10, 14, 19, 23, 27, 32, 36, 39, 43, 46, 48, 49, 50`): `10` entra com drop-snap vertical; ritmo constante seguido de desaceleração suave (`RMSE=0.0069`). |
| `83–87` | `5f` | Hold em `TOP 50`. |
| `88–90` | `3f` | Empilhamento stepped: `TOP 50 TRADERS` (`1f`, redimensiona para 1 linha) → quebra 2 linhas + `GET` (`2f`). |
| `91–108` | `18f` | `REWARDED` entra com micro-impacto vertical (`+4–6px` em `91`, alinha em `92`) → hold (`17f`) com troféu halftone derivando atrás; corta seco para `01`. |

### BL — BNB Full Speed Monolith (`82f` = `2,733 s`)
| Janela (Relativa) | Duração | Ação & Curva |
| :--- | :--- | :--- |
| `01–04` | `4f` | **Pop Relâmpago (Onomatopeia de Velocidade)**: `Trade BNB` (`1f`) → `at` (`1f`) → `full` (`2f`) sobre `#000000` puro. |
| `05–39` | `35f` | `speed` completa `Trade BNB at full speed` (`05`); 1 quadro depois (`06`), o monólito 3D de 4 placas safira entra pelo canto inferior-esquerdo em **S-Curve Whip-In** (`vx = 0.30 w/s` → desacelera para `0.15 w/s` no centro). |
| `40–52` | `13f` | **Pop Cadenciado (`3.25×` mais lento)**: `Built` (`3f`) → `to` (`3f`) → `set` (`4f`) → `the` (`3f`) enquanto o monólito cruza o platô central exibindo reflexos especulares nos chanfros. |
| `53–82` | `30f` | `pace` completa `Built to set the pace` (`53`); monólito pivota mostrando a face especular (`60–68`) e dispara em **Whip-Out Ease-In** (`vx = 0.47 w/s`, `cubic-bezier(0.76, 0.24, 1.00, 0.85)`, `RMSE=0.0079`) saindo limpo à direita em `82`. |

### BR — `fomo` Coin Entries & Exits (`111f` = `3,700 s`)
| Janela (Relativa) | Duração | Ação & Curva |
| :--- | :--- | :--- |
| `01–21` | `21f` | `spread` (`1f`) → `your` entra deslocado para baixo (`+12px`) e sobe/acomoda (`4f`) → hold `spread your` (`16f`). |
| `22–41` | `20f` | **Colisão Física**: moeda 3D `fomo` cai pelo topo, **separa fisicamente** `spread` (esq-cima) e `your` (dir-baixo) em `4f` (`24–27`), atinge overshoot vertical de **`~5,7%`** e estabiliza no centro. |
| `42–53` | `12f` | Flutuação senoidal 3D frontal hero sobre coluna de luz vertical suave. |
| `54–63` | `10f` | **Gravity Exit Drop**: leve inclinação de antecipação + aceleração gravitacional (`Ease-In`) saindo pela base. |
| `64–85` | `22f` | Corte para `entries` (`64`) → moeda despenca pelo topo-esquerdo (`65–69`), aciona sparkles `✦` e **mergulha com recorte limpo** no portal oval azul no chão (`70–72`) → feixe de luz apaga (`73–76`) → hold limpo (`77–85`). |
| `86–111` | `26f` | Corte para `and exits` (`86`) → portal oval de teto abre no topo-direito (`90–91`) → moeda **emerge pelo recorte do portal** (`91–96`) e despenca acelerando pela borda inferior-direita (`97–105`) enquanto os portais fecham (`98–101`) → hold limpo (`106–111`). |

---

## 4. Perfis de Velocidade (Speed Graph ASCII)

### A) Expo-Out Editorial & Sweep-to-Cruise (`TL`)
```text
Vel
 ▲
 │█
 │██
 │███
 │████
 │█████▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄   <-- Piso > 0% (cruzeiro vivo: iPhone)
 └──────────────────────► Tempo (0f → 24f → 64f)
```

### B) Fast–Slow–Fast S-Curve (`BL` Monolith)
```text
Vel
 ▲                      █
 │██                   ██
 │███                 ███
 │████▄▄           ▄▄████  <-- Platô central 0.15 w/s (exibe specular dos chanfros)
 │███████▄▄▄▄▄▄▄▄▄███████
 └──────────────────────► Tempo (06f → 40f → 82f)
```

### C) Linear-to-Feather (`TR` Contador `10 → 50`)
```text
Δ/f
 ▲
 │█████  █████  ████       <-- +4 a +5/quadro (primeiros 50%)
 │███████████████████▄
 │█████████████████████▄   <-- +3, +2, +1, +1 (freio limpo até 50)
 └──────────────────────► Tempo (F070 → F082)
```

### D) Gravity Ease-In (`BR` Portal Drop)
```text
Vel
 ▲                     ██
 │                   ████
 │                ███████
 │           ████████████
 │    ███████████████████
 └──────────────────────► Tempo (0f → 10f)
```
