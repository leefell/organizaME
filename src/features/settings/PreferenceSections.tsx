import { useId, useState } from 'react'
import { Link } from 'react-router'
import { useApi } from '@/api/api-context.ts'
import {
  useCreateToken,
  useDeletePasskey,
  useDeleteSession,
  useDeleteToken,
  useLogout,
  usePasskeys,
  usePaymentMethods,
  useSessions,
  useSettings,
  useTokens,
  useUpdateSettings,
  useWipeAllData,
  qk,
} from '@/api/queries.ts'
import { Button } from '@/components/Button.tsx'
import { HoldButton } from '@/components/HoldButton.tsx'
import { useQueryClient } from '@tanstack/react-query'
import { passkeyAvailable } from '@/lib/passkey.ts'
import { ItemRow, Section, SelectField, TextField } from './ui.tsx'

const dt = (iso: string | null) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'nunca')

export function DefaultsSection() {
  const settings = useSettings()
  const methods = usePaymentMethods()
  const update = useUpdateSettings()
  const active = (methods.data ?? []).filter((m) => !m.archivedAt)
  if (!settings.data) return null
  return (
    <Section title="Padrões do lançamento">
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Forma quando o texto não diz"
          value={settings.data.defaultPaymentMethodId ?? ''}
          onChange={(v) => update.mutate({ defaultPaymentMethodId: v || null })}
          options={[{ value: '', label: 'Nenhuma' }, ...active.map((m) => ({ value: m.id, label: m.name }))]}
        />
        <SelectField
          label="Cartão para parcelas"
          value={settings.data.defaultCreditCardId ?? ''}
          onChange={(v) => update.mutate({ defaultCreditCardId: v || null })}
          options={[{ value: '', label: 'Nenhum' }, ...active.filter((m) => m.kind === 'credit').map((m) => ({ value: m.id, label: m.name }))]}
        />
      </div>
    </Section>
  )
}

export function ReminderSection() {
  const settings = useSettings()
  const update = useUpdateSettings()
  const [note, setNote] = useState<string | null>(null)
  if (!settings.data) return null
  const s = settings.data

  async function toggle(on: boolean) {
    setNote(null)
    if (on && 'Notification' in window && Notification.permission !== 'granted') {
      const p = await Notification.requestPermission()
      if (p !== 'granted') setNote('Sem permissão de notificação, o lembrete não chega. Libere nas configurações do navegador.')
    }
    update.mutate({ reminderEnabled: on })
  }

  return (
    <Section title="Lembrete diário">
      <label className="flex items-center gap-3">
        <input type="checkbox" checked={s.reminderEnabled} onChange={(e) => void toggle(e.target.checked)} className="size-5 accent-[var(--accent)]" />
        <span className="text-body">Lembrar se eu não lançar nada no dia</span>
      </label>
      {s.reminderEnabled && (
        <div className="mt-4 max-w-40">
          <TextField label="Horário" type="time" value={s.reminderTime} onChange={(v) => v && update.mutate({ reminderTime: v })} />
        </div>
      )}
      <p className="mt-2 text-caption text-ink-soft">No iPhone, só funciona com o app instalado na tela inicial.</p>
      {note && <p className="mt-2 text-caption text-accent-ink">{note}</p>}
    </Section>
  )
}

export function SecuritySection() {
  const api = useApi()
  const qc = useQueryClient()
  const passkeys = usePasskeys()
  const sessions = useSessions()
  const delPasskey = useDeletePasskey()
  const delSession = useDeleteSession()
  const [pkMsg, setPkMsg] = useState<string | null>(null)

  async function addPasskey() {
    setPkMsg(null)
    try {
      const { startRegistration } = await import('@simplewebauthn/browser')
      const optionsJSON = await api.passkeyRegisterOptions()
      const response = await startRegistration({ optionsJSON })
      await api.passkeyRegisterVerify({ response, name: deviceName() })
      await qc.invalidateQueries({ queryKey: qk.passkeys })
      setPkMsg('Passkey criada. Da próxima vez, é só tocar em "Entrar com passkey".')
    } catch (e) {
      const name = (e as { name?: string })?.name
      setPkMsg(name === 'NotAllowedError' ? 'Cancelado.' : 'Não deu para criar a passkey neste aparelho.')
    }
  }

  return (
    <>
      {passkeyAvailable() && (
      <Section title="Passkeys" action={<Button variant="plain" onClick={addPasskey}>Criar passkey</Button>}>
        <ul>
          {(passkeys.data ?? []).map((p) => (
            <ItemRow
              key={p.id}
              title={p.name}
              meta={`criada ${dt(p.createdAt)} · último uso ${dt(p.lastUsedAt)}`}
              right={
                <Button variant="plain" onClick={() => delPasskey.mutate(p.id)}>
                  Remover
                </Button>
              }
            />
          ))}
        </ul>
        {passkeys.isSuccess && passkeys.data.length === 0 && <p className="text-body text-ink-soft">Nenhuma passkey. Crie uma para entrar sem senha.</p>}
        {pkMsg && <p className="mt-2 text-caption text-ink-soft" role="status">{pkMsg}</p>}
      </Section>
      )}

      <PasswordSection />

      <Section title="Sessões ativas">
        <ul>
          {(sessions.data ?? []).map((s) => (
            <ItemRow
              key={s.id}
              title={s.current ? 'Este aparelho' : shortAgent(s.userAgent)}
              meta={`visto ${dt(s.lastSeenAt)}`}
              right={
                !s.current && (
                  <Button variant="plain" onClick={() => delSession.mutate(s.id)}>
                    Encerrar
                  </Button>
                )
              }
            />
          ))}
        </ul>
      </Section>
    </>
  )
}

function PasswordSection() {
  const api = useApi()
  const qc = useQueryClient()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function save() {
    setMsg(null)
    if (next.length < 8) return setMsg('A senha nova precisa de pelo menos 8 caracteres.')
    setBusy(true)
    try {
      await api.changePassword({ currentPassword: current, newPassword: next })
      setCurrent('')
      setNext('')
      await qc.invalidateQueries({ queryKey: qk.sessions })
      setMsg('Senha trocada. As outras sessões foram encerradas.')
    } catch (e) {
      setMsg((e as { status?: number })?.status === 403 ? 'A senha atual não confere.' : 'Não deu para trocar a senha. Tente de novo.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section title="Senha">
      <div className="space-y-3">
        <TextField label="Senha atual" type="password" value={current} onChange={setCurrent} />
        <TextField label="Senha nova" type="password" value={next} onChange={setNext} hint="Pelo menos 8 caracteres. Encerra as outras sessões." />
        <Button onClick={save} disabled={busy || !current || !next}>
          Trocar senha
        </Button>
        {msg && <p className="text-caption text-ink-soft" role="status">{msg}</p>}
      </div>
    </Section>
  )
}

export function TokensSection() {
  const tokens = useTokens()
  const create = useCreateToken()
  const revoke = useDeleteToken()
  const [name, setName] = useState('')
  const [fresh, setFresh] = useState<string | null>(null)

  return (
    <Section title="Tokens de API (bot)">
      <ul>
        {(tokens.data ?? []).map((t) => (
          <ItemRow
            key={t.id}
            title={t.name}
            meta={t.revokedAt ? `revogado ${dt(t.revokedAt)}` : `último uso ${dt(t.lastUsedAt)}`}
            right={
              !t.revokedAt && (
                <Button variant="plain" onClick={() => revoke.mutate(t.id)}>
                  Revogar
                </Button>
              )
            }
          />
        ))}
      </ul>
      <form
        className="mt-4 flex items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (!name.trim()) return
          create.mutate({ name: name.trim() }, { onSuccess: (r) => (setFresh(r.token), setName('')) })
        }}
      >
        <div className="flex-1">
          <TextField label="Nome do token" value={name} onChange={setName} placeholder="Bot do Telegram" />
        </div>
        <Button type="submit" variant="quiet" disabled={!name.trim() || create.isPending}>
          Criar
        </Button>
      </form>
      {fresh && (
        <div className="mt-4 rounded-btn bg-surface-2 p-3" role="status">
          <p className="text-caption text-ink-soft">Copie agora: ele não aparece de novo.</p>
          <code className="mt-1 block text-body break-all">{fresh}</code>
        </div>
      )}
    </Section>
  )
}

export function DataSection() {
  const api = useApi()
  const logout = useLogout()
  async function exportCsv() {
    const blob = await api.exportCsv()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'organizame.csv'
    a.click()
    URL.revokeObjectURL(url)
  }
  return (
    <Section title="Dados e conta">
      <div className="flex flex-wrap gap-3">
        <Link to="/importar" className="inline-flex min-h-11 items-center justify-center rounded-btn bg-surface-2 px-4 text-body-strong text-ink">
          Importar fatura ou extrato
        </Link>
        <Button variant="quiet" onClick={() => void exportCsv()}>
          Exportar CSV
        </Button>
        <Button variant="quiet" onClick={() => logout.mutate()}>
          Sair
        </Button>
      </div>
    </Section>
  )
}

export function WipeSection() {
  const wipe = useWipeAllData()
  const hintId = useId()
  return (
    <Section title="Apagar tudo">
      <p id={hintId} className="text-body text-ink-soft">
        Apaga lançamentos, parcelas, recorrências, faturas pagas, formas de pagamento, categorias e caixinhas. Ficam a senha, as passkeys, as
        sessões e os tokens. Não dá para desfazer: se quiser guardar, exporte o CSV antes.
      </p>
      <div className="mt-4">
        <HoldButton describedBy={hintId} disabled={wipe.isPending} holdingLabel="Continue segurando…" onConfirm={() => wipe.mutate()}>
          {wipe.isPending ? 'Apagando…' : 'Segure para apagar tudo'}
        </HoldButton>
      </div>
      <p className="mt-2 text-caption text-ink-soft" role="status">
        {wipe.isSuccess ? 'Tudo apagado. O app está zerado.' : wipe.isError ? 'Não deu para apagar. Tente de novo.' : ''}
      </p>
    </Section>
  )
}

function shortAgent(ua: string | null) {
  if (!ua) return 'Aparelho desconhecido'
  const os = /iPhone|iPad/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : 'Outro'
  const br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : /Firefox\//.test(ua) ? 'Firefox' : ''
  return `${br} no ${os}`.trim()
}

function deviceName() {
  return shortAgent(navigator.userAgent).slice(0, 60)
}
