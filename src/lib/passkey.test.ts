import { afterEach, describe, expect, it, vi } from 'vitest'
import { passkeyAvailable } from './passkey.ts'

describe('passkeyAvailable', () => {
  afterEach(() => vi.unstubAllEnvs())
  it('só no domínio do RP_ID', () => {
    vi.stubGlobal('PublicKeyCredential', function () {})
    vi.stubEnv('VITE_RP_ID', 'organizame.app')
    expect(passkeyAvailable('organizame.app')).toBe(true)
    expect(passkeyAvailable('organizame-git-pr-3.vercel.app')).toBe(false)
    vi.unstubAllGlobals()
  })
})
