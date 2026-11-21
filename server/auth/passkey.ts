import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server'
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server'
import { and, eq, gt, lt } from 'drizzle-orm'
import { passkeys, webauthnChallenges } from '../db/schema.ts'
import type { Db } from '../db/types.ts'
import type { AppEnv } from '../env.ts'

const CHALLENGE_MS = 5 * 60_000
const RP_NAME = 'organizaME'
const USER_ID = new TextEncoder().encode('organizame-owner')

/** Grava o challenge (vale 5 min) e apaga os vencidos, para a tabela não crescer sem limite. */
async function saveChallenge(db: Db, challenge: string, purpose: 'register' | 'login', now: Date) {
  await db.delete(webauthnChallenges).where(lt(webauthnChallenges.expiresAt, now))
  await db.insert(webauthnChallenges).values({ challenge, purpose, expiresAt: new Date(now.getTime() + CHALLENGE_MS) })
}

/** Consome o challenge uma única vez: apaga e devolve se existia, era do propósito certo e não venceu. */
export async function consumeChallenge(db: Db, clientDataJSON: string, purpose: 'register' | 'login', now: Date): Promise<string | null> {
  let challenge: unknown
  try {
    challenge = JSON.parse(Buffer.from(clientDataJSON, 'base64url').toString('utf8')).challenge
  } catch {
    return null
  }
  if (typeof challenge !== 'string') return null
  const [row] = await db
    .delete(webauthnChallenges)
    .where(and(eq(webauthnChallenges.challenge, challenge), eq(webauthnChallenges.purpose, purpose), gt(webauthnChallenges.expiresAt, now)))
    .returning({ challenge: webauthnChallenges.challenge })
  return row?.challenge ?? null
}

export async function registrationOptions(db: Db, env: AppEnv, now: Date) {
  const existing = await db.select({ id: passkeys.id, transports: passkeys.transports }).from(passkeys)
  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID: env.RP_ID,
    userName: 'dono',
    userID: USER_ID,
    attestationType: 'none',
    excludeCredentials: existing.map((p) => ({ id: p.id, transports: p.transports })),
    authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
  })
  await saveChallenge(db, options.challenge, 'register', now)
  return options
}

export async function verifyRegistration(db: Db, env: AppEnv, now: Date, response: RegistrationResponseJSON, name?: string): Promise<boolean> {
  const expectedChallenge = await consumeChallenge(db, response.response.clientDataJSON, 'register', now)
  if (!expectedChallenge) return false
  const result = await verifyRegistrationResponse({ response, expectedChallenge, expectedOrigin: env.ORIGIN, expectedRPID: env.RP_ID })
  if (!result.verified) return false
  const { credential, credentialDeviceType, credentialBackedUp } = result.registrationInfo
  await db.insert(passkeys).values({
    id: credential.id,
    name: name ?? 'Passkey',
    publicKey: Buffer.from(credential.publicKey).toString('base64url'),
    counter: credential.counter,
    transports: credential.transports ?? [],
    deviceType: credentialDeviceType,
    backedUp: credentialBackedUp,
  })
  return true
}

export async function authenticationOptions(db: Db, env: AppEnv, now: Date) {
  const options = await generateAuthenticationOptions({ rpID: env.RP_ID, userVerification: 'preferred' })
  await saveChallenge(db, options.challenge, 'login', now)
  return options
}

export async function verifyAuthentication(db: Db, env: AppEnv, now: Date, response: AuthenticationResponseJSON): Promise<boolean> {
  const expectedChallenge = await consumeChallenge(db, response.response.clientDataJSON, 'login', now)
  if (!expectedChallenge) return false
  const [pk] = await db.select().from(passkeys).where(eq(passkeys.id, response.id))
  if (!pk) return false
  const result = await verifyAuthenticationResponse({
    response,
    expectedChallenge,
    expectedOrigin: env.ORIGIN,
    expectedRPID: env.RP_ID,
    credential: { id: pk.id, publicKey: new Uint8Array(Buffer.from(pk.publicKey, 'base64url')), counter: pk.counter, transports: pk.transports },
  })
  if (!result.verified) return false
  await db.update(passkeys).set({ counter: result.authenticationInfo.newCounter, lastUsedAt: now }).where(eq(passkeys.id, pk.id))
  return true
}
