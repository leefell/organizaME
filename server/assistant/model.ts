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

const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models'
/** Flash do free tier; troque com GEMINI_MODEL sem mexer no código. */
export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash'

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

/** Gemini via REST. Não manda nada além do que o loop monta (frase, contexto e resultados de leitura). */
export function createGeminiModel(apiKey: string, model = DEFAULT_GEMINI_MODEL): AssistantModel {
  return async ({ system, messages, tools, signal }) => {
    const res = await fetch(`${GEMINI_URL}/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      signal,
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: messages.map(toGemini),
        tools: [{ functionDeclarations: tools.map((t) => ({ name: t.name, description: t.description, parametersJsonSchema: t.parameters })) }],
      }),
    })
    if (!res.ok) throw new Error(`gemini ${res.status}`)
    const body = (await res.json()) as { candidates?: { content?: GeminiContent }[] }
    const content = body.candidates?.[0]?.content
    if (!content?.parts) throw new Error('gemini: resposta vazia')
    const text = content.parts.filter((p) => p.text && !p.thought).map((p) => p.text).join('') || null
    const calls = content.parts.filter((p) => p.functionCall).map((p) => ({ id: p.functionCall!.id, name: p.functionCall!.name, args: p.functionCall!.args ?? {} }))
    return { text, calls, raw: content }
  }
}
