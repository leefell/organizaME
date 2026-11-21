import type { Hono } from 'hono'
import { createApp } from './app.ts'
import { createTestDb } from './db/test-db.ts'
import { readEnv, type AppEnv } from './env.ts'
import type { AppDeps, HonoEnv, PushPayload, PushTarget, SendPush } from './http.ts'
import type { AssistantModel } from './assistant/model.ts'
import type { Db } from './db/types.ts'

/** "Agora" padrão dos testes: 2026-11-19 12:00 em São Paulo. */
export const TEST_NOW = new Date('2026-11-19T15:00:00Z')
export const TEST_PASSWORD = 'senha-de-teste-123'
export const TEST_ORIGIN = 'http://localhost:5173'

export interface TestApp {
  app: Hono<HonoEnv>
  db: Db
  deps: AppDeps
  /** Pushes "enviados" pelo sendPush falso dos testes. */
  pushes: { target: PushTarget; payload: PushPayload }[]
  /** Faz o setup (se preciso) e o login; devolve o header Cookie da sessão. */
  login(): Promise<string>
  /** Requisição JSON com cookie e Origin corretos. */
  req(method: string, path: string, opts?: { body?: unknown; cookie?: string; headers?: Record<string, string> }): Promise<Response>
}

/** App sobre um banco PGlite novo. `over` troca dependências (relógio, env...). */
export async function testApp(over: { db?: Db; now?: () => Date; env?: Partial<AppEnv>; sendPush?: SendPush; assistantModel?: AssistantModel } = {}): Promise<TestApp> {
  const db = over.db ?? (await createTestDb())
  const pushes: TestApp['pushes'] = []
  const deps: AppDeps = {
    db,
    sendPush: over.sendPush ?? (async (target, payload) => (pushes.push({ target, payload }), { ok: true })),
    now: over.now ?? (() => TEST_NOW),
    passwordCost: 4,
    assistantModel: over.assistantModel,
    env: { ...readEnv({}), SETUP_TOKEN: 'setup-token-de-teste', CRON_SECRET: 'cron-secret-de-teste', ...over.env },
  }
  const app = createApp(deps)

  const req: TestApp['req'] = (method, path, opts = {}) =>
    Promise.resolve(
      app.request(path, {
        method,
        headers: {
          ...(opts.body !== undefined ? { 'content-type': 'application/json' } : {}),
          ...(opts.cookie ? { cookie: opts.cookie } : {}),
          origin: TEST_ORIGIN,
          ...opts.headers,
        },
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      }),
    )

  const login = async () => {
    await req('POST', '/api/setup', { body: { setupToken: deps.env.SETUP_TOKEN, password: TEST_PASSWORD } })
    const res = await req('POST', '/api/auth/login', { body: { password: TEST_PASSWORD } })
    if (res.status !== 204) throw new Error(`login falhou: ${res.status}`)
    return cookieFrom(res)
  }

  return { app, db, deps, pushes, login, req }
}

/** `om_session=...` a partir do Set-Cookie de uma resposta. */
export function cookieFrom(res: Response): string {
  const set = res.headers.get('set-cookie') ?? ''
  return set.split(';')[0] ?? ''
}
