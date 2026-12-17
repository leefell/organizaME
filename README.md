# organizaME

App pessoal de finanças de um único usuário: lance um gasto escrevendo como se fala ("32 almoço"), veja o mês, a fatura do cartão, as recorrências e as histórias do dia.

- Front: React 19 + Vite + PWA (`src/`)
- Back: Hono numa única função Vercel + Drizzle + Neon Postgres (`server/`)
- Regras puras compartilhadas (dinheiro, datas, fatura, leitor de texto, histórias): `shared/`

## Rodar localmente

```bash
npm install
cp .env.example .env        # preencha SETUP_TOKEN com um valor aleatório (veja abaixo)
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
| `SETUP_TOKEN` | token de uso único para definir a senha no primeiro acesso. Use um valor aleatório e longo: `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`. A rota aceita 5 tentativas por IP a cada 15 min |
| `CRON_SECRET` | segredo que o workflow do lembrete envia em `Authorization: Bearer` |
| `RP_ID` | domínio do WebAuthn (ex.: `organizame.vercel.app`). Passkeys só funcionam nele; nos previews, use a senha |
| `VITE_RP_ID` | mesmo valor de `RP_ID`, lido pelo front no build; fora desse domínio a interface esconde a passkey |
| `ORIGIN` | origem pública (ex.: `https://organizame.vercel.app`); usada no WebAuthn e na checagem de Origin |
| `VAPID_PUBLIC`, `VAPID_PRIVATE` | Web Push (`npx web-push generate-vapid-keys`) |
| `GEMINI_API_KEY` | assistente no campo de lançamento (Google AI Studio, free tier). Sem ela, `POST /api/assistant` responde `{ unavailable: true }` e o app segue só com o leitor simples. **Atenção:** no free tier o Google pode usar o conteúdo enviado (frases, nomes de categorias e cartões, totais do mês) para melhorar os modelos. |
| `GEMINI_MODEL` | opcional; padrão `gemini-3.5-flash-lite` |
| `GEMINI_FALLBACK_MODEL` | opcional; modelo mais leve tentado quando o principal está sobrecarregado (padrão `gemini-3.1-flash-lite`; `none` desliga) |

## Deploy (Vercel + Neon)

1. Crie o projeto na Vercel ligado a este repositório. O `vercel.json` já define `buildCommand: npm run vercel-build`, que aplica as migrations e gera `.vercel/output` (Build Output API: estáticos + uma função com a API empacotada pelo esbuild + rotas e headers). Nos previews, as mutações aceitam também `https://$VERCEL_URL` e `https://$VERCEL_BRANCH_URL`.
2. Adicione a integração **Neon ↔ Vercel** com um branch do Neon por preview: ela injeta `DATABASE_URL` em cada preview, e as migrations rodam nesse branch, nunca em produção. Produção usa o banco principal.
3. Defina `SETUP_TOKEN`, `CRON_SECRET`, `RP_ID`, `VITE_RP_ID` (igual ao `RP_ID`), `ORIGIN` e as chaves VAPID nos ambientes Preview e Production.
4. Lembrete diário: o plano Hobby da Vercel só permite cron diário, então quem chama `/api/cron/reminder` de hora em hora é o workflow `.github/workflows/reminder.yml`. Em *Settings → Secrets and variables → Actions* do repositório, crie `APP_URL` (ex.: `https://organizame.vercel.app`, sem barra no fim) e `CRON_SECRET` (o mesmo valor da Vercel).
5. Confira no preview: `GET /api/health` → 200 e `GET /api/me` sem login → 401 (não 404), o que prova que a rota `/api` chega ao Hono com o caminho original.
