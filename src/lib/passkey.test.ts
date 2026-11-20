import { afterEach, describe, expect, it, vi } from 'vitest'
import { passkeyAvailable } from './passkey.ts'

describe('passkeyAvailable', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })
  it('esconde fora do domínio do VITE_RP_ID e mantém visível em dev local', () => {
    vi.stubGlobal('PublicKeyCredential', function () {})
    vi.stubEnv('VITE_RP_ID', 'organizame.app')
    expect(passkeyAvailable('organizame.app')).toBe(true)
    expect(passkeyAvailable('organizame-git-pr-3.vercel.app')).toBe(false)
    vi.stubEnv('VITE_RP_ID', '')
    expect(passkeyAvailable('192.168.0.10')).toBe(true)
    vi.stubEnv('VITE_RP_ID', 'localhost')
    expect(passkeyAvailable('localhost')).toBe(true)
  })
})
