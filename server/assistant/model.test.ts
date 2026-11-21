import { describe, expect, it } from 'vitest'
import { ModelHttpError, withFallback, type AssistantModel, type ModelTurn } from './model.ts'

const ok: ModelTurn = { text: 'oi', calls: [], raw: {} }
const req = { system: '', messages: [], tools: [], signal: new AbortController().signal }

describe('withFallback', () => {
  it('modelo principal sobrecarregado passa para o reserva na mesma chamada', async () => {
    const used: string[] = []
    const busy: AssistantModel = async () => {
      used.push('principal')
      throw new ModelHttpError(503)
    }
    const lite: AssistantModel = async () => {
      used.push('reserva')
      return ok
    }
    expect(await withFallback([busy, lite])(req)).toBe(ok)
    expect(used).toEqual(['principal', 'reserva'])
  })

  it('todos sobrecarregados repassa o erro; erro que não é sobrecarga não tenta o reserva', async () => {
    const busy: AssistantModel = async () => {
      throw new ModelHttpError(503)
    }
    await expect(withFallback([busy, busy])(req)).rejects.toBeInstanceOf(ModelHttpError)

    let reserveCalled = false
    const bad: AssistantModel = async () => {
      throw new ModelHttpError(400)
    }
    const lite: AssistantModel = async () => {
      reserveCalled = true
      return ok
    }
    await expect(withFallback([bad, lite])(req)).rejects.toMatchObject({ status: 400 })
    expect(reserveCalled).toBe(false)
  })
})
