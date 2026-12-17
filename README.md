<h1 align="center">organizaME</h1>

<p align="center">
  <a href="docs/media/organizaME-demo.mp4">
    <img src="docs/media/organizaME-demo.gif" alt="Demonstração do organizaME: a frase “32 almoço” vira um lançamento, o saldo do mês se atualiza, e aparecem as histórias do dia, as parcelas, a importação da fatura do Nubank, as caixinhas e os temas." width="800">
  </a>
</p>

<p align="center">
  <b>Suas finanças em uma frase.</b><br>
  <a href="docs/media/organizaME-demo.mp4">Ver o vídeo com som</a> · 35 s · 1080p60
</p>

O organizaME é um app pessoal de finanças, feito para um único usuário. Você escreve o gasto como falaria, por exemplo **"32 almoço"**, **"18 uber ontem"** ou **"450 tênis em 3x"**. O app entende o valor, a categoria, a data, a forma de pagamento e o parcelamento, e mostra na hora quanto sobra até o fim do mês, já contando a fatura do cartão.

É um PWA em React com uma API em Hono numa única função da Vercel e Postgres no Neon. As regras de dinheiro, datas, fatura e leitura de texto ficam num pacote compartilhado entre o front e o back.

> **In English:** organizaME is a personal finance PWA for a single user. You type an expense the way you'd say it ("32 almoço", "450 tênis em 3x") and it parses the amount, category, date, payment method and installments, then shows how much is left until the end of the month, credit card bill included. React 19 + Vite on the front, a Hono API in one Vercel function, Postgres on Neon with Drizzle, and a shared, heavily tested package for money, dates, card billing cycles and parsing. It also imports Nubank statements (CSV/PDF, parsed in the browser). Try the [live demo](https://organizame-demo.vercel.app) (sample data, no sign-up). The UI is in Brazilian Portuguese.

## Demonstração e uso

> **O app não é aberto para cadastro.** Ele foi feito para um único dono: não há criação de conta, e o deploy de produção é só de uso pessoal.

- **Para experimentar sem instalar nada:** abra a [demonstração pública](https://organizame-demo.vercel.app). Ela roda só no navegador, com dados de exemplo e sem login, servidor ou banco. Nada é salvo: recarregar a página volta ao começo. O assistente da demo é simulado, sem IA de verdade.
- **Para usar de verdade, com seus dados:** rode o projeto localmente (veja [Rodar localmente](#rodar-localmente)) ou faça o seu próprio deploy (veja [Deploy](#deploy-vercel--neon)).

## O que ele faz

<p align="center">
  <img src="docs/media/telas.png" alt="Quatro telas do app: Hoje, Mês, Caixinhas e o tema claro Leite." width="900">
</p>

- **Lançamento em linguagem natural.** O leitor do campo de lançamento reconhece valor, categoria (por palavras-chave que você define), data relativa ("ontem"), meio de pagamento e parcelas. Os chips mostram o que foi entendido antes de enviar, e todo lançamento pode ser desfeito.
- **Mês e "livres até o fim do mês".** Entrou, saiu e o que sobra, o ritmo de gastos comparado ao mês anterior e os gastos por categoria com meta.
- **Fatura do cartão e parcelamentos.** Cada compra cai na fatura certa, pelo dia de fechamento do cartão. Os parcelamentos mostram quantas parcelas faltam e quando terminam.
- **Importar fatura e extrato do Nubank.** Escolha o CSV ou o PDF da fatura do cartão, ou o CSV do extrato da conta, e confira a prévia antes de importar: cada compra já vem com a categoria sugerida, o estorno abate a fatura, o pagamento da fatura fica de fora e a parcela entra só a do mês. O arquivo é lido no próprio navegador, e importar de novo (ou uma versão mais nova da fatura em aberto) não duplica nada.
- **Recorrências.** Salário, aluguel e assinaturas entram sozinhos todo mês.
- **Caixinhas.** Dinheiro guardado fora do saldo do mês, com metas e histórico.
- **Histórias do dia.** Um resumo em cartões, no estilo stories, com a fatura que vai fechar, o que mudou no mês e a sua sequência de dias registrando.
- **Assistente com IA (opcional).** Com uma chave do Google Gemini, o campo também responde perguntas ("quanto gastei esse mês?") e entende frases mais soltas. **A IA nunca altera dados sozinha**: ela monta uma proposta, e você confirma.
- **Lembrete diário por push**, temas (Pimenta, Leite e Neon 86) e funcionamento offline, com fila de sincronização.

## Stack

| Camada | Tecnologias |
|---|---|
| Front | React 19, Vite, PWA, Tailwind CSS 4, TanStack Query, React Router |
| Back | Hono numa única função da Vercel (Build Output API, empacotada com esbuild) |
| Dados | Postgres no Neon com Drizzle ORM. No desenvolvimento local, PGlite (Postgres em WebAssembly), sem precisar instalar banco |
| Auth | Senha com bcrypt, passkeys (WebAuthn) e tokens de API para integrações |
| IA | Google Gemini (free tier), com modelo de reserva quando o principal está sobrecarregado |
| Qualidade | TypeScript estrito, ESLint, 345 testes com Vitest e CI no GitHub Actions |

## Arquitetura

```mermaid
flowchart LR
  subgraph Navegador
    UI["PWA React<br/>(src/)"]
    Q["Fila offline"]
  end
  subgraph Vercel
    API["Hono<br/>(server/)"]
  end
  SH["Regras compartilhadas<br/>(shared/)"]
  DB[("Postgres<br/>Neon")]
  AI["Gemini<br/>(opcional)"]

  UI -- "/api" --> API
  UI -.-> Q -.-> API
  UI --- SH
  API --- SH
  API --> DB
  API -- "proposta, nunca escreve" --> AI
```

- `src/`: o app. Cada tela fica em `src/features/` (hoje, mês, parcelamentos, caixinhas, importar, histórias, ajustes). A camada `src/api/` tem dois adaptadores com a mesma interface, HTTP e em memória (mock), então o front roda sem servidor.
- `server/`: a API em Hono, com rotas, autenticação, assistente e banco (schema e migrations do Drizzle).
- `shared/`: funções puras usadas dos dois lados. Valores em centavos inteiros, datas, fechamento de fatura, parcelas, métricas do mês, histórias, o leitor de texto e os leitores da fatura e do extrato do Nubank (`shared/import/`). É a parte com mais testes.

## Segurança

O app guarda dados financeiros, então a segurança foi tratada desde o início:

- Senha com **bcrypt** (custo 12) e **passkeys** com challenge de uso único, que vale por 5 minutos.
- A sessão fica no banco **só como hash sha256**, com expiração deslizante. O cookie é `HttpOnly`, `Secure` e `SameSite=Lax`.
- **Limite de tentativas** no login e no primeiro acesso, por IP e global, com contagem atômica no banco.
- **Checagem de Origin contra CSRF**, CSP, HSTS, `X-Frame-Options` e `nosniff`.
- Comparação de segredos em **tempo constante**.
- Todas as entradas validadas com **Zod** e com limite de tamanho. O export CSV é protegido contra injeção de fórmula.
- O assistente aceita no máximo 30 mensagens por hora, e cada proposta expira em 10 minutos.
- Os workflows do GitHub Actions rodam com permissões mínimas.

## Rodar localmente

Requisitos: Node 22.

**Só o front, com dados de exemplo (sem servidor nem banco):**

```bash
npm install
npm run dev:mock            # http://localhost:5173
npm run dev:demo            # igual, mas como a demonstração pública (aviso de demo e data dos dados de exemplo)
```

**App completo:**

```bash
npm install
cp .env.example .env        # preencha SETUP_TOKEN com um valor aleatório (veja abaixo)
npm run dev:api             # API em http://localhost:8787 (PGlite em .data/pglite se não houver DATABASE_URL)
npm run dev                 # front em http://localhost:5173 (proxy de /api para a API)
```

No primeiro acesso, abra `/configurar`, informe o `SETUP_TOKEN` e defina a senha. Depois, cadastre uma passkey em Ajustes.

### Assistente com IA (opcional)

1. Gere uma chave gratuita no [Google AI Studio](https://aistudio.google.com/apikey).
2. Coloque a chave em `GEMINI_API_KEY` no `.env`.

Sem a chave, o app funciona normalmente, só com o leitor de texto. **Atenção:** no free tier, o Google pode usar o conteúdo enviado (frases, nomes de categorias e cartões, totais do mês) para melhorar os modelos.

## Scripts

| Script | O que faz |
|---|---|
| `dev`, `dev:api`, `dev:mock` | front, API local e front com dados em memória |
| `typecheck`, `lint`, `test` | `tsc -b`, ESLint e Vitest |
| `db:generate` | gera a migration SQL a partir de `server/db/schema.ts` |
| `db:migrate` | aplica as migrations (Neon com `DATABASE_URL`, senão PGlite local) |
| `vercel-build` | migrations e `.vercel/output` (usado pela Vercel); com `DEMO=1`, monta só a demonstração |
| `build:demo` | build da demonstração em `dist/` (front com dados em memória, sem API) |
| `build:vercel-local` | monta `.vercel/output` e testa a função empacotada em Node puro |

## Variáveis de ambiente

| Variável | Uso |
|---|---|
| `DATABASE_URL` | Postgres do Neon. Obrigatória na Vercel. |
| `SETUP_TOKEN` | Token de uso único para definir a senha no primeiro acesso. Use um valor aleatório e longo: `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`. A rota aceita 5 tentativas por IP a cada 15 min. |
| `CRON_SECRET` | Segredo que o workflow do lembrete envia em `Authorization: Bearer`. |
| `RP_ID` | Domínio do WebAuthn (ex.: `seu-app.vercel.app`). As passkeys só funcionam nele; nos previews, use a senha. |
| `VITE_RP_ID` | Mesmo valor de `RP_ID`, lido pelo front no build. Fora desse domínio, a interface esconde a passkey. |
| `ORIGIN` | Origem pública (ex.: `https://seu-app.vercel.app`), usada no WebAuthn e na checagem de Origin. |
| `VAPID_PUBLIC`, `VAPID_PRIVATE` | Web Push (`npx web-push generate-vapid-keys`). |
| `GEMINI_API_KEY` | Assistente com IA. Sem ela, `POST /api/assistant` responde `{ unavailable: true }`. |
| `GEMINI_MODEL` | Opcional. Padrão: `gemini-3.5-flash-lite`. |
| `GEMINI_FALLBACK_MODEL` | Opcional. Modelo mais leve, tentado quando o principal está sobrecarregado (padrão `gemini-3.1-flash-lite`; `none` desliga). |

## Deploy (Vercel + Neon)

1. Crie o projeto na Vercel ligado a este repositório. O `vercel.json` já define `buildCommand: npm run vercel-build`, que aplica as migrations e gera `.vercel/output` (Build Output API: estáticos, uma função com a API empacotada pelo esbuild, rotas e headers). Nos previews, as mutações também aceitam `https://$VERCEL_URL` e `https://$VERCEL_BRANCH_URL`.
2. Adicione a integração **Neon ↔ Vercel** com um branch do Neon por preview. Assim cada preview recebe a própria `DATABASE_URL`, e as migrations dos previews nunca rodam no banco de produção.
3. Defina `SETUP_TOKEN`, `CRON_SECRET`, `RP_ID`, `VITE_RP_ID` (igual ao `RP_ID`), `ORIGIN` e as chaves VAPID nos ambientes Preview e Production. Marque os segredos como *sensitive*.
4. Lembrete diário: o plano Hobby da Vercel só permite cron diário, então quem chama `/api/cron/reminder` de hora em hora é o workflow `.github/workflows/reminder.yml`. Em *Settings → Secrets and variables → Actions*, crie `APP_URL` (ex.: `https://seu-app.vercel.app`, sem barra no fim) e `CRON_SECRET` (o mesmo valor da Vercel).
5. Confira no preview: `GET /api/health` deve responder 200, e `GET /api/me` sem login deve responder 401 (não 404). Isso prova que a rota `/api` chega ao Hono com o caminho original.

### Demonstração pública (opcional)

A demonstração é um segundo projeto na Vercel, ligado ao mesmo repositório, com uma única variável: `DEMO=1`. Com ela, o `vercel-build` pula as migrations e monta só o front em modo demo (dados em memória, sem função de API). O projeto da demo não recebe `DATABASE_URL` nem nenhum outro segredo.

## Licença

[MIT](LICENSE).
