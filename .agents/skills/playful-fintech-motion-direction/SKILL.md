---
name: playful-fintech-motion-direction
description: >-
  Direção criativa, sistema de curvas de keyframes, ritmo de 30 FPS, composição
  polirrítmica em split-screen, direção visual 2D/3D híbrida e linguagem de câmera
  para vídeos de produto de fintech e SaaS com alto impacto lúdico (baseado em
  análise forense quadro a quadro de @leomeethewoo / fomo). Use esta skill ao
  criar, roteirizar, animar ou dirigir product videos, reels de lançamento,
  animações em Remotion/Framer Motion/GSAP/After Effects, sistemas de motion
  design, ou ao extrair e analisar taxa de quadros e curvas de movimento com FFmpeg.
---

# Playful Fintech Motion Direction

Sistema completo de direção de movimento, ritmo, curvas de keyframes, direção visual, composição e câmera derivado da engenharia reversa quadro a quadro do vídeo de produto `fomo` (`3840x2160`, `30.0000 FPS CFR`, `432` quadros / `14,400 s`).

> **Princípio Central — "Making Product Videos Fun Again"**
> Substitua demonstrações frias de interface por **metáforas físicas literais**, **contraste tátil entre 4 pipelines de renderização** dentro de uma paleta monocromática hiper-disciplinada e **ritmo polirrítmico contínuo em 30 FPS** onde 3D sedoso (`on-1s`) colide com tipografia cinética seca em degraus (`1f–4f`).

---

## 1. Taxa de Quadros & Arquitetura de Ritmo (30 FPS CFR)

1. **Base Temporal Obrigatória**: `30.0000 FPS` constantes (CFR exato; `33,33 ms/quadro`). Nunca use `posterizeTime` ou animação "on-2s" em elementos 3D, scrolls ou contadores numéricos.
2. **Contraste de Cadência (O Segredo da Energia)**:
   - **Camadas 3D, câmeras, UI ao vivo e física**: sempre suaves **on-1s (30 FPS nativo)**, garantindo movimento vivo em 100% da tela (`0` quadros mortos no quadro composto).
   - **Tipografia cinética**: cortes secos (`0f` crossfade) e acúmulos palavra por palavra em degraus (`1f–4f`) com micro-pulo de baseline (`1f–3f`) na entrada de palavras secundárias.
3. **Polirritmia em Mosaico (Loops Quase-Coprimos)**:
   - Em composições multi-painel (ex.: grid 2×2), dê a cada vinheta uma duração de loop **independente e quase-coprima**, ancorando apenas o painel principal de CTA ao compasso da música:
     - Painel Narrativa Produto (`TL`): `163f` (`5,433 s`) — número primo.
     - Painel Prova Social / CTA (`TR`): `108f` (`3,600 s`) — relógio mestre (`4 × 108f = 432f` @ `~133,33 BPM`, subdividido em `43f + 24f + 41f`).
     - Painel Hardware / Velocidade (`BL`): `82f` (`2,733 s`) — `4f + 35f + 13f + 30f`.
     - Painel Mascote / Metáfora (`BR`): `111f` (`3,700 s`) — `21f + 42f + 22f + 26f`.
   - Resultado: o olhar salta continuamente entre picos visuais dessincronizados sem nunca cair em cortes robóticos simultâneos.

Consulte o detalhamento matemático e a decupagem quadro a quadro completa em [references/keyframe-curves-and-rhythm.md](./references/keyframe-curves-and-rhythm.md).

---

## 2. Biblioteca de Curvas de Keyframes (Pronta para Produção)

| # | Assinatura de Curva | Duração (@30fps) | CSS / Framer Motion `cubic-bezier` | After Effects Speed Graph (Out / In) | Uso Canônico |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | **Expo-Out Recede** | `10–12f` (`0,33–0,40s`) | `(0.16, 1.00, 0.30, 1.00)` | Out `5–10%` / In `70–80%` | Entrada de título com recuo de escala (`advanced`), abertura de halos concêntricos |
| **2** | **Hero Sweep → Cruise** | `24f` entrada + drift linear | `(0.18, 0.82, 0.29, 1.00)` → linear | Out `15%` / In `70%` com piso `> 0%` | Varredura diagonal de hardware 3D (iPhone) que desacelera `25:1` mas nunca para totalmente |
| **3** | **Fast–Slow–Fast S-Curve** | `76f` (`25f` + `23f` + `28f`) | Entrada `(0.14, 0.88, 0.25, 1.00)` → Saída `(0.76, 0.24, 1.00, 0.85)` | Picos altos nas bordas, platô baixo central (`2:1` a `3:1`) | Passagem de objeto 3D escultural em estúdio escuro (`BL` monolith) para exibir reflexos especulares no centro |
| **4** | **Linear-to-Feather Counter** | `13f` (`0,40s`) | `(0.25, 0.46, 0.45, 0.94)` | Out `15–20%` / In `65–75%` | Contadores numéricos (`TOP 10→50`): velocidade constante na 1ª metade, freio macio nos últimos 3 dígitos |
| **5** | **Scroll Brake + Spring Overtake** | `18f` freio + `4f` salto | Freio `(0.12, 0.85, 0.15, 1.00)`; Salto `(0.34, 1.35, 0.64, 1.00)` | Freio Out `15%` / In `88%`; Salto spring `k=420, d=26` | Desaceleração de lista com motion blur direcional seguida de ultrapassagem para `#1` |
| **6** | **Weighted Drop + Micro-Rebound** | `18–20f` (`0,60–0,67s`) | `(0.22, 1.12, 0.36, 1.00)` (overshoot `~6%`) | Spring `stiffness: 260, damping: 20, mass: 1.1` | Queda física de mascote/moeda 3D com rebote contido (nunca gelatinoso) → flutuação senoidal |
| **7** | **Gravity Portal Plunge** | `9–15f` (`0,30–0,50s`) | `(0.55, 0.05, 0.85, 0.25)` | Out `65–75%` / In `0%` | Queda acelerada por gravidade em direção a portais ou saída pela borda inferior |
| **8** | **Stepped Tempo-Copy + 1f Drop-Snap** | `1f–4f` / palavra | `steps(1, end)` + snap `(0.22, 1.00, 0.36, 1.00)` | Hold keyframes (`Ctrl+Alt+H`) + offset Y `+8px` por `1–3f` | Onomatopeia rítmica: texto de velocidade em `1f/1f/2f`; texto cadenciado em `3f/3f/4f/3f` |

Tokens prontos em TypeScript (Framer Motion, CSS, GSAP, Remotion) em [examples/motion-tokens.ts](./examples/motion-tokens.ts).

---

## 3. Direção Visual, Paleta & Contraste de 4 Materiais

Use **uma única família cromática** (Azul Cobalto Elétrico + Periwinkle/Lavanda + Preto Absoluto + Branco Puro) para unificar **4 linguagens de renderização contrastantes** sem ruído visual:

- **Paleta Exata (Extraída dos Quadros 4K)**:
  - Gradiente Periwinkle Editorial (`TL` & `BR`): `#516BF4` (topo) → `#7E91F6` (meio) → `#A9B7F7` (base).
  - Campo Cobalto Halftone (`TR`): `#2C5AFD` / `#3055FB` com retícula Ben-Day de destaque `#7594FF`.
  - Vazio Obsidiana & Safira Anodizada (`BL`): `#000000` (fundo), `#050A18` (glow ambiente sutil), `#000832` (sombra) → `#002986` (corpo) → `#5383E6` / `#E4F1FF` (especular de chanfro).
  - Acentos Semânticos UI: `#FFFFFF` (texto/cards), `#22DF58` (PnL/alta), `#E8452A` (velas de baixa), medalhas ouro/prata/bronze.
- **Os 4 Pipelines Mistos**:
  1. **Vetor Flat Editorial**: candlesticks translúcidos, anéis concêntricos, estrelas de 4 pontas (`✦`), portais elípticos planos.
  2. **Print Halftone 3D**: objeto 3D (troféu) filtrado em retícula óptica de pontos Ben-Day modulada pela iluminação.
  3. **Hardware PBR Studio**: titânio acetinado + vidro OLED (`TL`) e blocos metálicos chanfrados com softboxes lineares sobre preto absoluto (`BL`).
  4. **Toon / Cel Matte-Satin 3D**: mascote/moeda sem reflexos especulares distrativos para leitura instantânea como ícone vivo (`BR`).
- **4 Vozes Tipográficas**: Neo-grotesk leve em minúsculas com tracking apertado `-0.035em` (editorial), wordmark geométrico bold (`fomo`), display condensado ultra-bold caixa alta (CTA competitivo) e sans-serif médio com `tabular-nums` (dados financeiros ao vivo sem jitter horizontal).

---

## 4. Composição, Enquadramento & Linguagem de Câmera

- **Regra do Tabuleiro sem Bordas (`0px gutter`)**: Em split-screen 2×2, pareie fundos claros na diagonal principal (`TL` + `BR` lavanda) e fundos de alto impacto na diagonal oposta (`TR` cobalto halftone + `BL` preto absoluto). Isso trava a separação visual **sem linhas divisórias**.
- **Simetria Central + Diagonais de Tensão**: Toda frase/hero repousa no centro óptico com amplo espaço negativo; a energia direcional vem de eixos diagonais (`~35–38°` Dutch roll no iPhone, `~35°` no troféu, deslocamento diagonal no monólito, eixo topo-esquerdo → base-direita nos portais).
- **Lentes Virtuais & Profundidade**:
  - Produto/Hardware (`TL`/`BL`): **teleobjetiva limpa (`65–100mm`)** — baixa distorção de perspectiva, zero desfoque de profundidade (DOF) artificial, bordas nítidas em 4K.
  - UI 3D em Ação (`TR`): **perspectiva moderada (`35–50mm`)** com inclinação X (`~70° → 0°` ou `15°` em scroll rápido) + separação real em eixo Z da linha ativa `(You)` projetando-se `~10%` além das bordas da tabela, seguido de **punch-in axial seco (`2,2×`)**.
  - Palco Lúdico (`BR`): **50–65mm quase-ortográfico**, câmera travada; escala do objeto e planos elípticos inclinados comunicam o espaço 3D.
- **Disciplina de Motion Blur**: **100% seletivo**. Aplique blur direcional forte (`180°–270°`) *apenas* em fundos de alta velocidade (scroll do leaderboard, reentrada rápida do celular) mantendo o sujeito principal (card `(You)`, texto, moeda) cristalino.

Consulte o guia completo de direção de arte, shaders, iluminação e câmeras em [references/visual-composition-camera.md](./references/visual-composition-camera.md).

---

## 5. Conceitos Criativos & Narrativa Lúdica

Aplique pelo menos **3 destes 5 dispositivos conceituais** em qualquer vídeo de produto neste estilo:
1. **Literalização Física de Jargão**: transforme termos abstratos em ações físicas (ex.: moeda que *empurra e separa fisicamente* as palavras `spread` e `your`; mergulho em portal no chão para `entries` e ejeção pelo teto para `and exits`).
2. **Eco Macro → Micro**: faça elementos gráficos gigantes que varrem a tela (`candlesticks` translúcidos ocluindo `advanced`) colapsarem diretamente no micro-ícone ao lado do título seguinte (`perps tools`).
3. **Fantasia em Primeira Pessoa (`(You)`)**: coloque o espectador dentro da UI como protagonista destacado em plano Z superior ultrapassando rivais até o `#1`.
4. **Onomatopeia Tipográfica**: combine a velocidade de aparição das palavras com o significado da frase (`Trade BNB at full speed` dispara em `4f`; `Built to set the pace` marca o passo em `13f`).
5. **Dados Vivos Dentro de Objetos em Movimento**: jamais cole telas estáticas em mockups 3D — anime o ticker de preço (`+$0,030/quadro`) e o gráfico de velas **quadro a quadro** enquanto o aparelho desliza em 3D.

---

## 6. Procedimento de Execução & Validação

### Ao dirigir ou codar um novo vídeo/animação neste estilo
1. **Defina a arquitetura temporal**: fixe `30 FPS CFR`; se for multi-painel, escolha durações quase-coprimas e sincronize o painel de CTA ao BPM da trilha.
2. **Monte a hierarquia cromática e de materiais**: escolha 1 cor primária saturada + 1 gradiente pastel derivado + `#000000` + `#FFFFFF`, distribuindo os 4 estilos de render em contraste diagonal.
3. **Importe os tokens de curva**: use [examples/motion-tokens.ts](./examples/motion-tokens.ts) para configurar easings, springs e cadências de texto em degraus.
4. **Coreografe micro-detalhes**: adicione sparkles `✦` de 4 pontas nas pontuações de impacto, 1f baseline drop-snap nas segundas palavras e dados vivos `tabular-nums` dentro de containers 3D.
5. **Valide o resultado**:
   - Confira `0` quadros mortos no vídeo final (sempre há drift, brilho, ticker ou partículas ativas).
   - Verifique legibilidade instantânea de cada painel em isolamento e no mosaico completo.
   - Valide que o motion blur só aparece em camadas de alta velocidade (nunca borrando tipografia de leitura).

### Ao analisar um novo vídeo de referência com FFmpeg
Execute o script reutilizável [scripts/extract_and_analyze_fps.py](./scripts/extract_and_analyze_fps.py) para inspecionar `r_frame_rate`/`avg_frame_rate`, validar CFR vs VFR, extrair todos os quadros no FPS original (`-fps_mode passthrough`), gerar folhas de contato 6×6 rotuladas e medir curvas de energia de movimento:

```bash
python .agents/skills/playful-fintech-motion-direction/scripts/extract_and_analyze_fps.py <caminho_video.mp4> --out <pasta_saida>
```
