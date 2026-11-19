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

| token | Leite (claro) | Musgo (escuro) | Neon 86 |
|---|---|---|---|
| `--bg` | `#FBEEE4` | `#172012` | `#1A0B2E` |
| `--surface` (sheet, campo) | `#FFF8F2` | `#1F2A18` | `#26113F` |
| `--surface-2` (hover, chip) | `#F4E1D3` | `#2A3722` | `#341A55` |
| `--ink` | `#23301A` (12.2:1) | `#F6EBDD` (14.3:1) | `#FFE9F6` (16.1:1) |
| `--ink-soft` | `#5E6650` (5.3:1) | `#B5BBA4` (8.5:1) | `#C9A6D9` (8.8:1) |
| `--line` | `#E8D3C3` | `#34422B` | `#45246A` |
| `--accent` (preenchimento) | `#C8431F` | `#F2A541` | `#FF3EA5` |
| `--on-accent` | `#FFF8F2` (4.7:1) | `#23301A` (6.8:1) | `#1A0B2E` (5.7:1) |
| `--accent-ink` (texto/link) | `#A8381A` | `#F2A541` | `#FF3EA5` |
| `--shadow` | `rgba(35,48,26,.25)` | `rgba(0,0,0,.5)` | `rgba(255,62,165,.25)` |

`system` alterna Leite/Musgo por `prefers-color-scheme`.

### Paleta das histórias (`--story-0..4` e `--on-story-0..4`)

| índice | Leite e Musgo | texto | Neon 86 | texto |
|---|---|---|---|---|
| 0 | Tomate `#C8431F` | `#FFF6EC` (4.6) | Rosa `#FF3EA5` | `#1A0B2E` (5.7) |
| 1 | Manga `#F2A541` | `#23301A` (6.8) | Pôr do sol `#FF8A3D` | `#1A0B2E` (7.9) |
| 2 | Goiaba `#E86F8E` | `#2A1020` (6.0) | Violeta `#7B2FF7` | `#FFE9F6` (5.1) |
| 3 | Oliva `#4F6B2A` | `#FFF6EC` (5.7) | Água `#00D1C1` | `#1A0B2E` (9.6) |
| 4 | Mirtilo `#4A4E9C` | `#FFF6EC` (6.9) | Ouro `#FFC94A` | `#1A0B2E` (12.1) |

No Neon 86, o fundo das histórias usa um degradê de pôr do sol **só no terço de baixo** (`--story-n` sólido até 66,67%, depois → `#7B2FF7` a 70%), exposto como `--story-fill-n`; nos outros temas `--story-fill-n` é a cor lisa. Manchete e detalhe ficam sempre na área sólida de cima. O botão de ação da história (embaixo) tem fundo sólido próprio, `--surface` com texto `--ink`, para manter AA sobre o degradê. O anel de não vista ganha um brilho (`box-shadow` com `--story-0`, token `--ring-glow`). É o único tema com degradê.

### Receita e despesa

Sem verde e vermelho puros. Despesa: valor em `--ink` com sinal `−`. Receita: valor em `--accent-ink` com sinal `+` e peso 600. Pendente e projetado: `--ink-soft`, com rótulo "previsto" ou "pendente" em `caption`.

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
