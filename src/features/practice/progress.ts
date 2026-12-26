import { sectionOf, type Bank, type Entry, type Attempt } from '../../core/quiz.ts'
export type ResponseRecord = { uid: string; stem: string; attempt: Attempt; at: number; ms: number }
export type Round = {
  id: string
  label: string
  section: string
  at: number
  total: number
  items: ResponseRecord[]
  uids?: string[]
  ended?: number
  config?: import('./session.ts').SessionConfig
  batchUsed?: string[]
}
export type Run = { id: string; section: string; label: string; ids: number[]; cursor: number; at?: number; config?: import('./session.ts').SessionConfig; batchUsed?: string[] }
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
export function validQuestionIds(b: Bank, raw: unknown): number[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<number>()
  return raw.flatMap((value) => {
    const i = value as number
    if (!Number.isInteger(i) || i < 0 || i >= b.questions.length || seen.has(i)) return []
    seen.add(i)
    return [i]
  })
}
export function runQuestionIds(b: Bank, run?: Run): number[] {
  return validQuestionIds(b, run?.ids)
}
export function sessionProgress(b: Bank, run?: Run) {
  const ids = runQuestionIds(b, run)
  const saved = typeof run?.cursor === 'number' ? run.cursor : NaN
  const cursor = ids.includes(saved)
    ? saved
    : ids.find((i) => !b.entries[i]?.result) ?? ids[0] ?? b.index ?? 0
  const done = ids.filter((i) => !!b.entries[i]?.result).length
  const round = b.rounds?.find((r) => r.id === run?.id)
  return {
    ids,
    done,
    total: ids.length,
    cursor,
    pos: ids.includes(cursor) ? ids.indexOf(cursor) + 1 : 0,
    at: typeof run?.at === 'number' && Number.isFinite(run.at) ? run.at : round?.at,
  }
}

/** Every resumable active run across all banks, newest known position first. */
export function unfinishedSessions(banks: Bank[]) {
  const rows: Array<{
    bank: Bank
    run: Run
    ids: number[]
    done: number
    total: number
    cursor: number
    pos: number
    at?: number
  }> = []
  for (const bank of banks) {
    if (!bank.run) continue
    const state = sessionProgress(bank, bank.run)
    if (!state.total || state.done === state.total) continue
    rows.push({ bank, run: bank.run, ...state })
  }
  return rows.sort((a, b) => (b.at ?? 0) - (a.at ?? 0))
}

/** New rounds save exact member UIDs. Older rounds fall back to their recorded items. */
export function roundQuestionIds(b: Bank, round: Round): number[] {
  const byUid = new Map<string, number>()
  Object.entries(b.entries || {}).forEach(([index, entry]) => {
    const i = Number(index)
    if (entry?.uid && b.questions[i] && !byUid.has(entry.uid)) byUid.set(entry.uid, i)
  })
  const stored = Array.isArray(round.uids) ? round.uids : []
  const mapped = validQuestionIds(
    b,
    stored.flatMap((uid) => {
      const i = byUid.get(uid)
      return i === undefined ? [] : [i]
    }),
  )
  if (mapped.length) return mapped
  const items = Array.isArray(round.items) ? round.items : []
  return validQuestionIds(
    b,
    items.flatMap((item) => {
      const i = byUid.get(item.uid)
      return i === undefined ? [] : [i]
    }),
  )
}
export function newRun(b: Bank, ids: number[], label: string, section = 'all', config?: import('./session.ts').SessionConfig, batchUsed?: string[]): Bank {
  const unique = [...new Set(ids)].filter((i) => b.questions[i])
  if (!unique.length) throw Error('没有符合条件的题目')
  const entries = { ...b.entries }
  for (const i of unique) {
    const e = entries[i] || {}
    entries[i] = {
      ...e,
      uid: e.uid ?? crypto.randomUUID(),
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
    run: { id: crypto.randomUUID(), label, section, ids: unique, cursor: unique[0], at: Date.now(), config, batchUsed },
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
  const entries = { ...b.entries, [i]: entry }
  if (run && !existing?.uids?.length) {
    for (const index of new Set(run.ids)) {
      if (entries[index]?.uid) continue
      entries[index] = { ...entries[index], uid: crypto.randomUUID() }
    }
  }
  const runUids = run && !existing?.uids?.length
    ? [
        ...new Set(
          run.ids.flatMap((index) => {
            const uid = entries[index]?.uid
            return uid ? [uid] : []
          }),
        ),
      ]
    : []
  const round: Round = existing
    ? { ...existing, items: [...existing.items, item], ...(existing.uids?.length ? {} : runUids.length ? { uids: runUids } : {}) }
    : {
        id,
        at,
        items: [item],
        uids: runUids.length ? runUids : undefined,
        label: run?.label ?? section,
        section,
        total: run?.ids.length ?? 1,
        config: run?.config,
        batchUsed: run?.batchUsed,
      }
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
