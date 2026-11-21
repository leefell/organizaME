# organizaME Rebuild Implementation Plan

> **For agentic workers:** Executado pelo time Maestri: Alicerce (backend, tarefas A*), Brasa (frontend, tarefas F*), Peneira (revisão, tarefas R*). O Maestro distribui as tarefas e integra. Use superpowers:test-driven-development em todo código de `shared/` e `server/`. Steps em checkbox (`- [ ]`).

**Goal:** Reconstruir o organizaME como PWA de finanças pessoais com lançamento em texto livre, histórias, mês navegável, recorrências, parcelas, fatura de cartão, temas e auth real.

**Architecture:** Um repositório com três raízes de código: `shared/` (TypeScript puro: tipos, schemas Zod, regras de dinheiro e data, leitor de texto), `server/` (app Hono + Drizzle, montado numa única função Vercel em `api/[[...route]].ts`) e `src/` (React 19 + Vite). O front conversa com o back só através da interface `ApiClient`; existe um adaptador em memória (`mock`) para desenvolver telas sem banco e um adaptador `http` para produção.

**Tech Stack:** React 19, Vite 8, TypeScript 6.0, React Router 8, TanStack Query 5, motion, Tailwind 4, vite-plugin-pwa, Hono 4, Drizzle ORM + drizzle-kit, @neondatabase/serverless (prod), @electric-sql/pglite (testes e dev local sem Neon), Zod 4, bcryptjs, @simplewebauthn/server + browser, web-push, Vitest 5, Playwright. (Versões reais instaladas na A0; elas prevalecem sobre qualquer número citado aqui.)

**Spec:** `docs/superpowers/specs/2026-11-19-organizame-rebuild-design.md` (leia antes de qualquer tarefa). Tokens visuais: `docs/design/tokens.md`.

## Global Constraints

- Dinheiro sempre em centavos inteiros (`number` inteiro no TS, `integer` no banco). Nunca `float` para valores.
- Datas de lançamento são strings `YYYY-MM-DD` (tipo `ISODate`), coluna `date`. Nunca passar por `new Date(iso)` + `toISOString()`. "Hoje" = `todayIn('America/Sao_Paulo')`.
- Mês é `MonthKey` = `'YYYY-MM'`.
- JSON da API em camelCase; banco em snake_case.
- Todo texto de interface em português do Brasil, sentence case, sem CAIXA ALTA em rótulos.
- Idioma do código: identificadores em inglês; textos de UI em português.
- Usuário único. Nenhuma senha, hash ou segredo no código.
- Alias de import: `@shared/*` → `shared/*`, `@server/*` → `server/*`, `@/*` → `src/*`.
- Não fazer commit; o Maestro faz os commits na branch `rebuild` em marcos.
- Ao terminar uma tarefa: `npm run typecheck && npm test` verdes, e reporte ao Maestro com `maestri ask "Claude Code Maestro" "<resumo>"`.

## Review Focus

1. **Lançar às 23h30 no Brasil** deve gravar a data de hoje, não a de amanhã. Teste em A1: `todayIn('America/Sao_Paulo', new Date('2026-11-20T02:30:00Z')) === '2026-11-19'`.
2. **Enviar duas vezes** (Enter duplo, rede lenta, fila offline reenviando) não pode duplicar o lançamento. Teste em A6: dois `POST /api/entries` com o mesmo `clientId` → uma linha só, a segunda resposta devolve a mesma transação.
3. **Texto sem valor** ("almoço") não salva e diz o que falta. Teste em A2: `parseEntry('almoço', ctx).amountCents === null`; em F3: botão de enviar desabilitado e dica "Faltou o valor".
4. **Apagar categoria ou cartão em uso** não pode sumir com o histórico. Teste em A5: `DELETE /api/categories/:id` com transações → arquiva (`archivedAt` preenchido), transações mantêm `categoryId`.
5. **Sessão expira no meio do uso** e o texto digitado não se perde. Teste em F3: com o adaptador mock respondendo 401, o rascunho do campo continua em `localStorage['om:draft']` e volta após o login.

---

## Estrutura de arquivos

```
api/[[...route]].ts            entrada Vercel: handle(createApp(prodDeps))
shared/
  types.ts                     tipos de domínio (abaixo)
  schemas.ts                   Zod de entrada/saída da API
  money.ts                     formatBRL, parseAmount
  dates.ts                     todayIn, addMonthsClamped, monthKeyOf, clampDay, weekdayBefore
  installments.ts              splitInstallments
  statement.ts                 statementFor
  month.ts                     computeMonthTotals
  parser/index.ts              parseEntry (orquestra)
  parser/normalize.ts          normalize, tokenize
  parser/amount.ts, date.ts, installments.ts, payment.ts, category.ts
  stories.ts                   regras puras de histórias
server/
  app.ts                       createApp(deps: AppDeps): Hono
  db/schema.ts, db/client.ts, db/test-db.ts, drizzle/ (migrations)
  auth/{password,session,passkey,setup,rate-limit,api-token,csrf}.ts
  routes/{setup,auth,me,categories,payment-methods,settings,transactions,entries,installments,recurrences,months,statements,stories,tokens,push,cron,export,parser-context}.ts
  services/{recurrences,month-view,stories,entries}.ts
src/
  main.tsx, App.tsx, routes.tsx
  theme/{themes.ts,ThemeProvider.tsx,tokens.css}
  api/{client.ts,http.ts,mock.ts,queries.ts}
  motion/springs.ts
  features/today/, features/composer/, features/stories/, features/month/, features/settings/, features/auth/
  components/ (Sheet, Chip, Ring, NumberDisplay, Toast...)
tests/e2e/                     Playwright
```

## Contrato compartilhado (`shared/types.ts`)

```ts
export type Cents = number; export type ISODate = string; export type MonthKey = string;
export type Kind = 'income' | 'expense';
export type PayKind = 'cash' | 'pix' | 'debit' | 'credit';
export interface Category { id: string; name: string; color: string; emoji: string; keywords: string[]; monthlyBudgetCents: Cents | null; archivedAt: string | null }
export interface PaymentMethod { id: string; name: string; kind: PayKind; aliases: string[]; closingDay: number | null; dueDay: number | null; limitCents: Cents | null; archivedAt: string | null }
export interface Transaction { id: string; clientId: string | null; title: string; amountCents: Cents; kind: Kind; date: ISODate; categoryId: string | null; paymentMethodId: string | null; status: 'paid' | 'pending'; note: string | null; installmentPlanId: string | null; installmentNumber: number | null; installmentCount: number | null; recurrenceId: string | null; recurrenceMonth: MonthKey | null; statementMonth: MonthKey | null; projected?: true; createdAt: string }
export interface Recurrence { id: string; title: string; amountCents: Cents; kind: Kind; categoryId: string | null; paymentMethodId: string | null; dayOfMonth: number; startsOn: ISODate; endsOn: ISODate | null; active: boolean }
export interface Statement { paymentMethodId: string; month: MonthKey; closingDate: ISODate; dueDate: ISODate; totalCents: Cents; status: 'open' | 'closed' | 'paid' }
export interface MonthTotals { incomeCents: Cents; expenseCents: Cents; freeCents: Cents; byCategory: { categoryId: string | null; spentCents: Cents; budgetCents: Cents | null }[] }
export interface MonthView { month: MonthKey; totals: MonthTotals; transactions: Transaction[]; statements: Statement[]; recurrences: Recurrence[] }
export interface Settings { defaultPaymentMethodId: string | null; defaultCreditCardId: string | null; theme: 'leite' | 'musgo' | 'neon86' | 'system'; reminderEnabled: boolean; reminderTime: string }
export type ParserMemory = Record<string, Record<string, number>>; // token -> categoryId -> hits
export interface ParserContext { today: ISODate; categories: Category[]; paymentMethods: PaymentMethod[]; memory: ParserMemory; defaults: { paymentMethodId: string | null; creditCardId: string | null } }
export interface ParsedEntry { amountCents: Cents | null; kind: Kind; date: ISODate; title: string; categoryId: string | null; suggestions: string[]; confidence: 'high' | 'low' | 'none'; paymentMethodId: string | null; installments: { count: number; mode: 'total' | 'each' } | null }
export interface EntryOverrides { categoryId?: string | null; paymentMethodId?: string | null; date?: ISODate; amountCents?: Cents; kind?: Kind; title?: string; installments?: { count: number; mode: 'total' | 'each' } | null }
export interface EntryResult { transactions: Transaction[]; parsed: ParsedEntry; feedback: { categoryId: string | null; remainingBudgetCents: Cents | null; freeCents: Cents } }
export type StoryKind = 'due' | 'statement' | 'yesterday' | 'category-shift' | 'budget' | 'wrapped' | 'streak' | 'review';
export interface Story { key: string; kind: StoryKind; colorIndex: 0 | 1 | 2 | 3 | 4; headline: string; detail: string | null; data: Record<string, unknown>; action: { label: string; type: 'mark-paid' | 'set-category' | 'open-month'; payload: Record<string, unknown> } | null; seen: boolean }
```

## Contrato HTTP (todas sob `/api`, sessão por cookie salvo indicação)

| Método e rota | Corpo → resposta |
|---|---|
| GET `/setup/status` | → `{ needsSetup: boolean }` (público) |
| POST `/setup` | `{ setupToken, password }` → 204; 403 se já configurado ou token errado (público) |
| POST `/auth/login` | `{ password }` → 204 + cookie; 401; 429 após 5 falhas/15 min por IP (público) |
| POST `/auth/logout` | → 204, apaga sessão e cookie |
| GET `/me` | → `{ authenticated: true }` ou 401 |
| POST `/auth/passkey/register/options` · `/register/verify` · `/login/options` · `/login/verify` | fluxo WebAuthn; login/* públicos |
| GET/DELETE `/auth/passkeys[/:id]`, GET/DELETE `/auth/sessions[/:id]` | listas e revogação |
| GET/POST `/categories`, PATCH/DELETE `/categories/:id` | DELETE arquiva se houver uso |
| GET/POST `/payment-methods`, PATCH/DELETE `/payment-methods/:id` | idem |
| GET/PATCH `/settings` | `Settings` |
| GET `/parser-context` | → `Omit<ParserContext,'today'>` |
| POST `/entries` | `{ text, clientId, overrides? }` → `EntryResult` (201, ou 200 se `clientId` já existia); 422 `{ error:'missing_amount' }` |
| POST `/v1/entries` | igual, mas **só** `Authorization: Bearer <token>` |
| POST `/transactions` · PATCH/DELETE `/transactions/:id` | formulário completo; DELETE de ocorrência de recorrência marca `skipped` **só no banco**: ocorrências skipped nunca aparecem em respostas da API nem contam em totais, e a projeção também as omite |
| DELETE `/installments/:id` | apaga o plano e as parcelas |
| GET/POST `/recurrences`, PATCH/DELETE `/recurrences/:id` | |
| GET `/months/:month` | → `MonthView` (materializa recorrências se `month <= mês atual`; projeta se futuro) |
| POST `/statements/:paymentMethodId/:month/pay` | marca todas as transações da fatura como `paid` |
| GET `/stories` | → `Story[]` do dia; POST `/stories/:key/seen` → 204 |
| GET/POST/DELETE `/tokens[/:id]` | POST devolve o token em claro uma única vez |
| POST/DELETE `/push/subscription` | |
| GET `/cron/reminder` | `Authorization: Bearer ${CRON_SECRET}` |
| GET `/export.csv` | CSV de todas as transações |

Erros: `{ error: string, details?: unknown }`. Validação via `schemas.ts` (400 com `details`).

---

## Fase 0

### Task A0: Branch limpa e esqueleto (Alicerce)

**Files:** apagar `api/`, `src/`, `tests/`, `.agents/`, `skills-lock.json`, `public/vite.svg`, `src/App.css`; reescrever `package.json`, `tsconfig*.json`, `vite.config.ts`, `vitest.config.ts`, `eslint.config.js`, `index.html`, `vercel.json`, `.gitignore`, `.env.example`.

- [ ] **Step 1:** Remover dependências mortas (`@tauri-apps/*`, `dexie`, `cookie-parser`, `jsonwebtoken`, `cookie`, `pg`, `uuid`, `react-hot-toast`, `recharts`, `zustand`, `framer-motion`, `clsx`, `tailwind-merge`, `date-fns`) e instalar as do Tech Stack (+ `@hono/node-server` para dev, `@fontsource/familjen-grotesk`, `@playwright/test`).
- [ ] **Step 2:** Scripts: `dev` (vite com proxy `/api` → `http://localhost:8787`), `dev:api` (`tsx watch server/dev.ts`, Hono em Node com PGlite em `.data/pglite` quando não houver `DATABASE_URL`), `dev:mock` (`VITE_API=mock vite`), `build`, `typecheck` (`tsc -b`), `test` (`vitest run`), `test:e2e`, `db:generate`, `db:migrate`, `lint`.
- [ ] **Step 3:** `vitest.config.ts` com dois projetos: `node` (`shared/**`, `server/**`) e `jsdom` (`src/**`).
- [ ] **Step 4:** `index.html` com `lang="pt-BR"`, título `organizaME`, `theme-color`.
- [ ] **Step 5:** Criar `shared/types.ts` exatamente como o Contrato acima e `shared/schemas.ts` com os Zod correspondentes às entradas da tabela HTTP.
- [ ] **Step 6:** Verificar: `npm run typecheck` e `npm test` (sem testes = ok) passam; `npm run dev` abre página vazia sem erro.

## Fase 1: núcleo compartilhado (Alicerce)

### Task A1: Dinheiro, datas, parcelas, fatura, totais do mês

**Files:** `shared/{money,dates,installments,statement,month}.ts` + `.test.ts` ao lado.

**Produces:** `formatBRL(cents: Cents, opts?: { hideZeroCents?: boolean; sign?: boolean }): string`; `parseAmount(s: string): Cents | null`; `todayIn(tz: string, now?: Date): ISODate`; `monthKeyOf(d: ISODate): MonthKey`; `clampDay(year: number, month1: number, day: number): ISODate`; `addMonthsClamped(d: ISODate, n: number, anchorDay?: number): ISODate`; `weekdayBefore(today: ISODate, weekday0Sun: number): ISODate`; `splitInstallments(totalCents: Cents, count: number, firstDate: ISODate): { number: number; amountCents: Cents; date: ISODate }[]`; `statementFor(purchase: ISODate, closingDay: number, dueDay: number): { month: MonthKey; closingDate: ISODate; dueDate: ISODate }`; `computeMonthTotals(month: MonthKey, txs: Transaction[], categories: Category[]): MonthTotals`.

- [ ] **Step 1: testes que falham**

```ts
expect(formatBRL(128400)).toBe('R$ 1.284,00');
expect(formatBRL(128400, { hideZeroCents: true })).toBe('R$ 1.284');
expect(parseAmount('32')).toBe(3200); expect(parseAmount('32,50')).toBe(3250);
expect(parseAmount('32.50')).toBe(3250); expect(parseAmount('1.200')).toBe(120000);
expect(parseAmount('1.200,50')).toBe(120050); expect(parseAmount('1,2k')).toBe(120000);
expect(parseAmount('R$32')).toBe(3200); expect(parseAmount('abc')).toBeNull();
expect(todayIn('America/Sao_Paulo', new Date('2026-11-20T02:30:00Z'))).toBe('2026-11-19');
expect(addMonthsClamped('2026-01-31', 1)).toBe('2026-02-28');
expect(addMonthsClamped('2024-01-31', 1)).toBe('2024-02-29');
expect(addMonthsClamped('2026-01-31', 2, 31)).toBe('2026-03-31');
expect(weekdayBefore('2026-11-19', 1)).toBe('2026-11-16'); // quinta → última segunda
const p = splitInstallments(10000, 3, '2026-01-31');
expect(p.map(x => x.amountCents)).toEqual([3334, 3333, 3333]);
expect(p.map(x => x.date)).toEqual(['2026-01-31', '2026-02-28', '2026-03-31']);
expect(splitInstallments(120000, 10, '2026-11-19').reduce((s, x) => s + x.amountCents, 0)).toBe(120000);
expect(statementFor('2026-11-19', 28, 5)).toEqual({ month: '2026-12', closingDate: '2026-11-28', dueDate: '2026-12-05' });
expect(statementFor('2026-11-28', 28, 5).month).toBe('2026-12');
expect(statementFor('2026-11-29', 28, 5)).toEqual({ month: '2027-01', closingDate: '2026-12-28', dueDate: '2027-01-05' });
expect(statementFor('2026-02-20', 31, 10).closingDate).toBe('2026-02-28');
expect(statementFor('2026-11-05', 10, 20)).toEqual({ month: '2026-11', closingDate: '2026-11-10', dueDate: '2026-11-20' });
```
`computeMonthTotals`: income 500000 + expense 3200 (pix) + expense 20000 (crédito, mesmo mês) + expense de outro mês → `{ incomeCents: 500000, expenseCents: 23200, freeCents: 476800 }`; transações `projected` contam; `byCategory` agrupa com `budgetCents` da categoria e uma linha `categoryId: null` para sem categoria.

- [ ] **Step 2:** rodar e ver falhar. **Step 3:** implementar (parcelas: base = floor(total/n), as primeiras `total % n` recebem +1; datas com `addMonthsClamped(first, i, diaDaPrimeira)`; vencimento = primeiro `dueDay` estritamente depois do fechamento, ambos clampados). **Step 4:** verde.

### Task A2: Leitor de texto

**Files:** `shared/parser/*.ts`, `shared/parser/parser.test.ts`.

**Produces:** `parseEntry(text: string, ctx: ParserContext): ParsedEntry`; `tokenize(title: string): string[]` (minúsculas, sem acento, sem stopwords `de,do,da,no,na,em,com,o,a,e,pra,para`, tamanho ≥ 3); `learn(memory: ParserMemory, title: string, categoryId: string): ParserMemory`.

Fixture: today `2026-11-19`; categorias `mercado` (keywords `mercado,supermercado`), `comer-fora` (`restaurante,lanche`), `transporte` (`uber,99,onibus`), `casa`; métodos `pix` (pix), `nubank` (credit, aliases `nu,roxinho`, fecha 28, vence 5), `dinheiro` (cash); memory `{ almoco: { 'comer-fora': 5 }, pao: { mercado: 1, 'comer-fora': 1 } }`; defaults `{ paymentMethodId: 'pix', creditCardId: 'nubank' }`.

- [ ] **Step 1: tabela de testes**

| texto | esperado |
|---|---|
| `32 almoço` | amount 3200, expense, date 2026-11-19, title `Almoço`, category `comer-fora`, confidence high, payment `pix` |
| `uber 18,40 ontem` | 1840, date 2026-11-18, title `Uber`, `transporte` (keyword), high |
| `mercado 250 segunda` | 25000, date 2026-11-16, `mercado` |
| `pão 9` | 900, confidence low, categoryId = primeiro de suggestions, suggestions contém `mercado` e `comer-fora` |
| `45 coisa estranha` | 4500, categoryId null, confidence none, suggestions [] |
| `almoço` | amountCents null |
| `recebi 5000 salário` | kind income, 500000, title `Salário` |
| `+ 300 freela` | income, 30000 |
| `1200 tv 10x nubank` | 120000, installments `{count:10, mode:'total'}`, payment `nubank`, title `Tv` |
| `10x de 120 tv` | 12000, installments `{count:10, mode:'each'}`, payment `nubank` (cartão padrão) |
| `tênis 400 em 4 vezes` | installments `{count:4, mode:'total'}` |
| `32 almoço no roxinho` | payment `nubank` |
| `luz 180 dia 5` | date 2026-11-05 |
| `aluguel 1.500 5/12` | 150000, date 2026-12-05 |
| `R$ 1.200,50 notebook` | 120050 |

`learn({}, 'Almoço no shopping', 'comer-fora')` → `{ almoco: { 'comer-fora': 1 }, shopping: { 'comer-fora': 1 } }`.

- [ ] **Step 2–4:** falhar, implementar, verde. Regras: o valor é o primeiro número que não é seguido de `x`/`vezes` e não faz parte de data; título = texto sem as partes reconhecidas, com a primeira letra maiúscula; categoria: keywords da categoria valem 3 pontos, memória vale `hits`; maior pontuação vence; empate no topo → `low`; sem pontos → `none`.

### Task A3: Regras de histórias (puras)

**Files:** `shared/stories.ts`, `shared/stories.test.ts`.

**Produces:** `buildStories(input: { today: ISODate; view: MonthView; prevMonthView: MonthView; yesterdayTxs: Transaction[]; categories: Category[]; paymentMethods: PaymentMethod[]; streakDays: number; seenKeys: Set<string> }): Story[]` — no máximo 5, ordem de prioridade da seção 5.3 do spec, `key` estável por dia (`'due:2026-11-19:<txId>'`), `colorIndex` rotativo 0–4.

- [ ] Testes: pendência vencendo amanhã gera `due` primeiro com action `mark-paid`; fatura que fecha em 3 dias gera `statement`; dia 1º gera `wrapped`; transações sem categoria geram `review`; nada relevante → `[]`; mais de 5 regras → 5; `seen` reflete `seenKeys`.

## Fase 2: servidor (Alicerce)

### Task A4: Banco e app base

**Files:** `server/db/schema.ts`, `server/db/client.ts` (`createDb(url?: string)`: Neon Pool se `DATABASE_URL`, senão PGlite), `server/db/test-db.ts` (`createTestDb(): Promise<Db>` PGlite em memória com migrations aplicadas), `drizzle.config.ts`, `server/drizzle/*`, `server/app.ts`, `server/dev.ts`, `api/[[...route]].ts`.

**Produces:** `type Db`; `interface AppDeps { db: Db; now: () => Date; env: { SETUP_TOKEN?: string; CRON_SECRET?: string; RP_ID: string; ORIGIN: string; VAPID_PUBLIC?: string; VAPID_PRIVATE?: string } }`; `createApp(deps: AppDeps): Hono`; helper de teste `testApp(): Promise<{ app: Hono; db: Db; login(): Promise<string /*cookie*/> }>`.

- [ ] Tabelas conforme spec seção 7, mais: `transactions.client_id unique nullable`, `unique(recurrence_id, recurrence_month)`, `transactions.skipped boolean default false`, `settings` linha única (`id = 1`). Checks: `amount_cents > 0`.
- [ ] Teste: `createTestDb()` aplica migrations e `select 1` funciona; `GET /api/health` → 200.

### Task A5: Auth e segurança

**Files:** `server/auth/*`, `server/routes/{setup,auth,me,tokens}.ts`, testes em `server/routes/*.test.ts`.

**Produces:** middleware `requireSession` (cookie `om_session`), `requireBearer` (api_tokens), `requireSessionOrBearer`.

- [ ] Testes: setup com token errado → 403; setup ok → 204, segundo setup → 403; login senha errada → 401; 6ª tentativa em 15 min → 429 (persistido no banco: novo `createApp` sobre o mesmo db continua 429); login ok → cookie `HttpOnly; Secure; SameSite=Lax; Path=/`; `GET /me` sem cookie → 401, com → 200; logout → sessão some do banco e `/me` volta 401; sessão com `expires_at` vencido → 401; uso renova `expires_at` (30 dias deslizantes); mutação com `Origin` diferente de `ORIGIN` → 403; token de API: criado uma vez em claro, guardado em sha256, revogado → 401.
- [ ] bcryptjs custo 12; token de sessão 32 bytes base64url, guardado em sha256.
- [ ] Passkeys com `@simplewebauthn/server`: testes de options (challenge salvo e consumido uma vez); verify testado com mocks da lib.
- [ ] Headers globais: CSP `default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self'; frame-ancestors 'none'`, HSTS, nosniff, `Referrer-Policy: same-origin`.

### Task A6: Domínio: cadastros, transações, lançamentos, parcelas

**Files:** `server/routes/{categories,payment-methods,settings,parser-context,transactions,entries,installments}.ts`, `server/services/entries.ts`.

**Produces:** `createEntry(db, { text, clientId, overrides }, now): Promise<EntryResult>` (usada por `/entries` e `/v1/entries`).

- [ ] Testes: categoria em uso → DELETE arquiva; sem uso → apaga. `POST /entries {text:'32 almoço'}` → 201, transação pix `paid`, memória `almoco` incrementada; mesmo `clientId` → 200 e uma linha só; `'almoço'` → 422 `missing_amount`; `'1200 tv 10x nubank'` → 10 transações `pending`, soma 120000, `statementMonth` da primeira = `'2026-12'` (now 2026-11-19), um `installment_plans`; despesa com data futura nasce `pending`; crédito nasce `pending`; overrides `categoryId` vence o leitor e ensina a memória; PATCH mudando data ou cartão recalcula `statementMonth`; `feedback.remainingBudgetCents` = meta − gasto da categoria no mês; `/v1/entries` com cookie e sem bearer → 401.

### Task A7: Recorrências, mês, faturas

**Files:** `server/services/{recurrences,month-view}.ts`, `server/routes/{recurrences,months,statements}.ts`.

**Produces:** `materializeRecurrences(db, month: MonthKey, today: ISODate): Promise<void>`; `getMonthView(db, month, today): Promise<MonthView>`.

- [ ] Testes: recorrência dia 10 desde 2026-09 → abrir 2026-11 cria set/out/nov uma vez cada (abrir de novo não duplica); abrir 2027-02 não grava nada e devolve item `projected: true`; editar valor da recorrência muda a projeção; apagar ocorrência → `skipped`, não volta e não conta nos totais; dia 31 em fevereiro → 28; `statements` do mês agrupam crédito por `statementMonth` com status `open` antes do fechamento, `closed` depois, `paid` quando todas pagas; `POST /statements/nubank/2026-12/pay` marca tudo `paid`.

### Task A8: Histórias, lembrete, exportação, deploy

**Files:** `server/services/stories.ts`, `server/routes/{stories,push,cron,export}.ts`, `vercel.json`, `.github/workflows/ci.yml`, `README.md`, `.env.example`.

- [ ] Testes: `GET /stories` usa `buildStories` com dados reais e marca `seen`; `POST /stories/:key/seen` idempotente; cron sem `CRON_SECRET` → 401; cron no horário configurado e sem lançamento hoje → chama o enviador de push (injetado em `AppDeps` como `sendPush`), com lançamento → não chama; CSV com cabeçalho `data,titulo,valor,tipo,categoria,forma,status` e valor `32,00`.
- [ ] `vercel.json`: rewrite SPA, cron `0 * * * *` → `/api/cron/reminder`; build roda `db:migrate` antes do `vite build`.
- [ ] CI: `npm ci`, `lint`, `typecheck`, `test`.
- [ ] README: setup local (`npm run dev:api` + `npm run dev`), variáveis (`DATABASE_URL`, `SETUP_TOKEN`, `CRON_SECRET`, `RP_ID`, `ORIGIN`, `VAPID_PUBLIC`, `VAPID_PRIVATE`), integração Neon↔Vercel para branches de preview, primeiro acesso.

## Fase 3: interface (Brasa) — começa após A0 e usa `docs/design/tokens.md`

### Task F1: Temas, tipografia, casca

**Files:** `src/theme/*`, `src/motion/springs.ts`, `src/main.tsx`, `src/App.tsx`, `src/routes.tsx`, `src/components/{NumberDisplay,Chip,Sheet}.tsx`.

**Produces:** `useTheme(): { theme: Settings['theme']; resolved: 'leite'|'musgo'|'neon86'; setTheme(t) }`; springs `snappy`, `gentle`, `bouncy`; rotas `/` (Hoje), `/mes/:month`, `/ajustes/*`, `/entrar`, `/configurar`.

- [ ] Tokens CSS dos três temas sob `[data-theme]`, exatamente como `docs/design/tokens.md`; `system` segue `prefers-color-scheme` entre leite/musgo. Teste: `setTheme('neon86')` aplica `data-theme="neon86"` no `<html>` e persiste em `localStorage['om:theme']`.
- [ ] Teste de contraste: para cada tema, `ink` sobre `bg` e `on-story` sobre cada `story-*` ≥ 4.5 (função `contrast()` no teste).

### Task F2: ApiClient e adaptador mock

**Files:** `src/api/client.ts` (interface `ApiClient` com um método por rota da tabela HTTP), `src/api/mock.ts` (`createMockApi(seed?): ApiClient`, em memória, usando `parseEntry`, `splitInstallments`, `statementFor`, `computeMonthTotals`, `buildStories` de `shared/`), `src/api/http.ts`, `src/api/queries.ts` (hooks TanStack Query: `useMonth(month)`, `useStories()`, `useCreateEntry()` otimista, `useParserContext()` etc.).

- [ ] `VITE_API=mock` usa o mock com dados de exemplo realistas de novembro de 2026 (salário, aluguel recorrente, Nubank com parcelas, ~25 lançamentos). Teste: `createEntry` no mock com mesmo `clientId` não duplica.

### Task F3: Hoje + campo de lançamento

**Files:** `src/features/today/*`, `src/features/composer/*`.

- [ ] Layout da spec 5.1. Prévia ao vivo com `parseEntry` e o contexto em cache (debounce zero, roda a cada tecla). Fichas editáveis (valor, categoria, data, forma, parcelas). Confiança `low`: 3 sugestões tocáveis. Enter/↑ envia com `clientId = crypto.randomUUID()`. Item entra com `bouncy`, retorno "Comer fora: sobram R$ 36" por 2 s, "Desfazer" por 5 s.
- [ ] Testes (Testing Library + mock): digitar `32 almoço` mostra fichas `R$ 32,00` e `Comer fora`; `almoço` desabilita envio e mostra "Faltou o valor"; enviar limpa o campo e o item aparece na lista; Review Focus 5 (rascunho em `om:draft` sobrevive a 401).

### Task F4: Histórias

**Files:** `src/features/stories/*`.

- [ ] Anéis no topo de Hoje (coloridos se `!seen`). Toque abre o visualizador com transição compartilhada do anel para a tela cheia. Toque à direita avança, à esquerda volta, segurar pausa, arrastar para baixo fecha; barras de progresso de 5 s por história; ações (`mark-paid`, `set-category`, `open-month`). Nada abre sozinho. Teste: abrir marca `seen` e o anel fica cinza; `reduced-motion` troca a transição por fade.

### Task F5: Mês

**Files:** `src/features/month/*`.

- [ ] `/mes/2026-11`: resumo (entrou, saiu, livres com explicação ao tocar), lista por dia, categorias com metas, faturas por cartão (pagar fatura), recorrências e parcelas; projeções com estilo de "previsto". Setas e deslize trocam de mês com `gentle`. Desktop ≥ 1024 px: duas colunas. Edição: sheet no celular, painel lateral no desktop, formulário completo. Teste: navegar para dezembro mostra a fatura de dezembro do Nubank com o total certo do mock.

### Task F6: Ajustes, entrar, configurar

**Files:** `src/features/settings/*`, `src/features/auth/*`.

- [ ] Ajustes: categorias (nome, cor, emoji, palavras-chave, meta, arquivar), formas de pagamento e cartões (fechamento, vencimento, limite, apelidos), recorrências, forma padrão e cartão padrão, tema (pré-visualização dos três ao vivo), lembrete (liga, horário, pede permissão de push), passkeys, sessões, tokens de API, exportar CSV, sair. Entrar: passkey primeiro, senha como alternativa. Configurar: token de setup + senha. Guarda de rota via `/me`.

### Task F7: PWA e troca para http

**Files:** `vite.config.ts` (vite-plugin-pwa), `public/icons/*`, `src/api/offline-queue.ts`.

- [ ] Manifesto (`name: organizaME`, `display: standalone`, cores do tema Leite), ícones 192/512/maskable, cache da casca; fila offline para `POST /entries` reenviada ao voltar a rede (idempotente pelo `clientId`). App instalável no Lighthouse.

## Fase 4: revisão (Peneira)

### Task R1..Rn: revisão por tarefa
- [ ] Após cada A*/F*, revisar o diff contra spec e plano: correção, cálculos de dinheiro e data, segurança, Review Focus. Achados por gravidade com arquivo:linha.

### Task R-final: e2e e visual
- [ ] Playwright em 390×844 e 1440×900, nos três temas: configurar → entrar → lançar `32 almoço` → ver em Hoje → abrir história → ir ao mês → pagar fatura → sair. Screenshots para o Maestro.
- [ ] Revisão de segurança do branch inteiro (auth, cookies, CSP, tokens, cron).

---

## Fase 5: rodada 2 (pedido do dono em 2026-11-20)

### Task A9: Métricas, parcelas por extenso, pagamento de fatura (Alicerce)
- [ ] `GET /api/metrics?month=YYYY-MM` → `{ pace: { day: number; currentCents: number; previousCents: number | null }[]; byCategory: MonthTotals['byCategory']; history: { month: MonthKey; incomeCents; expenseCents; freeCents }[] (6 meses até o mês pedido); daily: { date: ISODate; expenseCents }[]; cards: { paymentMethodId; currentStatement: Statement | null; upcoming: { month: MonthKey; totalCents }[]; remainingCents: number; endsMonth: MonthKey | null }[] }`. Tipos em `shared/types.ts` (`Metrics`), cálculo puro em `shared/metrics.ts` com teste; `pace` é o gasto acumulado por dia (competência), mês anterior até o mesmo dia clampado.
- [ ] Leitor: `parcelado em N vezes`, `parcelado Nx`, `em N parcelas`, `N parcelas`, `Nx sem juros` → parcelas `total`. Teste: `iphone 17 R$ 5.800 parcelado em 12 vezes` → 580000, 12x total, título `Iphone 17`, cartão padrão. Inclua no teste de tabela.
- [ ] Pagamento de fatura: `POST /statements/:pm/:month/pay` aceita `{ amountCents? }`. Sem valor ou valor ≥ total = paga tudo (como hoje) e grava `paid_at`. Valor menor: marca tudo como pago e cria na fatura seguinte uma transação `Saldo da fatura de <mês>` com a diferença (crédito, pending, sem categoria? use categoria null e kind expense, flag `carryover: true` para não contar em "livres" de novo — o gasto já contou na competência). `Statement` ganha `paidAt: string | null` e `paidCents: number | null`. Desfazer (`POST .../unpay`) reverte as duas coisas. Testes: pagamento parcial cria o saldo na fatura seguinte e o saldo não entra em `computeMonthTotals`; unpay reverte.
- [ ] Remover tema `musgo` do enum de `Settings['theme']` e adicionar `pimenta` (migração troca musgo → pimenta).

### Task F8: Temas, gráficos e prévia de parcelas (Brasa)
- [ ] Carregue a skill `dataviz` antes de escrever qualquer gráfico.
- [ ] Temas: remover Musgo; criar **Pimenta** (escuro padrão): fundo preto de verdade, verde-pimenta como destaque, vermelho-pimenta para despesas e alertas, paleta de histórias própria; `system` alterna Leite/Pimenta. Repaginar o Leite (menos marrom/oliva, mais limpo; prioridade baixa). Contraste AA testado. Atualize `docs/design/tokens.md`.
- [ ] Mês abre com métricas antes da lista: (1) Ritmo do mês (linha acumulada vs mês passado); (2) gasto por categoria em barras com marca da meta, toque filtra a lista; (3) últimos 6 meses entrou/saiu/sobrou; (4) calendário do mês com intensidade por dia; (5) cartões: fatura atual com selo "Paga em DD/MM" quando paga, próximas faturas, "ainda deve R$ X, termina em mês/ano". SVG próprio ou lib leve; responsivo em 360 px; nada anima sozinho, só ao trocar de mês.
- [ ] Pagar fatura: botão principal paga o total; "Pagar outro valor" abre campo de valor. Desfazer 5 s chama `unpay`.
- [ ] Prévia do campo: com parcelas, mostrar `12x de R$ 483,34 · última em nov/2027`.
- [ ] Mock atualizado para `metrics` e pagamento parcial.

### Task A10 + F9: Caixinhas (poupança manual) — pedido do dono em 2026-11-20
Saldo informado à mão, separado do fluxo do mês (não entra em livres, totais nem métricas de gasto).
- **Alicerce (A10):** tabelas `savings_boxes` (id, name, emoji, goal_cents nullable, archived_at, sort) e `savings_snapshots` (id, box_id, balance_cents ≥ 0, recorded_on date, created_at). Tipos em `shared/types.ts`: `SavingsBox { id; name; emoji; goalCents: Cents|null; balanceCents: Cents; updatedOn: ISODate|null; archivedAt }` e `SavingsOverview { totalCents; boxes: SavingsBox[]; history: { date: ISODate; totalCents }[] }` (history = total por dia em que houve atualização, carregando o último saldo de cada caixinha). Rotas: `GET /savings` → `SavingsOverview`; `POST /savings/boxes`, `PATCH/DELETE /savings/boxes/:id` (DELETE arquiva); `POST /savings/boxes/:id/balance { balanceCents, recordedOn? }` (mesmo dia substitui). Testes: total soma o último saldo de cada caixinha; history carrega saldos; arquivada sai do total.
- **Brasa (F9):** aba "Caixinhas" (navegação: Hoje, Mês, Caixinhas, Ajustes). Topo: total guardado grande + gráfico de linha do total no tempo (skill dataviz). Lista de caixinhas com emoji, saldo, "atualizado em", barra da meta. Toque abre sheet com campo de valor ("Quanto tem hoje?") que já vem com o saldo atual; salvar com spring. Criar/editar/arquivar caixinha. Em Hoje, linha discreta "Guardado: R$ X" que leva à aba. Mock atualizado.

## Fase 6: IA de reserva no lançamento + tabela de parcelamentos (pedido do dono em 2026-11-21)

Decisões do dono: IA **gratuita de outro provedor** (Maestro escolheu **Google Gemini Flash, free tier**, via API REST/SDK oficial do Google; confirme a API atual com `npx ctx7`); IA só entra **quando o leitor simples não entende**; parcelas de meses passados entram **como pagas**; tabela só para **cartão de crédito**.

### Task A11: Interpretação por IA (Alicerce)
- [ ] `POST /api/entries/interpret { text }` (sessão; também aceito por bearer para o bot) → `ParsedEntry` (mesmo tipo do leitor) ou `{ fallback: true }`. Chamada **no servidor** com `GEMINI_API_KEY` (env; sem chave → sempre `{ fallback: true }`). Envia só: a frase, a data de hoje (America/Sao_Paulo), nomes/ids das categorias e formas de pagamento ativas e o cartão padrão. Pede saída estruturada (JSON schema) e **valida com Zod**; ids desconhecidos viram null; valor em centavos inteiros; qualquer erro, timeout (4 s) ou cota estourada → `{ fallback: true }`, nunca 500.
- [ ] "Leitor não entendeu" = `amountCents === null` **ou** `confidence === 'none'` **ou** sobram ≥ 4 palavras não reconhecidas no título. Exportar `needsAi(parsed, text): boolean` em `shared/parser/`.
- [ ] Rate limit: 60 chamadas/hora (tabela rate_limits existente).
- [ ] Testes com o cliente da IA injetado em `AppDeps` (`interpretWithAi?: (input) => Promise<unknown>`): resposta válida vira ParsedEntry; JSON inválido/ids desconhecidos/erro/timeout → fallback; sem chave → fallback; `needsAi` com 5 frases.
- [ ] Documentar `GEMINI_API_KEY` no README e `.env.example`, com o aviso de que o free tier pode usar os dados para treino.

### Task A12: Parcelamentos por tabela (Alicerce)
- [ ] `GET /api/installments` → lista `{ plan: InstallmentPlan; paidCount; totalCount; remainingCents; firstMonth; lastMonth; paymentMethodId }`.
- [ ] `POST /api/installments { title, paymentMethodId (crédito), categoryId?, amountCents, amountMode: 'total'|'each', firstMonth: MonthKey, count?: number, lastMonth?: MonthKey }` (exatamente um de count/lastMonth; count 2–99). Cria o plano e as N parcelas com `splitInstallments`; data de cada parcela = dia da compra informado ou dia 1º? → use o **dia de fechamento + 0** não; use **dia 1 do mês** da parcela para que caia na fatura daquele mês (documente). Parcelas cuja fatura **já venceu** (dueDate < hoje) nascem `paid`; demais `pending`. `statementMonth` calculado como hoje.
- [ ] `PATCH /api/installments/:id` (título/categoria) e o DELETE existente. Testes: 12x desde 2026-08 com hoje 2026-11-21 → parcelas com fatura vencida pagas, resto pendente, soma = total; `each` multiplica; lastMonth calcula count.

### Task F10: Tela Parcelamentos + IA no campo (Brasa)
- [ ] Navegação: Hoje, Mês, Parcelamentos, Caixinhas, Ajustes (se não couber em 360 px, Parcelamentos entra num menu "Mais" ou como seção dentro de Cartões — escolha e documente).
- [ ] Tela Parcelamentos: lista com título, cartão, "4 de 12 pagas", barra de progresso, "ainda deve R$ X · termina em mês/ano"; toque abre detalhe com as parcelas (mês, valor, situação) e editar/excluir. "Novo parcelamento" abre sheet/painel com formulário (descrição, cartão, categoria, valor + alternância total/parcela, mês da 1ª parcela, nº de parcelas **ou** mês da última — um calcula o outro ao vivo, prévia "12x de R$ X · última em mês/ano").
- [ ] Campo de lançamento: se `needsAi` for true ao enviar, chama `/entries/interpret` mostrando estado "Entendendo…" (≤ 4 s); com resultado, mostra as fichas para conferir e um toque em "Lançar" salva (enviando os campos como `overrides`); com `fallback`, segue o fluxo atual do leitor simples. Frases simples continuam instantâneas, sem IA.
- [ ] Mock: `interpret` devolve um ParsedEntry plausível para frases longas e fallback para o resto.

### Task A11 (SUBSTITUI a A11 acima): Assistente com ferramentas (Alicerce) — decisões do dono em 2026-11-21
Assistente no próprio campo de lançamento, com poderes sobre lançamentos/parcelamentos, faturas, cadastros e perguntas; **toda escrita só acontece depois de o dono confirmar**; ajuste de fatura = lançamento de ajuste. Modelo: Gemini Flash free tier com function calling (confirme a API atual com `npx ctx7`), chave em `GEMINI_API_KEY`; sem chave → endpoint responde `{ unavailable: true }`.
- [ ] `POST /api/assistant { message, history?: {role:'user'|'assistant', text}[] (≤ 6) }` (sessão; bearer também, para o bot) → `{ reply: string; proposal: { id: string; summary: string[]; actions: AssistantAction[] } | null }`.
  - Loop no servidor, máx. 6 iterações e 20 s. Contexto do sistema: hoje (America/Sao_Paulo), categorias, formas de pagamento/cartões (com fechamento/vencimento), cartão e forma padrão, totais do mês atual.
  - **Ferramentas de leitura** (executadas na hora): `get_month(month)`, `search_transactions({ text?, categoryId?, paymentMethodId?, from?, to?, limit≤50 })`, `get_statement(paymentMethodId, month)`, `list_installments()`, `get_savings()`, `list_recurrences()`.
  - **Ferramentas de escrita** (NUNCA executadas no loop): cada chamada vira uma `AssistantAction` validada com Zod e acumulada na proposta. Tipos: `create_transaction`, `update_transaction`, `delete_transaction`, `set_transaction_status`, `create_installment_plan` (mesmo corpo da A12), `delete_installment_plan`, `pay_statement { paymentMethodId, month, amountCents? }`, `adjust_statement { paymentMethodId, month, targetCents }`, `upsert_category`, `upsert_payment_method`, `upsert_recurrence`, `upsert_savings_box`, `set_savings_balance`. Ids desconhecidos → a ação é descartada e o modelo recebe erro na tool result.
  - Proposta gravada em `assistant_proposals` (id, actions jsonb, expires_at 10 min, applied_at); o `summary` é gerado **pelo servidor** a partir das ações (texto em pt-BR, valores em R$), não pelo modelo.
- [ ] `POST /api/assistant/proposals/:id/apply` → aplica todas as ações numa **transação de banco** (tudo ou nada), reusando os serviços existentes; uso único; vencida → 410. Resposta: resumo do que mudou.
- [ ] `adjust_statement`: calcula o total atual da fatura; diferença ≠ 0 vira transação `Ajuste da fatura de <mês>` no cartão com `statementMonth` daquele mês, `adjustment: true`; diferença positiva = despesa, negativa = crédito que **reduz** o total da fatura (statement total = despesas − créditos de ajuste). Ajuste conta nos totais do mês (representa gasto real não lançado).
- [ ] Rate limit 30 mensagens/hora. Nunca enviar ao modelo: hashes, tokens, sessões, passkeys, push.
- [ ] `needsAssistant(text, parsed)` em `shared/parser/`: true se o leitor não entendeu (sem valor, confiança none, ≥ 4 palavras sobrando) **ou** a frase começa com verbo de comando/pergunta (ajusta, muda, apaga, exclui, paga, marca, cria, quanto, qual, quais, o que, quando, ou termina com `?`).
- [ ] Testes com o modelo injetado em `AppDeps` (`assistantModel?`): pergunta usa leitura e não gera proposta; pedido de escrita gera proposta sem tocar no banco; apply aplica tudo em transação e é de uso único; ação com id inválido é descartada; adjust_statement com diferença positiva e negativa; sem chave → unavailable.

### Task F10b: Assistente no campo (Brasa) — depois da tela Parcelamentos
- [ ] Ao enviar, se `needsAssistant` → chama `/api/assistant` (estado "Pensando…"), mostra a resposta numa bolha acima do campo (histórico curto da sessão, até 6 trocas, some ao recarregar). Com proposta: cartão com a lista `summary`, botões **Confirmar** e **Cancelar**; confirmar chama apply, invalida as queries e mostra o resultado. `unavailable` → segue o fluxo do leitor simples com aviso discreto "Assistente desligado".
- [ ] Mock com respostas plausíveis (uma pergunta, uma proposta de ajuste de fatura).
- [ ] 1 teste: proposta só aplica depois de Confirmar.
