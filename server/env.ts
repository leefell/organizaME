/** Variáveis de ambiente que o app usa. Nenhum segredo tem valor padrão. */
export interface AppEnv {
  SETUP_TOKEN?: string
  CRON_SECRET?: string
  /** Domínio do WebAuthn (ex.: organizame.vercel.app; em dev, localhost). */
  RP_ID: string
  /** Origem pública do app (ex.: https://organizame.vercel.app). Usada no WebAuthn e na checagem de Origin. */
  ORIGIN: string
  VAPID_PUBLIC?: string
  VAPID_PRIVATE?: string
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
  }
}
