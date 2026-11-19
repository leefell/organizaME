import { desc, eq } from 'drizzle-orm'
import { Hono } from 'hono'
import { idParamSchema, tokenCreateSchema } from '../../shared/schemas.ts'
import { newApiToken } from '../auth/api-token.ts'
import { sha256 } from '../auth/crypto.ts'
import { requireSession } from '../auth/session.ts'
import { apiTokens } from '../db/schema.ts'
import { validate, type HonoEnv } from '../http.ts'

const iso = (d: Date | null) => (d ? d.toISOString() : null)
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s)

/** Tokens de API do bot: o token em claro aparece uma única vez; no banco, só o sha256. */
export const tokenRoutes = new Hono<HonoEnv>()
  .use(requireSession)
  .get('/', async (c) => {
    const rows = await c.get('deps').db.select().from(apiTokens).orderBy(desc(apiTokens.createdAt))
    return c.json(
      rows.map((t) => ({ id: t.id, name: t.name, createdAt: t.createdAt.toISOString(), lastUsedAt: iso(t.lastUsedAt), revokedAt: iso(t.revokedAt) })),
    )
  })
  .post('/', validate('json', tokenCreateSchema), async (c) => {
    const token = newApiToken()
    const [row] = await c.get('deps').db.insert(apiTokens).values({ name: c.req.valid('json').name, tokenHash: sha256(token) }).returning()
    return c.json({ id: row!.id, name: row!.name, token }, 201)
  })
  .delete('/:id', validate('param', idParamSchema), async (c) => {
    const { id } = c.req.valid('param')
    if (isUuid(id)) await c.get('deps').db.update(apiTokens).set({ revokedAt: c.get('deps').now() }).where(eq(apiTokens.id, id))
    return c.body(null, 204)
  })
