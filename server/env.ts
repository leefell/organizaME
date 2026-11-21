/** Variáveis de ambiente que o app usa. Nenhum segredo tem valor padrão. */
export interface AppEnv {
  SETUP_TOKEN?: string
  CRON_SECRET?: string
  /** Domínio do WebAuthn (ex.: organizame.vercel.app; em dev, localhost). Passkeys só funcionam nele. */
  RP_ID: string
  /** Origem pública do app (ex.: https://organizame.vercel.app). Usada no WebAuthn e na checagem de Origin. */
  ORIGIN: string
  VAPID_PUBLIC?: string
  VAPID_PRIVATE?: string
  /** Assistente (Gemini). Sem chave, POST /assistant responde `{ unavailable: true }`. */
  GEMINI_API_KEY?: string
  GEMINI_MODEL?: string
  /** Modelo de reserva quando o principal está sobrecarregado; "none" desliga. */
  GEMINI_FALLBACK_MODEL?: string
  /** Preenchidas pela Vercel (host sem protocolo): URL do deploy e URL fixa da branch. */
  VERCEL_URL?: string
  VERCEL_BRANCH_URL?: string
}

const nonEmpty = (v: string | undefined) => (v && v.trim() !== '' ? v.trim() : undefined)

/** Lê o ambiente. Em produção (`requireProd`), RP_ID e ORIGIN são obrigatórios. */
export function readEnv(source: Record<string, string | undefined>, opts: { requireProd?: boolean } = {}): AppEnv {
  const RP_ID = nonEmpty(source.RP_ID)
  const ORIGIN = nonEmpty(source.ORIGIN)
  if (opts.requireProd && (!RP_ID || !ORIGIN)) throw new Error('RP_ID e ORIGIN são obrigatórios em produção')
  return {
    SETUP_TOKEN: nonEmpty(source.SETUP_TOKEN),
    CRON_SECRET: nonEmpty(source.CRON_SECRET),
    RP_ID: RP_ID ?? 'localhost',
    ORIGIN: ORIGIN ?? 'http://localhost:5173',
    VAPID_PUBLIC: nonEmpty(source.VAPID_PUBLIC),
    VAPID_PRIVATE: nonEmpty(source.VAPID_PRIVATE),
    GEMINI_API_KEY: nonEmpty(source.GEMINI_API_KEY),
    GEMINI_MODEL: nonEmpty(source.GEMINI_MODEL),
    GEMINI_FALLBACK_MODEL: nonEmpty(source.GEMINI_FALLBACK_MODEL),
    VERCEL_URL: nonEmpty(source.VERCEL_URL),
    VERCEL_BRANCH_URL: nonEmpty(source.VERCEL_BRANCH_URL),
  }
}

/** Origens aceitas nas mutações: ORIGIN e, quando existirem, https://VERCEL_URL e https://VERCEL_BRANCH_URL. */
export function allowedOrigins(env: AppEnv): string[] {
  return [env.ORIGIN, ...[env.VERCEL_URL, env.VERCEL_BRANCH_URL].filter(Boolean).map((h) => `https://${h}`)]
}
