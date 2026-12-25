import type { Bank, Entry } from '../../core/quiz.ts'
import { hasAnswer, responseCount } from '../../core/quiz.ts'

const empty: Entry = {}

// The cursor can be absent in older saves or refer to a question no longer in the run.
export function currentQuestion(bank?: Bank) {
  const questions = bank?.questions ?? []
  const entries = bank?.entries ?? {}
  const activeScope = bank?.run
  const allowed = activeScope?.ids.filter((i) => questions[i]) ?? []
  const index =
    activeScope && allowed.includes(activeScope.cursor)
      ? activeScope.cursor
      : (allowed[0] ?? bank?.index ?? 0)
  const q = bank && questions[index]
  const entry = entries[index] || empty
  const result = entry.result
  const draft = entry.draft || []
  const answered = !!result
  const short = q?.type === 'short_answer'
  const missing = !!q && !hasAnswer(q)
  const many = q?.type === 'multiple_choice'
  const fill = q?.type === 'fill_blank'
  const matching = q?.type === 'matching'
  const options =
    q?.type === 'true_false'
      ? [
          { id: '正确', text: '正确' },
          { id: '错误', text: '错误' },
        ]
      : matching
        ? []
        : (q?.options ?? [])
  const pos = allowed.indexOf(index)
  const done = allowed.filter((i) => entries[i]?.result).length
  const next = pos < allowed.length - 1 ? allowed[pos + 1] : allowed.find((i) => !entries[i]?.result)
  const canSubmit =
    !!q &&
    Array.from({ length: fill || matching ? responseCount(q) : 1 }, (_, i) => draft[i]?.trim()).every(Boolean)

  return {
    q,
    index,
    entry,
    result,
    draft,
    answered,
    short,
    missing,
    many,
    fill,
    matching,
    options,
    activeScope,
    allowed,
    pos,
    done,
    next,
    canSubmit,
  }
}
export type CurrentQuestion = ReturnType<typeof currentQuestion>
