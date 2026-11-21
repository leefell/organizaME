/** Erro de regra de negócio com o código do contrato (`{ error }`). */
export class DomainError extends Error {
  readonly status: 404 | 409 | 410 | 422
  readonly code: string
  constructor(status: 404 | 409 | 410 | 422, code: string) {
    super(code)
    this.status = status
    this.code = code
  }
}
