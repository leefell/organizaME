import type { EntryBody } from '@shared/schemas.ts'
import { isApiError, type ApiClient } from './client.ts'

/**
 * Fila de lançamentos feitos sem rede (localStorage['om:queue']). Reenviada
 * quando a rede volta; o `clientId` torna o reenvio idempotente no servidor.
 */
const KEY = 'om:queue'

export function readQueue(): EntryBody[] {
  try {
    const raw = localStorage.getItem(KEY)
    const list = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(list) ? (list as EntryBody[]) : []
  } catch {
    return []
  }
}

function writeQueue(list: EntryBody[]) {
  try {
    if (list.length) localStorage.setItem(KEY, JSON.stringify(list))
    else localStorage.removeItem(KEY)
  } catch {
    // sem storage: nada a fazer
  }
}

export function enqueue(entry: EntryBody) {
  const list = readQueue().filter((e) => e.clientId !== entry.clientId)
  writeQueue([...list, entry])
}

/** Esvazia a fila (Apagar tudo): nada do que ficou pendente volta depois. */
export function clearQueue() {
  writeQueue([])
}

export function dequeue(clientId: string) {
  writeQueue(readQueue().filter((e) => e.clientId !== clientId))
}

let flushing = false

/** Envia a fila em ordem. Para na primeira falha de rede ou de sessão; descarta o que o servidor recusa (4xx). */
export async function flushQueue(api: ApiClient): Promise<{ sent: number; dropped: number }> {
  if (flushing) return { sent: 0, dropped: 0 }
  flushing = true
  let sent = 0
  let dropped = 0
  try {
    for (const entry of readQueue()) {
      try {
        await api.createEntry(entry)
        sent += 1
      } catch (e) {
        if (isApiError(e, 0) || isApiError(e, 401) || (isApiError(e) && e.status >= 500)) break
        dropped += 1
      }
      writeQueue(readQueue().filter((x) => x.clientId !== entry.clientId))
    }
  } finally {
    flushing = false
  }
  return { sent, dropped }
}
