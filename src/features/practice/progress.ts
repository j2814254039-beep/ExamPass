import { sectionOf, type Bank, type Entry, type Attempt } from '../../core/quiz.ts'
export type ResponseRecord = { uid: string; stem: string; attempt: Attempt; at: number; ms: number }
export type Round = {
  id: string
  label: string
  section: string
  at: number
  total: number
  items: ResponseRecord[]
  ended?: number
  config?: import('./session.ts').SessionConfig
  batchUsed?: string[]
}
export type Run = { id: string; section: string; label: string; ids: number[]; cursor: number; config?: import('./session.ts').SessionConfig; batchUsed?: string[] }
export const lastAnswer = (e?: Entry) => e?.result ?? e?.history?.at(-1)
export function progress(b: Bank, section = 'all') {
  let done = 0,
    correct = 0,
    wrong = 0,
    pending = 0,
    total = 0
  b.questions.forEach((q, i) => {
    if (section !== 'all' && sectionOf(q, b.pages) !== section) return
    total++
    const result = lastAnswer(b.entries[i])
    if (result) done++
    if (result?.correct) correct++
    if (result?.correct === null) pending++
    if (b.entries[i]?.wrong) wrong++
  })
  return { total, done, wrong, correct, left: total - done, pending, rate: rate(correct, done - pending) }
}
export const rate = (correct: number, done: number) => (done ? Math.round((correct * 100) / done) + '%' : '—')
export function newRun(b: Bank, ids: number[], label: string, section = 'all', config?: import('./session.ts').SessionConfig, batchUsed?: string[]): Bank {
  const unique = [...new Set(ids)].filter((i) => b.questions[i])
  if (!unique.length) throw Error('没有符合条件的题目')
  const entries = { ...b.entries }
  for (const i of unique) {
    const e = entries[i]
    if (e)
      entries[i] = {
        ...e,
        history: e.history?.length ? e.history : e.result ? [e.result] : [],
        result: undefined,
        draft: [],
      }
  }
  return {
    ...b,
    onlyOriginal: false,
    index: unique[0],
    entries,
    run: { id: crypto.randomUUID(), label, section, ids: unique, cursor: unique[0], config, batchUsed },
  }
}
export function record(
  b: Bank,
  i: number,
  result: Attempt,
  elapsed: number,
  at: number,
  uid: string,
  id: string,
): Partial<Bank> {
  const prev = b.entries[i] || {}
  const run = b.run?.ids.includes(i) ? b.run : undefined
  const item = { uid, stem: b.questions[i].stem, attempt: result, ms: elapsed, at }
  const entry = {
    ...prev,
    uid,
    result,
    draft: result.values,
    wrong: prev.wrong || result.correct === false,
    history: [...(prev.history || []), result],
  }
  const rounds = b.rounds || []
  const existing = rounds.find((r) => r.id === id)
  const section = run?.section ?? sectionOf(b.questions[i], b.pages)
  const round: Round = existing
    ? { ...existing, items: [...existing.items, item] }
    : {
        id,
        at,
        items: [item],
        label: run?.label ?? section,
        section,
        total: run?.ids.length ?? 1,
        config: run?.config,
        batchUsed: run?.batchUsed,
      }
  const entries = { ...b.entries, [i]: entry }
  if (!run || run.ids.every((x) => entries[x]?.result)) round.ended = at
  return { entries, rounds: [round, ...rounds.filter((r) => r.id !== id)] }
}
export function summary(items: ResponseRecord[]) {
  const correct = items.filter((x) => x.attempt.correct === true).length
  const pending = items.filter((x) => x.attempt.correct === null).length
  const ms = items.reduce((n, x) => n + x.ms, 0)
  return {
    count: items.length,
    correct,
    wrong: items.length - correct - pending,
    pending,
    rate: rate(correct, items.length - pending),
    ms,
  }
}
export function duration(ms: number) {
  const s = Math.round(ms / 1000)
  return (s >= 60 ? Math.floor(s / 60) + ' 分 ' : '') + (s % 60) + ' 秒'
}
export function day(t: number) {
  const d = new Date(t)
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
