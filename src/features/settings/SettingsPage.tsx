import { CategoriesSection, MethodsSection, RecurrencesSection } from './CatalogSections.tsx'
import { DataSection, DefaultsSection, ReminderSection, SecuritySection, TokensSection, WipeSection } from './PreferenceSections.tsx'
import { ThemePicker } from './ThemePicker.tsx'

/** Ajustes (spec 5.5): uma página só, seções sem caixa. No desktop, duas colunas. */
export function SettingsPage() {
  return (
    <section aria-labelledby="ajustes-titulo" className="flex flex-1 flex-col gap-10 px-gutter pt-6 pb-16 lg:px-8">
      <h1 id="ajustes-titulo" className="text-heading">
        Ajustes
      </h1>
      <ThemePicker />
      <div className="grid gap-12 lg:grid-cols-2">
        <div className="flex flex-col gap-12">
          <CategoriesSection />
          <MethodsSection />
          <RecurrencesSection />
        </div>
        <div className="flex flex-col gap-12">
          <DefaultsSection />
          <ReminderSection />
          <SecuritySection />
          <TokensSection />
          <DataSection />
          <WipeSection />
        </div>
      </div>
    </section>
  )
}
