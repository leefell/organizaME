# organizaME: tokens visuais

Fonte única para a Brasa (frontend). Cada tema é um bloco de CSS custom properties sob `[data-theme="..."]` em `src/theme/tokens.css`, exposto ao Tailwind 4 via `@theme inline`. Contrastes abaixo foram medidos (WCAG).

## Princípio

O único elemento ousado do app é a **história**: tela cheia, cor saturada, tipografia enorme. Todo o resto é quieto: fundo liso, listas sem caixas, tipografia carregando a hierarquia. Nada de cards idênticos com sombra, nada de rótulos em CAIXA ALTA espaçada, nada de ícone decorativo ao lado de cada título.

## Tipografia

- Família única: **Familjen Grotesk** (`@fontsource/familjen-grotesk`, pesos 400, 500, 600, 700), fallback `system-ui`.
- Números sempre com `font-variant-numeric: tabular-nums`.
- Escala (px / line-height / peso):
  - `caption` 13 / 18 / 500
  - `body` 16 / 24 / 400
  - `body-strong` 16 / 24 / 600
  - `title` 20 / 26 / 600
  - `heading` 28 / 32 / 700, letter-spacing −0.01em
  - `figure` 48 / 48 / 700, letter-spacing −0.03em (o "livres" de Hoje; 64 no desktop)
  - `story` 40 / 42 / 700, letter-spacing −0.02em (manchete das histórias; 56 no desktop)
- Sentence case em tudo. Ênfase vem de peso e tamanho, nunca de cor numa palavra solta.

## Espaço e forma

- Espaçamento em múltiplos de 4: 4, 8, 12, 16, 20, 24, 32, 48, 64. Margem lateral no celular: 20.
- Raios por hierarquia (não um raio para tudo):
  - campo de lançamento e fichas: pílula (`9999px`)
  - bottom sheet: 28 só nos cantos de cima
  - botões: 14
  - linhas de lista: 0 (separadas por espaço e por uma linha `--line` de 1px, sem caixa)
  - anéis de história: círculo, anel de 2.5px
- Sombra só em elementos que flutuam (sheet, campo fixo): `0 12px 32px -12px var(--shadow)`.

## Temas

Rodada 2 (2026-11-20): Musgo saiu; **Pimenta** é o escuro padrão; o Leite foi limpo (menos marrom e oliva). Um `musgo` antigo guardado no aparelho vira `pimenta`. Contrastes medidos (WCAG) e testados em `src/theme/tokens.test.ts`.

| token | Pimenta (escuro, padrão) | Neon 86 | Leite (claro) |
|---|---|---|---|
| `--bg` | `#000000` | `#1A0B2E` | `#FAF8F5` |
| `--surface` (sheet, campo) | `#111111` | `#26113F` | `#FFFFFF` |
| `--surface-2` (hover, chip) | `#1C1C1C` | `#341A55` | `#F0ECE6` |
| `--ink` | `#F4F1EA` (18.6:1) | `#FFE9F6` (16.1:1) | `#1A1A1A` (16.4:1) |
| `--ink-soft` | `#A8A39A` (8.4:1) | `#C9A6D9` (8.8:1) | `#5C5853` (6.7:1) |
| `--line` | `#262626` | `#45246A` | `#E7E2DA` |
| `--accent` (preenchimento) | verde-pimenta `#4ADE80` | `#FF3EA5` | `#C8431F` |
| `--on-accent` | `#000000` (12.1:1) | `#1A0B2E` (5.7:1) | `#FFFFFF` (4.9:1) |
| `--accent-ink` (texto/link) | `#4ADE80` | `#FF3EA5` | `#A8381A` |
| `--expense` (despesa e alerta) | vermelho-pimenta `#FF5C52` (6.9:1) | `= --ink` | `= --ink` |
| `--chart-in` (gráfico: entrou) | `#25B06A` | `#1598B4` | `#2E7D4F` |
| `--chart-out` (gráfico: saiu, gasto) | `#E8463C` | `#EE4A9E` | `#C8431F` |
| `--shadow` | `rgba(0,0,0,.8)` | `rgba(255,62,165,.25)` | `rgba(26,26,26,.18)` |

`system` alterna Leite/Pimenta por `prefers-color-scheme`.

`--chart-in` e `--chart-out` foram validados com o script da skill dataviz (`validate_palette.js`: faixa de luminosidade, croma, separação para daltonismo e contraste com o fundo). No Pimenta e no Neon a separação para deuteranopia fica entre 6 e 8, o que só é aceitável com codificação secundária: os gráficos sempre têm legenda, rótulos diretos e posição fixa (entrou à esquerda, saiu à direita).

### Paleta das histórias (`--story-0..4` e `--on-story-0..4`)

| índice | Pimenta | texto | Neon 86 | texto | Leite | texto |
|---|---|---|---|---|---|---|
| 0 | Malagueta `#E5383B` | `#000000` (5.0) | Rosa `#FF3EA5` | `#1A0B2E` (5.7) | Tomate `#C8431F` | `#FFF6EC` (4.6) |
| 1 | Jalapeño `#4ADE80` | `#000000` (12.1) | Pôr do sol `#FF8A3D` | `#1A0B2E` (7.9) | Manga `#F2A541` | `#23301A` (6.8) |
| 2 | Habanero `#FF8A1F` | `#000000` (8.9) | Violeta `#7B2FF7` | `#FFE9F6` (5.1) | Goiaba `#E86F8E` | `#2A1020` (6.0) |
| 3 | Cambuci `#FFD23F` | `#000000` (14.5) | Água `#00D1C1` | `#1A0B2E` (9.6) | Oliva `#4F6B2A` | `#FFF6EC` (5.7) |
| 4 | Caiena `#9D1F3A` | `#FFF4EC` (7.2) | Ouro `#FFC94A` | `#1A0B2E` (12.1) | Mirtilo `#4A4E9C` | `#FFF6EC` (6.9) |

No Neon 86, o fundo das histórias usa um degradê de pôr do sol **só no terço de baixo** (`--story-n` sólido até 66,67%, depois → `#7B2FF7` a 70%), exposto como `--story-fill-n`; nos outros temas `--story-fill-n` é a cor lisa. Manchete e detalhe ficam sempre na área sólida de cima. O botão de ação da história (embaixo) tem fundo sólido próprio, `--surface` com texto `--ink`, para manter AA sobre o degradê. O anel de não vista ganha um brilho (`box-shadow` com `--story-0`, token `--ring-glow`). É o único tema com degradê.

### Receita e despesa

Despesa: valor em `--expense` com sinal `−` (no Pimenta, vermelho-pimenta; no Leite e no Neon, a própria tinta: o sinal e o peso carregam o sentido). Receita: valor em `--accent-ink` com sinal `+` e peso 600. Pendente e projetado: `--ink-soft`, com rótulo "previsto" ou "pendente" em `caption`. Alertas ("passou da meta") também em `--expense`.

### Gráficos do mês

Ritmo do mês (linha de 2 px em `--chart-out`; mês passado tracejado em `--ink-soft`), gasto por categoria (barras finas em `--chart-out`, traço da meta em `--ink`), últimos 6 meses (pares de barras `--chart-in`/`--chart-out` com o que sobrou em texto) e calendário (tom único `--chart-out` misturado à superfície em 4 degraus, teto de 60% para o número do dia em `--ink` manter AA). Grade e eixos em `--line`, valores sempre em tinta, nunca na cor da série. Nada anima ao carregar; só a troca de mês desliza.

## Movimento (`src/motion/springs.ts`, biblioteca `motion`)

- `snappy` `{ type: 'spring', stiffness: 520, damping: 38 }`: fichas, toggles, marcar como pago.
- `gentle` `{ type: 'spring', stiffness: 260, damping: 30 }`: sheet, troca de mês, abrir história.
- `bouncy` `{ type: 'spring', stiffness: 480, damping: 22 }`: item novo voando do campo para a lista; botão de enviar ao toque.
- Toque em botão: `scale 0.94` com `snappy`.
- Transição compartilhada (`layoutId`): anel → história; ficha de valor → linha da lista.
- Nada anima ao carregar a página, exceto o brilho do anel não visto (pulso de 2.4 s, opacidade 0.6↔1).
- `prefers-reduced-motion: reduce`: todas as molas viram fade de 150 ms; sem pulso.

## Texto de interface

- Botões dizem a ação: "Lançar", "Marcar como paga", "Pagar fatura", "Desfazer".
- Erros dizem o que fazer: "Faltou o valor. Ex.: 32 almoço".
- Vazio convida: Hoje sem lançamentos → "Nada lançado hoje. Escreva aqui embaixo, tipo 32 almoço."
