import { useCallback, useMemo, useState } from 'react'
import { addMonthsToKey } from '@shared/dates.ts'
import type { Transaction } from '@shared/types.ts'
import { isApiError } from '@/api/client.ts'
import { dequeue, enqueue } from '@/api/offline-queue.ts'
import {
  optimisticTransaction,
  useCreateEntry,
  useDeleteInstallmentPlan,
  useDeleteTransaction,
  useMonth,
  useParserContext,
  useUpdateTransaction,
} from '@/api/queries.ts'
import { Composer, type SendInput, type SendOutcome } from '@/features/composer/Composer.tsx'
import { categoryName } from '@/features/composer/labels.ts'
import { useCurrentMonth, useToday } from '@/lib/clock.ts'
import { StoriesRow } from '@/features/stories/StoriesRow.tsx'
import { FeedbackToast, type Feedback } from './FeedbackToast.tsx'
import { FreeSummary } from './FreeSummary.tsx'
import { SavedLine } from './SavedLine.tsx'
import { TodayList } from './TodayList.tsx'
import { feedbackMessage, rowKey } from './today-utils.ts'

/** Hoje (spec 5.1): número do mês, faturas à parte, lançamentos do dia e o campo. */
export function TodayPage() {
  const today = useToday()
  const month = useCurrentMonth()
  const view = useMonth(month)
  const next = useMonth(addMonthsToKey(month, 1))
  const ctx = useParserContext()
  const create = useCreateEntry()
  const update = useUpdateTransaction()
  const removeTx = useDeleteTransaction()
  const removePlan = useDeleteInstallmentPlan()
  const [flying, setFlying] = useState<Transaction | null>(null)
  const [feedback, setFeedback] = useState<Feedback | null>(null)

  const categories = useMemo(() => ctx.data?.categories ?? [], [ctx.data])
  const methods = ctx.data?.paymentMethods ?? []

  const todays = useMemo(() => {
    const list = (view.data?.transactions ?? []).filter((t) => t.date === today && !t.projected)
    if (flying && !list.some((t) => rowKey(t) === rowKey(flying))) list.push(flying)
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }, [view.data, today, flying])

  const openStatements = useMemo(() => {
    const all = [...(view.data?.statements ?? []), ...(next.data?.statements ?? [])]
    const seen = new Set<string>()
    return all.filter((s) => {
      const k = `${s.paymentMethodId}:${s.month}`
      if (seen.has(k) || s.status === 'paid' || s.totalCents === 0) return false
      seen.add(k)
      return true
    })
  }, [view.data, next.data])

  const onSend = useCallback(
    async ({ text, clientId, overrides, parsed, extras }: SendInput): Promise<SendOutcome> => {
      // Síncrono, no mesmo evento que limpa o campo: a linha nasce já com o layoutId da ficha.
      const optimistic = optimisticTransaction({ text, clientId, overrides, parsed }, categories)
      if (optimistic && optimistic.date === today) setFlying(optimistic)
      setFeedback(null)
      try {
        const result = await create.mutateAsync({ text, clientId, overrides, parsed })
        const first = result.transactions[0]
        const hasExtras = !!extras.note?.trim() || !!extras.status
        if (first && hasExtras && result.transactions.length === 1) {
          await update.mutateAsync({ id: first.id, note: extras.note?.trim() || null, ...(extras.status ? { status: extras.status } : {}) })
        }
        setFeedback({
          id: clientId,
          message: feedbackMessage(result, categoryName(categories, result.feedback.categoryId), today),
          onUndo: () => {
            if (first?.installmentPlanId) removePlan.mutate(first.installmentPlanId)
            else for (const t of result.transactions) removeTx.mutate(t.id)
          },
        })
        return 'ok'
      } catch (e) {
        if (isApiError(e, 422)) {
          if (e.code === 'missing_amount' || e.code === 'no_credit_card' || e.code === 'amount_too_large' || e.code === 'installment_too_small') return e.code
        }
        if (isApiError(e, 0)) {
          // Sem rede: guarda na fila e lança quando a rede voltar (mesmo clientId, sem duplicar).
          enqueue({ text, clientId, ...(Object.keys(overrides).length ? { overrides } : {}) })
          setFeedback({ id: clientId, message: 'Sem rede: lança quando a conexão voltar', onUndo: () => dequeue(clientId) })
          return 'ok'
        }
        return 'error'
      } finally {
        setFlying(null)
      }
    },
    [categories, today, create, update, removePlan, removeTx],
  )

  const closeFeedback = useCallback(() => setFeedback(null), [])

  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col px-gutter pt-6 pb-48">
      <StoriesRow />
      {view.data ? (
        <>
          <FreeSummary view={view.data} openStatements={openStatements} methods={methods} />
          <SavedLine />
        </>
      ) : view.isError ? (
        <p className="text-body text-ink-soft">Não deu para carregar o mês. Puxe para atualizar ou tente de novo em instantes.</p>
      ) : (
        <div className="h-32" aria-busy="true" aria-label="Carregando o mês" />
      )}
      <TodayList transactions={todays} categories={categories} />
      <FeedbackToast feedback={feedback} onDone={closeFeedback} />
      <Composer onSend={onSend} />
    </div>
  )
}
