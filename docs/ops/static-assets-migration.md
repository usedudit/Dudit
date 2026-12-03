# Migração dos assets estáticos: R2 → `public/images`

Assets de UI que eram servidos por `https://img.dudit.com.br/static/...` agora
vivem em `public/images/...` e são servidos pelo próprio app.

## O que mudou

- **UI/brand** (logos, mascotes, ícones de pagamento/transportadora, selos,
  banners padrão, categorias, ilustrações, screenshots de ajuda): local.
- **Conteúdo de usuário** (fotos de produtos, logo/banner de loja, avatares,
  vídeos, anexos, documentos privados do ERP): continua no R2, sem mudanças.

Mapeamento: `static/X` → `/images/X`.

## Scripts

```bash
npm run assets:sync       # espelha static/ do R2 em public/images (somente leitura)
npm run assets:optimize   # redimensiona/comprime mantendo nome e formato
npm run assets:verify     # confere se todo /images/... referenciado existe
```

- `assets:sync` não sobrescreve arquivos existentes. Use `--force` para baixar
  de novo do R2.
- `assets:optimize` só grava quando o ganho é maior que 2%.
- `assets:verify` sai com erro se encontrar referência quebrada. As 59
  screenshots de ajuda em `public/images/screens/` que nunca existiram no R2
  são listadas como pendência e não bloqueiam.

## Cache

- `/images/:path*` responde com `max-age=604800, stale-while-revalidate=86400`
  (7 dias). Os nomes são estáveis, então um logo atualizado não fica preso por
  um ano no navegador.
- O service worker (`app/sw.ts`) faz Cache First de imagens locais por 30 dias e
  precacha `Logo.png` + `mascots/Ops.png` para a página offline.
- Ao trocar um asset de marca, se quiser invalidação imediata, adicione `?v=N`
  na referência (como já é feito nos ícones do PWA).

## Valores antigos no banco

`getR2ImageUrl` reescreve automaticamente URLs antigas
`https://img.dudit.com.br/static/...` para `/images/...`
(`rewriteLegacyStaticUrl`), então registros antigos continuam funcionando.

## Cloudflare (recomendado por 30–60 dias)

Enquanto houver HTML cacheado, e-mails antigos ou links externos apontando para
o CDN, configure um Redirect Rule no Cloudflare:

- **Quando**: `hostname = img.dudit.com.br` e `path` começa com `/static/`
- **Então**: redirect 301 para `https://dudit.com.br/images/<resto do path>`

Depois desse período, o prefixo `static/` pode ser removido do bucket.

## Rollback

Os arquivos continuam no R2. Para voltar atrás, reverta o commit da migração;
o código volta a apontar para `img.dudit.com.br/static/...`.
