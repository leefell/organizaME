import { Hono } from 'hono'
import { importBodySchema } from '../../shared/schemas.ts'
import { requireSession } from '../auth/session.ts'
import { validate, type HonoEnv } from '../http.ts'
import { importTransactions } from '../services/imports.ts'

/** POST /imports: lote de lançamentos lido de uma fatura ou extrato (a leitura é feita no navegador). */
export const importRoutes = new Hono<HonoEnv>().use(requireSession).post('/', validate('json', importBodySchema), async (c) => {
  const { db, now } = c.get('deps')
  return c.json(await importTransactions(db, c.req.valid('json'), now()), 201)
})
