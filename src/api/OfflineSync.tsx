import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useApi } from './api-context.ts'
import { flushQueue, readQueue } from './offline-queue.ts'
import { qk } from './queries.ts'

/** Reenvia a fila offline ao abrir o app e quando a rede volta. */
export function OfflineSync() {
  const api = useApi()
  const qc = useQueryClient()
  useEffect(() => {
    async function sync() {
      if (readQueue().length === 0) return
      const { sent } = await flushQueue(api)
      if (sent > 0) {
        await Promise.all([qc.invalidateQueries({ queryKey: qk.months }), qc.invalidateQueries({ queryKey: qk.stories })])
      }
    }
    void sync()
    window.addEventListener('online', sync)
    return () => window.removeEventListener('online', sync)
  }, [api, qc])
  return null
}
