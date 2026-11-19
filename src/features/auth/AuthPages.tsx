import { useId, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { isApiError } from '@/api/client.ts'
import { useLogin } from '@/api/queries.ts'
import { Button } from '@/components/Button.tsx'
import { readDraft } from '@/features/composer/draft.ts'

/**
 * Entrar. Na F3 só a senha (o necessário para voltar de uma sessão expirada
 * com o rascunho intacto); a F6 põe a passkey na frente.
 */
export function SignInPage() {
  const login = useLogin()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/'
  const [password, setPassword] = useState('')
  const [hasDraft] = useState(() => readDraft() !== '')
  const id = useId()
  const errorId = useId()

  const error = login.error
    ? isApiError(login.error, 401)
      ? 'Senha errada. Confira e tente de novo.'
      : isApiError(login.error, 429)
        ? 'Muitas tentativas. Espere 15 minutos e tente de novo.'
        : 'Não deu para entrar agora. Tente de novo em instantes.'
    : null

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!password) return
    login.mutate(password, { onSuccess: () => navigate(from, { replace: true }) })
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-gutter">
      <h1 className="text-heading">Entrar</h1>
      <p className="mt-2 text-body text-ink-soft">
        {hasDraft ? 'O que você estava escrevendo ficou guardado.' : 'Bom te ver de novo.'}
      </p>
      <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <label htmlFor={id} className="text-caption text-ink-soft">
            Senha
          </label>
          <input
            id={id}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={!!error || undefined}
            aria-describedby={error ? errorId : undefined}
            className="min-h-11 rounded-btn bg-surface-2 px-3 text-body text-ink outline-none focus-visible:outline-2 focus-visible:outline-accent-ink"
          />
          {error && (
            <p id={errorId} className="text-caption text-accent-ink">
              {error}
            </p>
          )}
        </div>
        <Button type="submit" disabled={!password || login.isPending}>
          Entrar
        </Button>
      </form>
    </main>
  )
}

export function SetupPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-gutter">
      <h1 className="text-heading">Configurar</h1>
      <p className="mt-2 text-body text-ink-soft">Primeiro acesso: informe o token de configuração e crie a sua senha.</p>
    </main>
  )
}
