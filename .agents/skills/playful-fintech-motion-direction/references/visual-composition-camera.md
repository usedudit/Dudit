# Bíblia de Direção Visual, Composição, Conceitos e Câmera

Guia tático de direção de arte, shaders, iluminação, lentes virtuais, enquadramento e storytelling visual derivado da análise em 4K nativo (`3840 × 2160`) do filme de produto `fomo`.

---

## 1. Sistema Cromático & Matriz de Contraste Diagonal

O vídeo prova que **disciplina cromática extrema** permite misturar 4 estéticas completamente distintas em tela simultânea sem poluição visual.

### Paleta Exata (Amostrada Diretamente dos Quadros 4K)
| Token | Hex | Onde Atua | Função Visual |
| :--- | :--- | :--- | :--- |
| `periwinkleTop` | `#516BF4` | Topo do gradiente (`TL`, `BR`) | Calma editorial luminosa |
| `periwinkleMid` | `#7E91F6` | Centro do gradiente (`TL`, `BR`) | Campo neutro para texto branco puro |
| `periwinkleBottom` | `#A9B7F7` | Base do gradiente (`TL`, `BR`) | Transição suave que destaca objetos escuros/cobalto |
| `cobaltHalftone` | `#2C5AFD` / `#3055FB` | Fundo e retícula (`TR`) | Energia competitiva e saturação máxima |
| `cobaltHalftoneLight` | `#7594FF` | Pontos iluminados do troféu (`TR`) | Profundidade gráfica sem competir com a tipografia |
| `obsidianVoid` | `#000000` | Estúdio escuro (`BL`), OLED (`TL`) | Âncora de contraste máximo para o mosaico |
| `ambientNavyGlow` | `#050A18` | Canto superior direito (`BL`) | Respiro espacial sutil impedindo "buraco morto" |
| `sapphireShadow` | `#000832` | Chanfros internos / AO (`BL`) | Peso metálico entre placas |
| `sapphireBody` | `#002986` | Corpo anodizado (`BL`) | Saturação luxuosa de hardware |
| `sapphireSpecular` | `#5383E6` → `#E4F1FF` | Reflexo de softbox nas quinas (`BL`) | Sensação tátil de velocidade e precisão |
| `mascotIndigo` | `#4053F7` | Face da moeda `fomo` (`BR`) | Leitura instantânea como ícone vetorial 3D |
| `pureWhite` | `#FFFFFF` | Tipografia, cards UI, aro da moeda, `✦` | Clareza cirúrgica e contraste AAA |
| `bullishMint` | `#22DF58` / `#38F570` | PnL positivo, velas de alta, seta `▲` | Acento semântico financeiro |
| `bearishCoral` | `#E8452A` | Velas de baixa (`TL`) | Contraponto de autenticidade de mercado |

### Matriz de Tabuleiro sem Bordas (`0px Gutter`)
```text
┌───────────────────────────┬───────────────────────────┐
│ TL: Gradiente Lavanda     │ TR: Cobalto Halftone +    │
│ (#516BF4 → #A9B7F7)       │ Cards Brancos (#2C5AFD)   │
│ + iPhone Escuro 3D        │ + Display Ultra-Bold      │
├───────────────────────────┼───────────────────────────┤
│ BL: Obsidiana (#000000)   │ BR: Gradiente Lavanda     │
│ + Monólito Safira PBR     │ (#516BF4 → #A9B7F7)       │
│ + Sans Médio Branco       │ + Moeda Cel-Shaded 3D     │
└───────────────────────────┴───────────────────────────┘
```
- **Por que funciona sem divisórias**: os dois quadrantes luminosos lavanda ocupam a **diagonal principal** (`TL` + `BR`), enquanto os dois quadrantes de alto contraste (`TR` azul saturado / branco + `BL` preto absoluto) ocupam a **diagonal oposta**. Em qualquer instante, toda aresta compartilhada tem salto claro de luminância ou croma.

---

## 2. Os 4 Pipelines de Material & Iluminação

Misturar texturas e shaders cria a assinatura "premium + divertido" sem usar ruído ou film grain sujo:

1. **Vetor 2D Translúcido Editorial (`TL` velas/halos, `BR` portais/feixes)**
   - Preenchimentos sem contorno, opacidade em camadas (`15%–45%`), gradientes lineares limpos e partículas **estrela-diamante de 4 pontas (`✦`)** em branco puro `100%`.
   - Zero drop-shadow; a hierarquia vem exclusivamente da sobreposição em Z (ex.: pavio da vela passando *na frente* de `advanced`).
2. **Óptica Ben-Day Halftone 3D (`TR` troféu & fundo)**
   - Um objeto 3D metálico rotacionando é pós-processado por um filtro de retícula de pontos circulares uniformes onde o **diâmetro do ponto** responde à luminância especular do 3D.
   - Efeito: conecta o mundo 3D ao design gráfico impresso/editorial, garantindo que o fundo nunca brigue com o branco sólido da fonte condensada.
3. **Hardware PBR Studio (`TL` iPhone + `BL` Monólito 4-Placas)**
   - **iPhone (`TL`)**: chassi titânio/alumínio azul-ardósia acetinado + vidro frontal de alto IOR capturando uma faixa diagonal suave de softbox azul-lavanda + tela OLED preto absoluto emitindo luz própria.
   - **Monólito (`BL`)**: 4 placas retangulares de cantos super-arredondados empilhadas com sulcos estreitos de **ambient occlusion profundo (`#000832`)**; iluminação de **strip-softboxes lineares superiores** desenhando fitas especulares contínuas que patinam pelos chanfros durante a passagem.
4. **Toon / Matte-Satin Character 3D (`BR` Moeda `fomo`)**
   - Face frontal azul índigo fosca sem reflexos de ambiente + extrusão cilíndrica branco puro + olhos ovais grandes com pupilas quadradas arredondadas preto fosco olhando de lado.
   - A ausência de reflexo metálico faz o mascote ler como **emoji/ícone vivo em 3D** mesmo em movimentos rápidos de 9 quadros.

---

## 3. Sistema Tipográfico (4 Vozes Coordenadas)

| Papel | Estilo / Família Referência | Caixa & Peso | Tracking & Regra |
| :--- | :--- | :--- | :--- |
| **Editorial Minimalista (`TL`, `BR`)** | Neo-Grotesk geométrica (Neue Haas Grotesk / Helvetica Neue / Inter) | Minúsculas, Light/Regular (`300–400`) | `-0.035em`; sempre branco `#FFFFFF` puro sem sombra |
| **Marca / Wordmark (`TL`)** | Geométrica Bold (`fomo`) | Minúsculas, Bold (`700`) | Tracking fechado; os `o` circulares ecoam os olhos da moeda mascote |
| **Impacto Competitivo (`TR`)** | Condensed Display Grotesk (Helvetica Condensed Black / Dharma / Druk) | CAIXA ALTA, ExtraBold/Black (`800–900`) | Leading comprimido (`0.92–0.96`); centralizado no contador, alinhado à esquerda no lockup de 2 linhas |
| **Precisão Tech & Dados (`BL`, UI)** | Neo-Grotesk limpa (Inter / SF Pro) | Sentence case, Medium (`500`) + `font-variant-numeric: tabular-nums` | Obrigatório `tabular-nums` em `$69.147`, `+$484,221.93` e `2.493B` para evitar vibração horizontal quadro a quadro |

### Micro-Gramática de Entrada Tipográfica
- **Par de Palavras com Drop-Snap (`1f–3f`)**: palavra 1 entra seca na linha central; palavra 2 surge `1f` depois deslocada `6–14px` para baixo e sobe suavemente para a linha de base (`perps tools`, `spread your`, `TOP 10`, `GET REWARDED`).
- **Antecipação de Kerning (`1f`)**: antes de trocar de frase (`perps tools` → `now on fomo`), um leve afastamento horizontal de `1f` antecipa a expansão do novo lockup.

---

## 4. Linguagem de Câmera & Encenação Espacial

| Cena / Arquétipo | Lente Virtual (Eq. 35mm) | Movimento de Câmera | Profundidade & Enquadramento |
| :--- | :--- | :--- | :--- |
| **Produto Hero em Tela (`TL` iPhone)** | `65–85mm` tele curta | Rolagem Dutch fixa `~35–38°` CCW; objeto executa varredura diagonal e cruzeiro contínuo | Sem DOF artificial; tela 100% legível em 4K; linhas diagonais guiam o olhar para o preço ao vivo |
| **Prova Social / Ranking (`TR`)** | `35–50mm` (3D tilt) → Ortográfico 2D | Inclinação X (`70° → 0°`) na entrada + **corte seco punch-in axial `2.2×`** no `#1` | Separação real em Z: o card `(You)` tem `~110%` da largura da tabela + sombra difusa `rgba(0,15,80,0.22)` |
| **Hardware Escultural (`BL`)** | `85–100mm` macro estúdio | Câmera travada em 3/4 baixo; o próprio objeto realiza curva S espacial | Compressão teleobjetiva valoriza o paralelismo das 4 placas chanfradas; 0% camera shake |
| **Palco Lúdico (`BR`)** | `50–65mm` quase-ortográfico | Câmera 100% travada; espaço 3D sugerido por elipses de chão/teto em perspectiva inclinada | Simetria central para texto + eixo diagonal de portais (topo-esq → chão-esq → teto-dir → base-dir) |

### Regra de Ouro do Motion Blur
- **NÃO ative motion blur global** em toda a composição.
- Ative blur de obturador direcional (`180°–270°`) **exclusivamente** nas camadas de altíssima velocidade que contrastam com um sujeito estacionário nítido:
  1. Linhas do leaderboard rolando atrás do card travado `0x19... (You)` (`TR`).
  2. Reentrada rápida rotacional do iPhone em transição de loop (`TL`).
- Em ações toon/gráficas (`BR`), substitua o blur realista por **colunas de luz translúcidas verticais** que acompanham a largura da moeda e desaparecem suavemente em `3–4f` após o impacto.

---

## 5. Playbook de Conceitos Criativos (Adaptável a Qualquer Produto)

1. **Verbo → Física Literal**: liste os 3 verbos principais do produto (ex.: *spread*, *enter*, *exit*, *boost*, *split*, *sync*) e faça o mascote ou objeto da marca executar fisicamente o verbo sobre as próprias letras na tela.
2. **Escalabilidade de Ícone (Macro → Micro)**: introduza uma metáfora visual em escala arquitetônica ocupando 100% da tela e colapse-a no frame seguinte para um ícone de `24px` ao lado do nome da feature.
3. **Protagonismo `(You)`**: em qualquer demo de ranking, feed, carteira ou dashboard, destaque o usuário com rótulo `(You)` em camada Z elevada vencendo perfis fictícios temáticos com personalidade.
4. **Tempo como Significado**: se a frase fala de velocidade (`at full speed`), revele em `4f` (`133ms`); se fala de controle/ritmo (`to set the pace`), desacelere para `13f` (`433ms`).
5. **Tela Viva em Movimento**: anime números e gráficos dentro de mockups 3D quadro a quadro em 30 FPS — o olho humano detecta instantaneamente a diferença entre um print estático colado no telefone e um produto vivo.
