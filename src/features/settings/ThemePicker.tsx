import { useSession, useUpdateSettings } from '@/api/queries.ts'
import { useTheme } from '@/theme/theme-context.ts'
import { THEME_LABELS, THEME_PREFERENCES, type ThemeName, type ThemePreference } from '@/theme/themes.ts'

function Preview({ theme }: { theme: ThemeName }) {
  // data-theme local: a miniatura renderiza com os tokens reais daquele tema.
  return (
    <div data-theme={theme} aria-hidden="true" className="flex h-full flex-1 flex-col justify-between bg-bg p-3 text-ink">
      <div className="flex gap-1.5" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className="size-3 rounded-pill" style={{ background: `var(--story-${i})` }} />
        ))}
      </div>
      <div>
        <div className="text-caption text-ink-soft">livres</div>
        <div className="text-title">R$ 1.284</div>
      </div>
      <div className="h-2 w-10 rounded-pill bg-accent" aria-hidden="true" />
    </div>
  )
}

/** Escolha de tema com pré-visualização ao vivo (spec 5.5, Ajustes). */
export function ThemePicker() {
  const { theme, setTheme } = useTheme()
  const session = useSession()
  const update = useUpdateSettings()
  // Aplica na hora e guarda no servidor (vale em outros aparelhos).
  const choose = (t: ThemePreference) => {
    setTheme(t)
    if (session.data) update.mutate({ theme: t })
  }
  return (
    <fieldset>
      <legend className="text-title">Tema</legend>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {THEME_PREFERENCES.map((t: ThemePreference) => {
          const checked = theme === t
          return (
            <label key={t} className="flex cursor-pointer flex-col gap-2">
              <input
                type="radio"
                name="theme"
                value={t}
                checked={checked}
                onChange={() => choose(t)}
                className="peer sr-only"
              />
              <span
                className={`flex h-28 overflow-hidden rounded-btn outline-offset-2 peer-focus-visible:outline-2 peer-focus-visible:outline-accent-ink ${
                  checked ? 'ring-2 ring-accent-ink' : 'ring-1 ring-line'
                }`}
              >
                {t === 'system' ? (
                  <>
                    <Preview theme="leite" />
                    <Preview theme="pimenta" />
                  </>
                ) : (
                  <Preview theme={t} />
                )}
              </span>
              <span className={`text-body ${checked ? 'font-semibold' : 'text-ink-soft'}`}>{THEME_LABELS[t]}</span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
