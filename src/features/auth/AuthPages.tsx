import { useQueryClient } from '@tanstack/react-query'
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { useApi } from '@/api/api-context.ts'
import { isApiError } from '@/api/client.ts'
import { isDemo } from '@/api/index.ts'
import { qk, useLogin, useSetupStatus } from '@/api/queries.ts'
import { Button } from '@/components/Button.tsx'
import { readDraft } from '@/features/composer/draft.ts'
import { passkeyAvailable } from '@/lib/passkey.ts'
import { applyStarter } from './starter.ts'

const fieldInput =
  'min-h-11 rounded-btn bg-surface-2 px-3 text-body text-ink outline-none focus-visible:outline-2 focus-visible:outline-accent-ink'

function Field({ label, error, children }: { label: string; error?: string | null; children: (id: string, describedBy?: string) => ReactNode }) {
  const id = useId()
  const errId = useId()
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-caption text-ink-soft">
        {label}
      </label>
      {children(id, error ? errId : undefined)}
      {error && (
        <p id={errId} className="text-caption text-accent-ink">
          {error}
        </p>
      )}
    </div>
  )
}

function AuthLayout({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-gutter py-12">
      <p className="text-body-strong">organizaME</p>
      <h1 className="mt-8 text-heading">{title}</h1>
      <p className="mt-2 text-body text-ink-soft">{lead}</p>
      {children}
    </main>
  )
}

const supportsPasskey = () => passkeyAvailable()

/** Entrar: passkey primeiro, senha como alternativa. */
export function SignInPage() {
  const api = useApi()
  const qc = useQueryClient()
  const status = useSetupStatus()
  const login = useLogin()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/'
  const [password, setPassword] = useState('')
  const [hasDraft] = useState(() => readDraft() !== '')
  const [passkeyError, setPasskeyError] = useState<string | null>(null)
  const [passkeyBusy, setPasskeyBusy] = useState(false)

  if (status.data?.needsSetup) return <Navigate to="/configurar" replace />

  const error = login.error
    ? isApiError(login.error, 401)
      ? 'Senha errada. Confira e tente de novo.'
      : isApiError(login.error, 429)
        ? 'Muitas tentativas. Espere 15 minutos e tente de novo.'
        : 'Não deu para entrar agora. Tente de novo em instantes.'
    : null

  function done() {
    qc.setQueryData(qk.me, true)
    navigate(from, { replace: true })
  }

  async function withPasskey() {
    setPasskeyError(null)
    setPasskeyBusy(true)
    try {
      const { startAuthentication } = await import('@simplewebauthn/browser')
      const optionsJSON = await api.passkeyLoginOptions()
      const response = await startAuthentication({ optionsJSON })
      await api.passkeyLoginVerify({ response })
      done()
    } catch (e) {
      const name = (e as { name?: string })?.name
      setPasskeyError(
        name === 'NotAllowedError' || name === 'AbortError'
          ? 'Passkey cancelada. Tente de novo ou use a senha.'
          : 'A passkey não funcionou aqui. Use a senha.',
      )
    } finally {
      setPasskeyBusy(false)
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!password) return
    login.mutate(password, { onSuccess: done })
  }

  return (
    <AuthLayout
      title="Entrar"
      lead={isDemo ? 'Esta é a demonstração: qualquer senha entra.' : hasDraft ? 'O que você estava escrevendo ficou guardado.' : 'Bom te ver de novo.'}
    >
      {supportsPasskey() && (
        <div className="mt-8 flex flex-col gap-2">
          <Button onClick={withPasskey} disabled={passkeyBusy}>
            {passkeyBusy ? 'Esperando a passkey…' : 'Entrar com passkey'}
          </Button>
          {passkeyError && <p className="text-caption text-accent-ink">{passkeyError}</p>}
          <p className="mt-6 text-caption text-ink-soft">Ou com a senha</p>
        </div>
      )}
      <form onSubmit={onSubmit} className={`${supportsPasskey() ? 'mt-2' : 'mt-8'} flex flex-col gap-4`}>
        <Field label="Senha" error={error}>
          {(id, describedBy) => (
            <input
              id={id}
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={!!error || undefined}
              aria-describedby={describedBy}
              className={fieldInput}
            />
          )}
        </Field>
        <Button type="submit" variant={supportsPasskey() ? 'quiet' : 'primary'} disabled={!password || login.isPending}>
          Entrar com senha
        </Button>
      </form>
    </AuthLayout>
  )
}

/** Primeiro acesso: token de setup (do ambiente) + senha nova. */
export function SetupPage() {
  const api = useApi()
  const qc = useQueryClient()
  const status = useSetupStatus()
  const navigate = useNavigate()
  const [token, setToken] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [starter, setStarter] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const starterId = useId()

  if (status.data && !status.data.needsSetup && !busy) {
    return (
      <AuthLayout title="Já está configurado" lead="A senha já foi criada neste app.">
        <Link to="/entrar" className="mt-8 text-body-strong text-accent-ink underline underline-offset-4">
          Ir para Entrar
        </Link>
      </AuthLayout>
    )
  }

  const shortPassword = password.length > 0 && password.length < 8
  const mismatch = confirm.length > 0 && confirm !== password
  const canSubmit = !!token && password.length >= 8 && confirm === password && !busy

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!canSubmit) return
    setBusy(true)
    setError(null)
    try {
      await api.setup({ setupToken: token, password })
      await api.login({ password })
      if (starter) await applyStarter(api)
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== qk.me[0] })
      qc.setQueryData(qk.me, true)
      navigate('/', { replace: true })
    } catch (err) {
      setBusy(false)
      setError(
        isApiError(err, 403)
          ? 'Token errado, ou o app já foi configurado. Confira o SETUP_TOKEN do ambiente.'
          : 'Não deu para configurar agora. Tente de novo em instantes.',
      )
    }
  }

  return (
    <AuthLayout title="Configurar" lead="Primeiro acesso: informe o token de configuração do ambiente e crie a sua senha.">
      <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-4">
        <Field label="Token de configuração" error={error}>
          {(id, d) => (
            <input id={id} autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} aria-describedby={d} className={fieldInput} />
          )}
        </Field>
        <Field label="Senha nova (pelo menos 8 caracteres)" error={shortPassword ? 'Use pelo menos 8 caracteres.' : null}>
          {(id, d) => (
            <input id={id} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby={d} className={fieldInput} />
          )}
        </Field>
        <Field label="Repita a senha" error={mismatch ? 'As senhas não batem.' : null}>
          {(id, d) => (
            <input id={id} type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-describedby={d} className={fieldInput} />
          )}
        </Field>
        <label htmlFor={starterId} className="flex items-start gap-3 py-2">
          <input id={starterId} type="checkbox" checked={starter} onChange={(e) => setStarter(e.target.checked)} className="mt-1 size-5 accent-[var(--accent)]" />
          <span className="text-body">
            Começar com categorias e formas de pagamento sugeridas
            <span className="block text-caption text-ink-soft">Mercado, Comer fora, Transporte… e Pix, Débito, Dinheiro. Dá para mudar tudo em Ajustes.</span>
          </span>
        </label>
        <Button type="submit" disabled={!canSubmit}>
          {busy ? 'Configurando…' : 'Criar senha e entrar'}
        </Button>
      </form>
    </AuthLayout>
  )
}
