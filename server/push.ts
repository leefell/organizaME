import { sendNotification, setVapidDetails } from 'web-push'
import type { AppEnv } from './env.ts'
import type { SendPush } from './http.ts'

/** Web Push real (VAPID). Sem chaves configuradas, não envia nada. */
export function createWebPush(env: AppEnv): SendPush {
  if (!env.VAPID_PUBLIC || !env.VAPID_PRIVATE) return async () => ({ ok: false })
  setVapidDetails(env.ORIGIN, env.VAPID_PUBLIC, env.VAPID_PRIVATE)
  return async (target, payload) => {
    try {
      await sendNotification(target, JSON.stringify(payload), { TTL: 3600 })
      return { ok: true }
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode
      return { ok: false, gone: status === 404 || status === 410 }
    }
  }
}
