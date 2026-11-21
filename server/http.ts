import type { Context } from 'hono'
import { validator } from 'hono/validator'
import type { z } from 'zod'
import type { AppEnv } from './env.ts'
import type { Db } from './db/types.ts'
import type { AssistantModel } from './assistant/model.ts'

export interface PushTarget {
  endpoint: string
  keys: { p256dh: string; auth: string }
}
export interface PushPayload {
  title: string
  body: string
  url: string
}
/** Envia um Web Push. `gone`: a inscrição expirou (404/410) e deve ser apagada. */
export type SendPush = (target: PushTarget, payload: PushPayload) => Promise<{ ok: boolean; gone?: boolean }>

export interface AppDeps {
  sendPush: SendPush
  db: Db
  now: () => Date
  env: AppEnv
  /** Modelo do assistente (Gemini em produção; roteiro falso nos testes). Ausente = assistente desligado. */
  assistantModel?: AssistantModel
  /** Custo do bcrypt (padrão 12; os testes usam 4). */
  passwordCost?: number
}

export type HonoEnv = {
  Variables: {
    deps: AppDeps
    /** Preenchido pelos middlewares de auth (A5). */
    sessionId?: string
    apiTokenId?: string
  }
}

export type Ctx = Context<HonoEnv>

/** Corpo de erro padrão do contrato: `{ error, details? }`. */
export function fail(c: Context, status: 400 | 401 | 403 | 404 | 409 | 410 | 422 | 429 | 500 | 503, error: string, details?: unknown) {
  return c.json(details === undefined ? { error } : { error, details }, status)
}

type Target = 'json' | 'param' | 'query'

/** Valida com um schema de `shared/schemas.ts`; 400 `{ error: 'invalid_<alvo>', details: [{ path, message }] }`. */
export function validate<S extends z.ZodType, T extends Target>(target: T, schema: S) {
  return validator(target, (value, c) => {
    const r = schema.safeParse(value)
    if (!r.success) {
      const details = r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }))
      return fail(c, 400, `invalid_${target === 'json' ? 'body' : target}`, details)
    }
    return r.data as z.output<S>
  })
}
