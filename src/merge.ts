import { accountOf } from './usage.ts'
import { sectionOf, types, type Bank, type Question } from './quiz.ts'

// Only a local identifier and a compact, explicitly whitelisted outline travel with the task.
export function mergeTarget(bank: Bank) {
  const chapters = new Map<string, Map<string, number>>()
  for (const q of bank.questions) {
    const name = sectionOf(q, bank.pages)
    const counts = chapters.get(name) ?? new Map<string, number>()
    counts.set(types[q.type], (counts.get(types[q.type]) ?? 0) + 1)
    chapters.set(name, counts)
  }
  return {
    account: accountOf(bank),
    outline: {
      题库名: bank.name,
      章节: Array.from(chapters, ([名称, counts]) => ({ 名称, 题型与题数: Object.fromEntries(counts) })),
    },
  }
}
export type MergeTarget = ReturnType<typeof mergeTarget>

function signature(q: Question) {
  return JSON.stringify([q.type, q.stem.trim(), q.left, q.options, q.answer.values, q.source.kind])
}

export function mergeBank(bank: Bank, incoming: Bank): Bank {
  const pages = [...bank.pages]
  const ids = new Set(pages.map((p) => p.id))
  const files = new Set(pages.map((p) => p.file || bank.file))
  const names = new Map<string, string>()
  const mapped = new Map<string, string>()
  const oldPages = new Map(pages.map((p) => [JSON.stringify([p.file || bank.file, p.label, p.text]), p.id]))
  let seq = pages.length
  for (const p of incoming.pages) {
    const file = p.file || incoming.file
    const old = oldPages.get(JSON.stringify([file, p.label, p.text]))
    if (old) {
      mapped.set(p.id, old)
      continue
    }
    if (!names.has(file)) {
      let unique = file
      for (let n = 2; files.has(unique); n++) unique = file.replace(/(\.[^./]+)?$/, ' (' + n + ')$1')
      names.set(file, unique)
      files.add(unique)
    }
    do seq++
    while (ids.has('P' + seq))
    const id = 'P' + seq
    mapped.set(p.id, id)
    pages.push({ ...p, id, file: names.get(file) })
  }
  const remap = (refs: string[]) => refs.map((r) => mapped.get(r)).filter((r): r is string => !!r)
  const known = new Map(
    bank.questions.map((q) => {
      const name = sectionOf(q, bank.pages)
      return [name.replace(/\s/g, '').toLowerCase(), name]
    }),
  )
  const match = (name: string) => known.get(name.replace(/\s/g, '').toLowerCase()) ?? name
  const seen = new Set(bank.questions.map(signature))
  const questions = [...bank.questions]
  for (const q of incoming.questions) {
    const key = signature(q)
    if (seen.has(key)) continue
    seen.add(key)
    questions.push({
      ...q,
      section: match(sectionOf(q, incoming.pages)),
      source: { ...q.source, refs: remap(q.source.refs) },
      rubric: q.rubric ? { ...q.rubric, refs: remap(q.rubric.refs) } : null,
      answer: { ...q.answer, refs: remap(q.answer.refs) },
      explanation: { ...q.explanation, refs: remap(q.explanation.refs) },
    })
  }
  const notes = [...(bank.notes ?? [])]
  for (const note of incoming.notes ?? []) {
    const section = match(note.section)
    const i = notes.findIndex((n) => n.section === section)
    const refs = remap(note.refs)
    if (i < 0) notes.push({ ...note, section, refs })
    else {
      const prev = notes[i]
      const join = (a?: string, b?: string) => [...new Set([a, b].filter(Boolean))].join('\n')
      const topics = [...prev.topics]
      for (const t of note.topics) {
        if (!topics.some((x) => x.title === t.title && x.content === t.content)) topics.push(t)
      }
      notes[i] = {
        ...prev,
        keywords: [...new Map([...(note.keywords ?? []), ...(prev.keywords ?? [])].map(k => [k.term, k])).values()],
        topics,
        refs: [...new Set([...prev.refs, ...refs])],
        summary: join(prev.summary, note.summary),
        code: join(prev.code, note.code),
        trap: join(prev.trap, note.trap),
      }
    }
  }
  return {
    ...bank,
    questions,
    pages,
    notes,
    review: [...bank.review, ...incoming.review.map((r) => ({ ...r, refs: remap(r.refs) }))],
  }
}
