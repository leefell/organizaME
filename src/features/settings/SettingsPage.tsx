import { ThemePicker } from './ThemePicker.tsx'

/** Ajustes (spec 5.5). Na F1 só o tema; o resto chega na F6. */
export function SettingsPage() {
  return (
    <section aria-labelledby="ajustes-titulo" className="flex flex-1 flex-col gap-8 px-gutter pt-6 pb-12 lg:px-8">
      <h1 id="ajustes-titulo" className="text-heading">
        Ajustes
      </h1>
      <ThemePicker />
    </section>
  )
}
