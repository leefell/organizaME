import { useState } from 'react'
import { Button } from '@/components/Button.tsx'
import { Chip } from '@/components/Chip.tsx'
import { NumberDisplay } from '@/components/NumberDisplay.tsx'
import { Sheet } from '@/components/Sheet.tsx'
import { ThemePicker } from '@/features/settings/ThemePicker.tsx'

/** Vitrine dos componentes base, só em desenvolvimento (/dev/componentes). */
export function DevComponentsPage() {
  const [sheet, setSheet] = useState(false)
  const [picked, setPicked] = useState('comer-fora')

  return (
    <div className="flex flex-col gap-12 px-gutter pt-6 pb-16 lg:px-8">
      <h1 className="text-heading">Componentes</h1>

      <section className="flex flex-col gap-3">
        <h2 className="text-title">Tipografia</h2>
        <p className="text-caption text-ink-soft">caption 13/18, previsto</p>
        <p className="text-body">body 16/24: Almoço no Restaurante da esquina</p>
        <p className="text-body-strong">body-strong 16/24</p>
        <p className="text-title">title 20/26</p>
        <p className="text-heading">heading 28/32</p>
        <div>
          <p className="text-caption text-ink-soft">livres até dia 30</p>
          <NumberDisplay cents={128400} hideZeroCents size="figure" />
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-title">Valores</h2>
        <ul className="max-w-md">
          {[
            { t: 'Almoço', c: 'Comer fora', v: 3200, k: 'expense' as const },
            { t: 'Uber', c: 'Transporte', v: 1840, k: 'expense' as const },
            { t: 'Salário', c: 'Trabalho', v: 650000, k: 'income' as const },
            { t: 'Aluguel', c: 'Casa · previsto', v: 180000, k: 'expense' as const, soft: true },
          ].map((r) => (
            <li key={r.t} className="flex items-baseline justify-between gap-4 border-b border-line py-3">
              <span>
                <span className="text-body">{r.t}</span>
                <span className="ml-2 text-caption text-ink-soft">{r.c}</span>
              </span>
              <NumberDisplay cents={r.v} kind={r.k} soft={r.soft} />
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-title">Fichas</h2>
        <div className="flex flex-wrap gap-2">
          <Chip>R$ 32</Chip>
          <Chip>Comer fora</Chip>
          <Chip>hoje</Chip>
          <Chip muted>Pix</Chip>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Sugestões de categoria">
          {['comer-fora', 'mercado', 'casa'].map((id) => (
            <Chip key={id} selected={picked === id} onClick={() => setPicked(id)}>
              {id === 'comer-fora' ? 'Comer fora' : id === 'mercado' ? 'Mercado' : 'Casa'}
            </Chip>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-title">Botões e sheet</h2>
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => setSheet(true)}>Abrir formulário</Button>
          <Button variant="quiet">Pagar fatura</Button>
          <Button variant="plain">Desfazer</Button>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-title">Histórias</h2>
        <div className="grid grid-cols-5 gap-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="flex aspect-[9/16] items-end rounded-btn p-2 text-title"
              style={{ background: `var(--story-fill-${i})`, color: `var(--on-story-${i})` }}
            >
              R$ 86
            </div>
          ))}
        </div>
      </section>

      <ThemePicker />

      <Sheet
        open={sheet}
        onClose={() => setSheet(false)}
        title="Editar lançamento"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="plain" onClick={() => setSheet(false)}>
              Cancelar
            </Button>
            <Button onClick={() => setSheet(false)}>Salvar</Button>
          </div>
        }
      >
        <label className="mt-2 flex flex-col gap-1">
          <span className="text-caption text-ink-soft">Título</span>
          <input
            defaultValue="Almoço"
            className="min-h-11 rounded-btn bg-surface-2 px-3 text-body text-ink outline-none focus-visible:outline-2 focus-visible:outline-accent-ink"
          />
        </label>
      </Sheet>
    </div>
  )
}
