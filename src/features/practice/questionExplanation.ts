import type { Question, Bank } from '../../type/quiz.ts'

/** Include the fields that cannot change while a paid explanation is in flight. */
export function explanationFingerprint(q: Question) {
  return JSON.stringify([q.type,q.stem,q.options,q.left,q.source,q.answer,q.rubric])
}

export function saveGeneratedExplanation(bank: Bank, original: Question, uid: string | undefined, explanation: Question['explanation']): Partial<Bank> {
  const fingerprint = explanationFingerprint(original)
  const matches = bank.questions.flatMap((q,i) => explanationFingerprint(q) === fingerprint && (!uid || bank.entries[i]?.uid === uid) ? [i] : [])
  if (matches.length !== 1 || !explanation.text.trim()) return {}
  const index = matches[0]
  // Respect a concurrently edited/resolved explanation; never overwrite it.
  if (bank.questions[index].explanation.text.trim()) return {}
  return { questions: bank.questions.map((q,i)=>i===index?{...q,explanation}:q) }
}
