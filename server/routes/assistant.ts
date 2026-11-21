import { Hono } from 'hono'
import { assistantBodySchema, idParamSchema } from '../../shared/schemas.ts'
import { requireSessionOrBearer } from '../auth/api-token.ts'
import { hit } from '../auth/rate-limit.ts'
import { fail, validate, type HonoEnv } from '../http.ts'
import { applyProposal, runAssistant } from '../assistant/run.ts'
import { ModelBusyError } from '../assistant/model.ts'

export const ASSISTANT_BUSY_REPLY = 'O assistente está ocupado agora. Tente de novo em instantes.'

export const ASSISTANT_MAX_PER_HOUR = 30

/** Assistente: sessão ou bearer (bot). Sem modelo configurado → `{ unavailable: true }`. */
export const assistantRoutes = new Hono<HonoEnv>()
  .use(requireSessionOrBearer)
  .post('/', validate('json', assistantBodySchema), async (c) => {
    const { db, now, assistantModel } = c.get('deps')
    if (!assistantModel) return c.json({ unavailable: true as const })
    const t = now()
    if ((await hit(db, 'assistant:messages', t, 60 * 60_000)) > ASSISTANT_MAX_PER_HOUR) return fail(c, 429, 'rate_limited')
    try {
      return c.json(await runAssistant(db, assistantModel, c.req.valid('json'), t))
    } catch (err) {
      // Modelo sobrecarregado mesmo após as novas tentativas: 503 com a frase para o front mostrar.
      if (err instanceof ModelBusyError) return c.json({ error: 'assistant_busy', reply: ASSISTANT_BUSY_REPLY }, 503)
      throw err
    }
  })
  .post('/proposals/:id/apply', validate('param', idParamSchema), async (c) => {
    const { db, now } = c.get('deps')
    return c.json(await applyProposal(db, c.req.valid('param').id, now()))
  })
