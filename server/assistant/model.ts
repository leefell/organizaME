/**
 * Interface neutra do modelo do assistente. Produção: Gemini (REST generateContent com function
 * calling). Testes: um roteiro falso injetado em `AppDeps.assistantModel`.
 */

export interface ToolCall {
  /** Id da chamada (Gemini 3 manda; a resposta precisa devolver o mesmo). */
  id?: string
  name: string
  args: Record<string, unknown>
}

export type ModelMessage =
  | { role: 'user'; text: string }
  /** `raw` = conteúdo original do provedor, devolvido intacto (guarda as thought signatures). */
  | { role: 'model'; text: string | null; calls: ToolCall[]; raw?: unknown }
  | { role: 'tool'; results: { id?: string; name: string; response: unknown }[] }

export interface ToolDeclaration {
  name: string
  description: string
  /** JSON Schema dos argumentos. */
  parameters: Record<string, unknown>
}

export interface ModelTurn {
  text: string | null
  calls: ToolCall[]
  raw?: unknown
}

export type AssistantModel = (req: { system: string; messages: ModelMessage[]; tools: ToolDeclaration[]; signal: AbortSignal }) => Promise<ModelTurn>

/** Erro HTTP do provedor; 429/500/503 são temporários e valem nova tentativa. */
export class ModelHttpError extends Error {
  readonly status: number
  readonly retryAfterMs: number | null
  constructor(status: number, retryAfterMs: number | null = null) {
    super(`modelo ${status}`)
    this.status = status
    this.retryAfterMs = retryAfterMs
  }
}

/** O modelo seguiu sobrecarregado depois das novas tentativas. */
export class ModelBusyError extends Error {}

const RETRYABLE = new Set([429, 500, 503])
/** Esperas entre tentativas (2 novas tentativas). */
export const RETRY_DELAYS_MS = [800, 2000]

/**
 * Chama o modelo repetindo em 429/500/503 até 2 vezes (0,8 s e 2 s, ou o Retry-After), sem passar do
 * prazo `deadline`. Se ainda falhar por sobrecarga, lança `ModelBusyError`.
 */
export async function callWithRetry(model: AssistantModel, req: Parameters<AssistantModel>[0], deadline: number): Promise<ModelTurn> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await model(req)
    } catch (err) {
      if (!(err instanceof ModelHttpError) || !RETRYABLE.has(err.status)) throw err
      const wait = err.retryAfterMs ?? RETRY_DELAYS_MS[attempt]
      if (wait === undefined || attempt >= RETRY_DELAYS_MS.length || Date.now() + wait >= deadline) throw new ModelBusyError(err.message)
      await new Promise((r) => setTimeout(r, wait))
    }
  }
}

function retryAfterMs(h: string | null): number | null {
  if (!h) return null
  const s = Number(h)
  if (Number.isFinite(s)) return Math.max(0, s * 1000)
  const at = Date.parse(h)
  return Number.isNaN(at) ? null : Math.max(0, at - Date.now())
}

const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models'
/**
 * Medido em 2026-11-21 no free tier: os Flash "cheios" (3.8, flash-latest) davam 503 ou não respondiam,
 * o 3.5-flash levava ~13 s, e os flash-lite respondiam com ferramentas em ~1 s. Troque com GEMINI_MODEL.
 */
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite'
/** Reserva quando o principal está sobrecarregado (GEMINI_FALLBACK_MODEL; "none" desliga). */
export const DEFAULT_GEMINI_FALLBACK_MODEL = 'gemini-3.1-flash-lite'
/** Prazo de uma chamada ao modelo; passou disso, conta como sobrecarga e tenta o próximo. */
export const GEMINI_CALL_TIMEOUT_MS = 12_000

/**
 * Tenta os modelos em ordem: se um responde sobrecarregado (429/500/503), passa ao próximo na mesma
 * chamada. Só repassa o erro (para o callWithRetry) quando todos estão sobrecarregados.
 */
export function withFallback(models: AssistantModel[]): AssistantModel {
  return async (req) => {
    let last: unknown
    for (const m of models) {
      try {
        return await m(req)
      } catch (err) {
        if (!(err instanceof ModelHttpError) || !RETRYABLE.has(err.status)) throw err
        last = err
      }
    }
    throw last
  }
}

interface GeminiPart {
  text?: string
  functionCall?: { id?: string; name: string; args?: Record<string, unknown> }
  functionResponse?: { id?: string; name: string; response: unknown }
  thoughtSignature?: string
  thought?: boolean
}
interface GeminiContent {
  role: 'user' | 'model'
  parts: GeminiPart[]
}

function toGemini(m: ModelMessage): GeminiContent {
  if (m.role === 'user') return { role: 'user', parts: [{ text: m.text }] }
  if (m.role === 'tool') {
    return { role: 'user', parts: m.results.map((r) => ({ functionResponse: { ...(r.id ? { id: r.id } : {}), name: r.name, response: { result: r.response } } })) }
  }
  if (m.raw) return m.raw as GeminiContent
  return { role: 'model', parts: [...(m.text ? [{ text: m.text }] : []), ...m.calls.map((c) => ({ functionCall: { ...(c.id ? { id: c.id } : {}), name: c.name, args: c.args } }))] }
}

/** Modelo principal + reserva mais leve. `fallback: 'none'` desliga a reserva. */
export function createGeminiChain(apiKey: string, primary?: string, fallback?: string): AssistantModel {
  const main = createGeminiModel(apiKey, primary ?? DEFAULT_GEMINI_MODEL)
  const reserve = fallback === 'none' ? null : (fallback ?? DEFAULT_GEMINI_FALLBACK_MODEL)
  return reserve ? withFallback([main, createGeminiModel(apiKey, reserve)]) : main
}

/** Gemini via REST. Não manda nada além do que o loop monta (frase, contexto e resultados de leitura). */
export function createGeminiModel(apiKey: string, model = DEFAULT_GEMINI_MODEL): AssistantModel {
  return async ({ system, messages, tools, signal }) => {
    // Prazo por chamada: modelo sobrecarregado às vezes não responde nada; tratar como 503 e passar a vez.
    const callSignal = AbortSignal.any([signal, AbortSignal.timeout(GEMINI_CALL_TIMEOUT_MS)])
    let res: Response
    try {
      res = await fetch(`${GEMINI_URL}/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      signal: callSignal,
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: messages.map(toGemini),
        tools: [{ functionDeclarations: tools.map((t) => ({ name: t.name, description: t.description, parametersJsonSchema: t.parameters })) }],
        // Gemini 3 raciocina em "high" por padrão: lento demais para um assistente de chat com várias voltas.
        generationConfig: { thinkingConfig: { thinkingLevel: 'low' } },
      }),
      })
    } catch (err) {
      if (signal.aborted) throw err // prazo total do assistente: não é culpa deste modelo
      console.error(`[assistant] gemini ${model} não respondeu em ${GEMINI_CALL_TIMEOUT_MS} ms`)
      throw new ModelHttpError(503)
    }
    if (!res.ok) {
      console.error(`[assistant] gemini ${model} respondeu ${res.status}`)
      throw new ModelHttpError(res.status, retryAfterMs(res.headers.get('retry-after')))
    }
    const body = (await res.json()) as { candidates?: { content?: GeminiContent }[] }
    const content = body.candidates?.[0]?.content
    if (!content?.parts) throw new Error('gemini: resposta vazia')
    const text = content.parts.filter((p) => p.text && !p.thought).map((p) => p.text).join('') || null
    const calls = content.parts.filter((p) => p.functionCall).map((p) => ({ id: p.functionCall!.id, name: p.functionCall!.name, args: p.functionCall!.args ?? {} }))
    return { text, calls, raw: content }
  }
}
