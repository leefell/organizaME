import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'

/** Token aleatório de 32 bytes em base64url. */
export const randomToken = (): string => randomBytes(32).toString('base64url')

export const sha256 = (s: string): string => createHash('sha256').update(s).digest('hex')

/** Comparação em tempo constante (compara os hashes para igualar os tamanhos). */
export function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(Buffer.from(sha256(a), 'hex'), Buffer.from(sha256(b), 'hex'))
}
