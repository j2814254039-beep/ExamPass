import type { Bank } from '../type/quiz.ts'
import type { Usage } from '../type/usage.ts'
import { useAiRequest } from './useAiRequest.ts'
import type { Pair } from '../type/banks.ts'
import { aiScope } from '../features/ai/requestState.ts'
import { useState, useMemo } from 'react'
import { additions, similar, planChecks } from '../features/banks/dedupe.ts'
import { checkDuplicates } from '../api/questions.ts'
import { accountOf } from '../features/usage/usage.ts'
import { message } from '../shared/message.ts'

export function useDuplicateReview(target: Bank | undefined, incoming: Bank, usage: Usage[]) {
  const task = useAiRequest<{ done: number; matches: Pair[] }>(aiScope('dedupe', target?.id, incoming.id))
  const { busy, error } = task.state
  const [selectedEnabled, setEnabled] = useState(busy || !!task.state.value)
  const enabled = selectedEnabled || busy
  const done = task.state.value?.done ?? 0
  const matches = task.state.value?.matches ?? []
  const [skip, setSkip] = useState(new Set<number>())
  const indices = useMemo(
    () => (target ? additions(target.questions, incoming.questions) : []),
    [target?.questions, incoming.questions],
  )
  const { batches, tooLong } = useMemo(() => {
    if (!target || !enabled) return { batches: [], tooLong: 0 }
    const pairs = similar(target.questions, incoming.questions, indices)
    return planChecks(pairs, target.questions, incoming.questions)
  }, [target?.questions, incoming.questions, indices, enabled])

  function reset() {
    task.clear()
    setSkip(new Set())
    setEnabled(false)
  }
  const next = batches[done]
  async function run() {
    if (!target || !next || busy) return
    await task.run(async (previous) => {
      const results = await checkDuplicates(accountOf(target), next)
      return { done: (previous?.done ?? 0) + 1, matches: [...(previous?.matches ?? []), ...results] }
    }, message)
  }
  const active = target && enabled
  const kept = active && skip.size ? indices.filter((i) => !skip.has(i)) : indices
  const result =
    active && skip.size ? { ...incoming, questions: kept.map((i) => incoming.questions[i]) } : incoming
  const cost = usage.find((row) => row.purpose === 'AI 去重' && target && row.bankId === accountOf(target))
  return {
    enabled,
    setEnabled,
    done,
    batches,
    matches,
    skip,
    setSkip,
    tooLong,
    next,
    run,
    cost,
    error,
    busy,
    reset,
    result,
    added: kept.length,
  }
}
