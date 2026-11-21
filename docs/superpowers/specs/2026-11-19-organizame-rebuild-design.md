# organizaME: reconstrução (design)

Data: 2026-11-19 · Status: rascunho para aprovação

## 1. Intenção e o porquê

organizaME é o app de finanças pessoais de um único usuário (o dono). A primeira versão funcionava, mas foi abandonada: lançar não era difícil, mas **o app não segurava o olho nem criava hábito**. Esta versão existe para ser usada todo dia, por meses.

Dois usos:
- **No celular, na hora:** lançar um gasto em poucos segundos, escrevendo como se fala ("32 almoço").
- **No desktop, com calma:** revisar o mês, navegar entre meses, ver fatura do cartão e contas fixas.

Sucesso: o dono ainda está lançando gastos depois de 2 meses sem esforço consciente.

## 2. Metas, não metas e anti-metas

**Metas**
- Lançamento em texto livre, interpretado por um leitor simples, local, sem IA.
- "Histórias" (telas cheias tipo stories) com algo novo a cada dia, abertas **somente quando o usuário toca** nelas.
- Recorrências (salário, aluguel, assinaturas), parcelamentos, cartão de crédito com fatura (fechamento e vencimento), navegação por mês.
- Login de verdade (sessão no servidor, logout real) com passkey e senha de reserva.
- PWA instalável no celular, com lembrete diário opcional.
- Uma porta preparada para o futuro bot: API autenticada por token que aceita o mesmo texto do campo de lançamento.

**Não metas (agora)**
- IA para interpretar texto. Fica para quando o bot existir.
- Multiusuário, contas compartilhadas, Open Finance, importação de extrato bancário.
- App nativo (Tauri, React Native).

**Anti-metas (seria fracasso mesmo funcionando)**
- Abrir o app e ser jogado em histórias sem pedir.
- Lançar exigir mais de um passo obrigatório além de escrever e confirmar.
- Visual de banco ou de painel SaaS: cards idênticos arredondados, rótulos em CAIXA ALTA espaçados, paleta slate padrão.
- Animação decorativa sem propósito. Movimento existe para responder a uma ação.
- Números errados por fuso horário ou arredondamento.

## 3. Restrições

- Usuário único. Português do Brasil, R$, fuso `America/Sao_Paulo`.
- Hospedagem gratuita ou quase: Vercel (front e funções) + Neon Postgres.
- Dinheiro sempre em **centavos inteiros** (`integer`). Datas de lançamento são `date` local, nunca convertidas para UTC.
- Funciona bem a 360 px de largura e em desktop.

## 4. Abordagens consideradas

**Direção visual** (mostrada em mockups): A. Céu do mês; **B. Histórias (escolhida)**; C. Potes. B foi escolhida porque traz o "sempre há algo novo" das redes sociais que o dono abre todo dia, e o campo de texto do B é o mesmo caminho que o bot usará. Ajuste do dono: as histórias **não** abrem sozinhas.

**Leitura do texto**: (1) leitor simples, local e determinístico (**escolhido pelo dono**); (2) IA via Claude. A IA fica para a fase do bot.

**Como construir** (decisão do Maestro): reconstruir do zero no mesmo repositório em vez de remendar. O código atual tem bugs estruturais (transações de banco falsas, datas em UTC, saldo errado, auth decidida no `localStorage`), e a camada visual inteira será trocada. Do código antigo aproveitam-se só a ideia do schema e os testes de rota como referência.

## 5. Experiência

### 5.1 Tela "Hoje" (celular, tela inicial)

```
┌──────────────────────────────┐
│ (◉)(◉)(○)(○)   ← histórias    │  anéis coloridos = não vistas
│                              │
│ novembro                     │
│ R$ 1.284 livres até dia 30   │  número principal do mês
│ ───────────── hoje ───────── │
│ Almoço        Comer fora  32 │
│ Uber          Transporte 18,40│
│                              │
│ [ 32 almoço              ][↑]│  campo sempre embaixo
└──────────────────────────────┘
```

- Os anéis no topo seguem o padrão do Instagram: colorido enquanto há história não vista, cinza depois. O toque abre o visualizador em tela cheia.
- "Livres" segue o **regime de competência** (decisão do dono): livres = receitas do mês (pagas + pendentes + recorrências de receita ainda não materializadas) − despesas do mês pela **data da compra** (pagas + pendentes + recorrências de despesa ainda não materializadas), **inclusive as feitas no crédito**. Faturas não entram na conta (as compras delas já entraram no mês em que foram feitas); aparecem à parte, como "Fatura de dezembro: R$ 1.430". Cada mês começa do zero, sem saldo herdado. Toque no número abre a explicação do cálculo.
- O campo de texto fica fixo embaixo, como a caixa de mensagem de um chat.

### 5.2 Lançar

1. O usuário escreve e o leitor interpreta enquanto ele digita. Uma prévia aparece acima do campo como "fichas" editáveis: `R$ 32` · `Comer fora` · `hoje` · `Pix`.
2. Se a categoria for incerta, a prévia mostra 2 ou 3 sugestões; um toque escolhe.
3. Enviar (Enter ou ↑) **sempre** salva, num passo só: com a categoria mais provável quando houver sugestão; sem categoria quando não houver palpite nenhum (`category_id` nullable). Lançamentos sem categoria alimentam uma história "Para revisar". A rota do bot segue a mesma regra.
   - Forma de pagamento sem menção no texto = **forma padrão** (configurável em Ajustes). Parcelas sem cartão citado = **cartão de crédito padrão**; com um único cartão, ele é o padrão.
   - Status inicial: pix, débito e dinheiro nascem `paid`; crédito nasce `pending` até a fatura ser paga; qualquer despesa com data futura nasce `pending`.
4. Logo após salvar, o item entra na lista com animação de mola e um retorno aparece por 2 s: "Comer fora: sobram R$ 36".
5. Desfazer fica disponível por 5 s.
6. Um toque numa ficha abre o formulário completo (bottom sheet), para casos raros: nota, status, data distante.

**Leitor simples: o que ele entende**
- Valor: `32`, `32,50`, `32.50`, `R$32`, `1.200`, `1,2k`. Com vários números livres, vale o que tem centavos ou R$; senão, o maior. Os outros ficam no título. Número que é palavra-chave ou apelido (ex.: `99`) só vira valor se for o único. `Nx` no início seguido de palavra é quantidade, não parcela (`2x coxinha 12`).
- Tipo: despesa por padrão; receita com palavras como `recebi`, `salário`, `entrou`, `+`.
- Data: `hoje` (padrão), `ontem`, `anteontem`, dia da semana (`segunda` = a última segunda), `dia 5`, `5/11`.
- Parcelas: `10x`, `em 10 vezes`. Isso cria um parcelamento em cartão de crédito. "1200 tv 10x" = **total** de 1.200 em 10 parcelas; "10x de 120" = 120 **cada** (total 1.200). Todas as parcelas são criadas na hora, as futuras como `pending`.
- Forma de pagamento: nomes cadastrados (`nubank`, `pix`, `dinheiro`, `itaú`) e apelidos.
- Categoria: palavras-chave da categoria + **memória aprendida**: cada lançamento confirmado registra as palavras do título → categoria. Vence a categoria com mais ocorrências; empate ou nenhuma ocorrência = sugestões.
- Título: o texto que sobra, limpo das palavras reconhecidas, com a primeira letra maiúscula.
- O leitor é um módulo TypeScript puro em `shared/`, usado no navegador e no servidor (rota do bot). Testes de tabela com dezenas de frases reais.

### 5.3 Histórias

Geradas pelo servidor para o dia, a partir de regras. Mostradas de 3 a 5 por dia, na ordem de prioridade. Cada uma tem cor própria da paleta. Avanço por toque, pausa ao segurar, fechar arrastando para baixo.

Regras iniciais (prioridade decrescente):
1. Conta fixa ou parcela que vence hoje ou amanhã (com botão "Marcar como paga").
2. Fatura do cartão: fecha em ≤ 3 dias, ou está aberta com o total atual.
3. Ontem: total gasto e o maior item.
4. Categoria com maior variação contra a mesma altura do mês passado.
5. Meta de categoria passou de 80%.
6. Dia 1º do mês: resumo do mês anterior (estilo "Wrapped", 3 telas).
7. Sequência: dias seguidos com pelo menos um lançamento.
8. Para revisar: lançamentos sem categoria (com escolha rápida de categoria na própria história).

Se nenhuma regra disparar, não há anéis.

### 5.4 Mês (desktop e celular)

- Navegação entre meses com setas e gesto de deslizar; URL `/mes/2026-11`.
- Seções: resumo (entrou, saiu, livres), lista por dia, categorias (com metas), fatura de cada cartão, recorrências e parcelas do mês.
- No desktop, duas colunas: lista à esquerda, categorias, faturas e recorrências à direita.
- Edição inline; o mesmo bottom sheet do celular vira um painel lateral no desktop.

### 5.5 Outras telas

- **Cartões e formas de pagamento:** nome, apelidos para o leitor, tipo (dinheiro, pix, débito, crédito). Para crédito: dia de fechamento, dia de vencimento e limite (opcional).
- **Recorrências:** título, valor, tipo, categoria, forma de pagamento, dia do mês, início e fim (opcional).
- **Categorias:** nome, cor, emoji, palavras-chave, meta mensal opcional, arquivar.
- **Ajustes:** passkeys, troca de senha, sessões ativas (encerrar), lembrete diário (liga/desliga, horário), tokens de API (criar e revogar), exportar CSV, tema.

### 5.6 Movimento (estilo Apple)

- Molas (spring) em respostas a ações: enviar lançamento, abrir sheet, abrir história, marcar como pago, trocar de mês.
- Transição compartilhada: o anel da história se expande até a tela cheia; o item novo "voa" do campo para a lista.
- Nada anima sozinho ao carregar a página, exceto o anel de história não vista (brilho sutil).
- `prefers-reduced-motion`: troca molas por fades curtos.
- Biblioteca: `motion` (antiga framer-motion), usada com moderação.

### 5.7 Identidade visual (proposta do Maestro, refinada na fase de UI)

- Tipografia: **Familjen Grotesk** em tudo, com números tabulares; títulos das histórias grandes e pesados.
- Paleta das histórias (uma cor por história): Tomate `#E4572E`, Manga `#F2A541`, Goiaba `#E86F8E`, Oliva `#4F6B2A`, Mirtilo `#4A4E9C`.
- **Temas pré-definidos** (pedido do dono), trocados em Ajustes. Cada tema define fundo, superfícies, tinta, cor de destaque e a paleta das histórias:
  - **Leite** (claro, padrão): fundo `#FFF6EC`, tinta `#2A1F14`.
  - **Musgo** (escuro): fundo `#1E2716`, texto Leite.
  - **Neon 86** (comemorativo): rosa-choque, roxo e pôr do sol em néon, inspirado no clima do lançamento do GTA 6. Nome, cores e arte são originais: sem logos, fontes ou arte do jogo.
  - Opção "seguir o sistema" alterna entre Leite e Musgo.
  - Implementação: temas como conjuntos de CSS custom properties sob `[data-theme]`; adicionar um tema = adicionar um arquivo de tokens. Todo tema precisa passar contraste WCAG AA.
- Receita e despesa não usam verde e vermelho puros: o sinal e o peso tipográfico carregam o sentido; a cor é secundária.
- Os tokens finais (escala tipográfica, espaçamento, raios por hierarquia) ficam num `docs/design/tokens.md` antes da implementação das telas.

## 6. Arquitetura

- **Repositório único**, reconstruído numa branch `rebuild`; o código antigo é removido nela.
- `src/`: React 19 + Vite + TypeScript, React Router, TanStack Query (cache e atualização otimista), `motion`, Tailwind 4 com tokens próprios, `vite-plugin-pwa` (instalável, cache da casca, fila offline de lançamentos).
- `shared/`: schemas Zod (contrato da API), o leitor de texto e as regras de dinheiro e data (parcelas, fatura, recorrência). Puro e testável.
- `server/`: app Hono; `api/[[...route]].ts` é a única função Vercel que monta o Hono.
- Banco: Neon Postgres + Drizzle ORM com migrations versionadas (`drizzle-kit`), aplicadas no deploy. Transações reais com um único client (driver serverless do Neon via WebSocket/Pool).
- Testes: Vitest (shared e rotas com banco de teste) e Playwright (fluxos principais em largura de celular e desktop).
- CI no GitHub Actions: lint, typecheck, testes; preview e produção na Vercel.
- Bancos: produção num banco Neon novo. Cada preview da Vercel usa um **branch do Neon** próprio (integração Neon + Vercel), e as migrations rodam nesse branch, nunca em produção. Desenvolvimento local usa outro branch do Neon ou Postgres local, via `DATABASE_URL`.

## 7. Modelo de dados (resumo)

- `categories`: id, name, color, emoji, keywords text[], monthly_budget_cents nullable, archived_at.
- `payment_methods`: id, name, kind (`cash|pix|debit|credit`), aliases text[], closing_day, due_day, limit_cents (crédito), archived_at.
- `transactions`: id, title, amount_cents (>0), kind (`income|expense`), date (date local), category_id (nullable), payment_method_id, status (`paid|pending`), note, installment_plan_id, installment_number, recurrence_id, recurrence_month, skipped (bool; ocorrência de recorrência apagada vira `skipped`, não é recriada), statement_month (date, 1º dia do **mês de vencimento** da fatura; só crédito), created_at.
- `settings`: default_payment_method_id, default_credit_card_id, theme, reminder_enabled, reminder_time.
- Banco **novo e vazio**: não há migração de dados do app antigo (decisão do dono).
- `installment_plans`: id, title, total_cents, count, first_date, category_id, payment_method_id.
- `recurrences`: id, title, amount_cents, kind, category_id, payment_method_id, day_of_month, starts_on, ends_on nullable, active.
- `parser_memory`: token, category_id, hits. Atualizada a cada lançamento confirmado.
- `story_views`: story_key, seen_at.
- Auth: `credentials` (hash da senha), `passkeys`, `sessions` (hash do token, expires_at, user_agent, last_seen_at), `api_tokens` (hash, name, last_used_at, revoked_at), `rate_limits` (key, window_start, count), `push_subscriptions`.

## 8. Regras de dinheiro e data

- **Parcelas:** total ÷ n em centavos; a sobra (total mod n) vai somada às primeiras parcelas, 1 centavo cada. A soma sempre fecha. Datas mês a mês a partir da primeira; dia inexistente vira o último dia do mês (31/01 → 28/02 → 31/03).
- **Fatura:** compra em cartão com dia de fechamento F: compra até o dia F (inclusive) entra na fatura que fecha no dia F daquele mês; depois de F, na do mês seguinte. A fatura vence no primeiro `due_day` depois do fechamento e **leva o nome do mês de vencimento** (fecha 28/11, vence 05/12 = "Fatura de dezembro"); `statement_month` guarda esse mês. Fechamento ou vencimento em dia inexistente no mês (29–31) usa o último dia do mês. `statement_month` é calculado ao salvar e recalculado se a data ou o cartão mudar. Parcelas de cartão caem uma por fatura.
- **Pagar fatura:** marca como pagas todas as transações daquela fatura. A fatura não vira uma transação duplicada.
- **Recorrências:** materializadas como transações `pending` só para o **mês atual e anteriores** (a partir de `starts_on`), quando consultados, de forma idempotente (chave única recurrence_id + recurrence_month). Meses futuros mostram uma **projeção virtual** calculada na hora, sem gravar nada; por isso editar uma recorrência muda todos os meses futuros. Apagar uma ocorrência materializada marca `skipped` e ela não volta. Recorrência no crédito recebe `statement_month` como qualquer compra.
- **Livres no mês:** definido em 5.1; a mesma função em `shared/` é usada no servidor e na UI.
- Todas as datas "hoje" são calculadas em `America/Sao_Paulo`.

## 9. Autenticação e segurança

- Senha (bcrypt/argon2) definida no primeiro acesso por um fluxo de setup protegido por `SETUP_TOKEN` de ambiente. Nenhuma senha vive no código ou em variável depois do setup.
- Passkeys (WebAuthn, `@simplewebauthn`) como login principal; a senha fica de reserva.
- Sessão: token aleatório em cookie `HttpOnly; Secure; SameSite=Lax`, hash guardado em `sessions`, expiração deslizante de 30 dias. `GET /api/me` define o estado no front. Logout apaga a sessão no banco.
- Rate limit de login persistido no Postgres.
- Tokens de API (para o bot) com escopo só de lançamento; hash no banco; revogáveis.
- Headers: CSP restrita, HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `frame-ancestors 'none'`.

## 10. Lembrete diário

Web Push (VAPID) + Vercel Cron a cada hora; envia no horário escolhido se ainda não houve lançamento no dia: "Lançou o almoço de hoje?". Toque abre direto no campo. No iPhone, só funciona com o app instalado na tela inicial (iOS 16.4+).

## 11. Rota do bot (só a porta)

`POST /api/v1/entries` com `Authorization: Bearer <token>` e `{ "text": "32 almoço" }`. O servidor roda o mesmo leitor e segue a mesma regra da UI: salva sempre (categoria mais provável, ou sem categoria), e devolve o lançamento salvo com as sugestões alternativas para o bot poder corrigir. Aceita `category_id` explícito. O bot em si fica fora deste escopo.

## 12. Deixado para quem constrói

- Estrutura exata de pastas dentro de `src/`, nomes de componentes, estratégia de cache do service worker.
- Escolha entre bcrypt e argon2 (o que rodar melhor em função Vercel).
- Ajuste fino da prioridade das histórias depois de usar.

## 13. Decisões do Maestro (para o dono conferir)

- Reconstruir do zero na branch `rebuild`, mantendo React + Vite.
- Hono + Drizzle + Neon na Vercel.
- Paleta e fonte da seção 5.7.
- Fórmula de "livres no mês" da seção 5.1.
- Sobra de centavos nas primeiras parcelas; dia 31 vira o último dia do mês.
- Recorrências materializadas sob demanda.
- Setup de senha pelo próprio app, em vez de hash em variável de ambiente.
- Fatura nomeada pelo mês de vencimento; dia 29–31 vira o último dia do mês.
- "1200 tv 10x" = total; "10x de 120" = cada parcela; todas as parcelas criadas na hora.
- Forma de pagamento padrão e cartão padrão configuráveis; status inicial por tipo de pagamento.
- Enter sempre salva; sem palpite, fica sem categoria e vai para a história "Para revisar".
- Recorrências: materializa até o mês atual, projeta o futuro, ocorrência apagada vira `skipped`.
- Um branch do Neon por preview.
- Temas iniciais: Leite, Musgo, Neon 86.

## 14. Decisões do dono

- Direção visual B (Histórias), com histórias abertas só por toque.
- Leitor simples, sem IA.
- Animações no estilo Apple.
- Escopo completo: recorrências, navegação por mês, fatura do cartão.
- Temas pré-definidos, incluindo um comemorativo do GTA 6 (rosa).
- "Livres" pelo regime de competência (compra no crédito pesa no mês da compra).
- Banco novo, sem migrar dados antigos.
