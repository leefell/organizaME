export const REPO_URL = 'https://github.com/leefell/organizaME'

/** Faixa fixa da demonstração pública: dados de exemplo, nada é salvo, link para o código. */
export function DemoBanner() {
  return (
    <p role="note" className="bg-surface-2 px-gutter py-2 text-center text-caption text-ink-soft lg:px-8">
      <span className="font-semibold text-ink">Demonstração</span> com dados de exemplo. Nada é salvo: recarregar a página volta ao começo.{' '}
      <a href={REPO_URL} className="underline underline-offset-2">
        Ver o código
      </a>
    </p>
  )
}
