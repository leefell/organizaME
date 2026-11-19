# organizaME

App pessoal de finanças de um único usuário: lance um gasto escrevendo como se fala ("32 almoço"), veja o mês, a fatura do cartão, as recorrências e as histórias do dia.

- Front: React 19 + Vite + PWA (`src/`)
- Back: Hono numa única função Vercel + Drizzle + Neon Postgres (`server/`)
- Regras puras compartilhadas (dinheiro, datas, fatura, leitor de texto, histórias): `shared/`

## Rodar localmente

```bash
npm install
cp .env.example .env        # preencha SETUP_TOKEN com qualquer valor
npm run dev:api             # API em http://localhost:8787 (PGlite em .data/pglite se não houver DATABASE_URL)
npm run dev                 # front em http://localhost:5173 (proxy de /api para a API)
```

Sem API: `npm run dev:mock` usa o adaptador em memória.

Primeiro acesso: abra `/configurar`, informe o `SETUP_TOKEN` e defina a senha. Depois cadastre uma passkey em Ajustes.

## Scripts

| Script | O que faz |
|---|---|
| `dev`, `dev:api`, `dev:mock` | front, API local, front com mock |
| `typecheck`, `lint`, `test` | `tsc -b`, ESLint, Vitest |
| `test:e2e` | Playwright |
| `db:generate` | gera migration SQL a partir de `server/db/schema.ts` |
| `db:migrate` | aplica as migrations (Neon com `DATABASE_URL`, senão PGlite local) |
| `vercel-build` | migrations + `.vercel/output` (usado pela Vercel) |
| `build:vercel-local` | monta `.vercel/output` e testa a função empacotada em Node puro |

## Variáveis de ambiente

| Variável | Uso |
|---|---|
| `DATABASE_URL` | Postgres do Neon. Obrigatória na Vercel. |
| `SETUP_TOKEN` | token de uso único para definir a senha no primeiro acesso |
| `CRON_SECRET` | segredo que a Vercel Cron envia em `Authorization: Bearer` |
| `RP_ID` | domínio do WebAuthn (ex.: `organizame.vercel.app`) |
| `ORIGIN` | origem pública (ex.: `https://organizame.vercel.app`); usada no WebAuthn e na checagem de Origin |
| `VAPID_PUBLIC`, `VAPID_PRIVATE` | Web Push (`npx web-push generate-vapid-keys`) |

## Deploy (Vercel + Neon)

1. Crie o projeto na Vercel ligado a este repositório. O `vercel.json` já define `buildCommand: npm run vercel-build`, que aplica as migrations e gera `.vercel/output` (Build Output API: estáticos + uma função com a API empacotada pelo esbuild + rotas, headers e cron).
2. Adicione a integração **Neon ↔ Vercel** com um branch do Neon por preview: ela injeta `DATABASE_URL` em cada preview, e as migrations rodam nesse branch, nunca em produção. Produção usa o banco principal.
3. Defina `SETUP_TOKEN`, `CRON_SECRET`, `RP_ID`, `ORIGIN` e as chaves VAPID nos ambientes Preview e Production.
4. O cron `0 * * * *` chama `/api/cron/reminder` (declarado em `.vercel/output/config.json`).
5. Confira `GET /api/health` no preview.
