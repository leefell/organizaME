/**
 * Passkey só funciona no domínio do RP_ID (produção). Com VITE_RP_ID definido
 * (espelho do RP_ID do servidor), a interface esconde a passkey em qualquer
 * outro host (previews, dev por IP). Sem VITE_RP_ID, ou em localhost (dev
 * local), fica visível.
 */
export function passkeyAvailable(hostname: string = window.location.hostname): boolean {
  if (typeof window === 'undefined' || !('PublicKeyCredential' in window)) return false
  const rpId = (import.meta.env.VITE_RP_ID as string | undefined)?.trim()
  return !rpId || rpId === 'localhost' || hostname === rpId
}
