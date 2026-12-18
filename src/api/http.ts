import { ApiError, type ApiClient } from './client.ts'

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE'

/** Adaptador de produção: fetch em /api com o cookie de sessão (mesma origem). */
export function createHttpApi(base = '/api', fetchImpl: typeof fetch = (...a) => fetch(...a)): ApiClient {
  async function send(method: Method, path: string, body?: unknown): Promise<Response> {
    let res: Response
    try {
      res = await fetchImpl(base + path, {
        method,
        credentials: 'same-origin',
        headers: body === undefined ? { Accept: 'application/json' } : { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
    } catch {
      throw new ApiError(0, 'network_error')
    }
    if (!res.ok) {
      let code = `http_${res.status}`
      let details: unknown
      try {
        const data = (await res.json()) as { error?: unknown; details?: unknown; reply?: unknown }
        if (typeof data.error === 'string') code = data.error
        // 503 assistant_busy traz a frase pronta para a bolha em `reply`.
        details = data.details ?? (typeof data.reply === 'string' ? { reply: data.reply } : undefined)
      } catch {
        // corpo vazio ou não-JSON: fica o código genérico
      }
      throw new ApiError(res.status, code, details)
    }
    return res
  }

  async function json<T>(method: Method, path: string, body?: unknown): Promise<T> {
    const res = await send(method, path, body)
    return (await res.json()) as T
  }

  async function empty(method: Method, path: string, body?: unknown): Promise<void> {
    await send(method, path, body)
  }

  const id = encodeURIComponent

  return {
    setupStatus: () => json('GET', '/setup/status'),
    setup: (b) => empty('POST', '/setup', b),
    login: (b) => empty('POST', '/auth/login', b),
    logout: () => empty('POST', '/auth/logout'),
    changePassword: (b) => empty('POST', '/auth/password', b),
    me: () => json('GET', '/me'),

    passkeyRegisterOptions: () => json('POST', '/auth/passkey/register/options'),
    passkeyRegisterVerify: (b) => empty('POST', '/auth/passkey/register/verify', b),
    passkeyLoginOptions: () => json('POST', '/auth/passkey/login/options'),
    passkeyLoginVerify: (b) => empty('POST', '/auth/passkey/login/verify', b),
    listPasskeys: () => json('GET', '/auth/passkeys'),
    deletePasskey: (x) => empty('DELETE', `/auth/passkeys/${id(x)}`),
    listSessions: () => json('GET', '/auth/sessions'),
    deleteSession: (x) => empty('DELETE', `/auth/sessions/${id(x)}`),

    listCategories: () => json('GET', '/categories'),
    createCategory: (b) => json('POST', '/categories', b),
    updateCategory: (x, b) => json('PATCH', `/categories/${id(x)}`, b),
    deleteCategory: (x) => json('DELETE', `/categories/${id(x)}`),

    listPaymentMethods: () => json('GET', '/payment-methods'),
    createPaymentMethod: (b) => json('POST', '/payment-methods', b),
    updatePaymentMethod: (x, b) => json('PATCH', `/payment-methods/${id(x)}`, b),
    deletePaymentMethod: (x) => json('DELETE', `/payment-methods/${id(x)}`),

    getSettings: () => json('GET', '/settings'),
    updateSettings: (b) => json('PATCH', '/settings', b),
    getParserContext: () => json('GET', '/parser-context'),

    createEntry: (b) => json('POST', '/entries', b),
    createTransaction: (b) => json('POST', '/transactions', b),
    updateTransaction: (x, b) => json('PATCH', `/transactions/${id(x)}`, b),
    deleteTransaction: (x) => empty('DELETE', `/transactions/${id(x)}`),
    deleteInstallmentPlan: (x) => empty('DELETE', `/installments/${id(x)}`),
    importTransactions: (b) => json('POST', '/imports', b),
    askAssistant: (b) => json('POST', '/assistant', b),
    applyAssistantProposal: (x) => json('POST', `/assistant/proposals/${id(x)}/apply`),
    listInstallments: () => json('GET', '/installments'),
    createInstallmentPlan: (b) => json('POST', '/installments', b),
    updateInstallmentPlan: (x, b) => json('PATCH', `/installments/${id(x)}`, b),

    listRecurrences: () => json('GET', '/recurrences'),
    createRecurrence: (b) => json('POST', '/recurrences', b),
    updateRecurrence: (x, b) => json('PATCH', `/recurrences/${id(x)}`, b),
    deleteRecurrence: (x) => empty('DELETE', `/recurrences/${id(x)}`),

    getMonth: (m) => json('GET', `/months/${id(m)}`),
    payStatement: (pm, m, b) => json('POST', `/statements/${id(pm)}/${id(m)}/pay`, b ?? {}),
    unpayStatement: (pm, m) => json('POST', `/statements/${id(pm)}/${id(m)}/unpay`),
    getMetrics: (m) => json('GET', `/metrics?month=${id(m)}`),
    getSavings: () => json('GET', '/savings'),
    createSavingsBox: (b) => json('POST', '/savings/boxes', b),
    updateSavingsBox: (x, b) => json('PATCH', `/savings/boxes/${id(x)}`, b),
    deleteSavingsBox: (x) => empty('DELETE', `/savings/boxes/${id(x)}`),
    setSavingsBalance: (x, b) => json('POST', `/savings/boxes/${id(x)}/balance`, b),

    getStories: () => json('GET', '/stories'),
    markStorySeen: (k) => empty('POST', `/stories/${id(k)}/seen`),

    listTokens: () => json('GET', '/tokens'),
    createToken: (b) => json('POST', '/tokens', b),
    deleteToken: (x) => empty('DELETE', `/tokens/${id(x)}`),
    subscribePush: (b) => empty('POST', '/push/subscription', b),
    unsubscribePush: (endpoint) => empty('DELETE', '/push/subscription', { endpoint }),
    exportCsv: async () => (await send('GET', '/export.csv')).blob(),
    wipeAllData: () => empty('DELETE', '/data'),
  }
}
