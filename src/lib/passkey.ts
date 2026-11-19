/**
 * Passkey só funciona no domínio do RP_ID (produção). Em previews e em dev
 * fora de localhost, a interface mostra só a senha. VITE_RP_ID espelha o
 * RP_ID do servidor; sem ele, vale 'localhost'.
 */
export function passkeyAvailable(hostname: string = window.location.hostname): boolean {
  const rpId = (import.meta.env.VITE_RP_ID as string | undefined)?.trim() || 'localhost'
  return typeof window !== 'undefined' && 'PublicKeyCredential' in window && hostname === rpId
}
