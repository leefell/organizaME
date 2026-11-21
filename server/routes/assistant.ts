import { Hono } from 'hono'
import { assistantBodySchema, idParamSchema } from '../../shared/schemas.ts'
import { requireSessionOrBearer } from '../auth/api-token.ts'
import { hit } from '../auth/rate-limit.ts'
import { fail, validate, type HonoEnv } from '../http.ts'
import { applyProposal, runAssistant } from '../assistant/run.ts'

export const ASSISTANT_MAX_PER_HOUR = 30

/** Assistente: sessão ou bearer (bot). Sem modelo configurado → `{ unavailable: true }`. */
export const assistantRoutes = new Hono<HonoEnv>()
  .use(requireSessionOrBearer)
  .post('/', validate('json', assistantBodySchema), async (c) => {
    const { db, now, assistantModel } = c.get('deps')
    if (!assistantModel) return c.json({ unavailable: true as const })
    const t = now()
    if ((await hit(db, 'assistant:messages', t, 60 * 60_000)) > ASSISTANT_MAX_PER_HOUR) return fail(c, 429, 'rate_limited')
    return c.json(await runAssistant(db, assistantModel, c.req.valid('json'), t))
  })
  .post('/proposals/:id/apply', validate('param', idParamSchema), async (c) => {
    const { db, now } = c.get('deps')
    return c.json(await applyProposal(db, c.req.valid('param').id, now()))
  })
