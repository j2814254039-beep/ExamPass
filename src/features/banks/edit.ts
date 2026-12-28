import type { Bank, Entry, Question } from '../../type/quiz.ts'

export function removeQuestionFromBank(bank: Bank, targetIdx: number): Partial<Bank> {
  const questions = bank.questions.filter((_, i) => i !== targetIdx)
  const entries: Record<number, Entry> = {}
  Object.entries(bank.entries).forEach(([k, v]) => {
    const idx = Number(k)
    if (idx < targetIdx) entries[idx] = v
    else if (idx > targetIdx) entries[idx - 1] = v
  })
  const nextIndex = Math.max(0, Math.min(bank.index > targetIdx ? bank.index - 1 : bank.index, questions.length - 1))
  return { questions, entries, index: nextIndex,run:undefined }
}

export function unchangedSource(bank: Bank, snapshot: Bank) {
  return bank.id === snapshot.id && bank.pages === snapshot.pages &&
    bank.questions === snapshot.questions && bank.review === snapshot.review
}

export function questionRecallKey(q: Question) {
  return JSON.stringify([q.type, q.stem, q.options, q.left, q.source, q.answer, q.rubric])
}
