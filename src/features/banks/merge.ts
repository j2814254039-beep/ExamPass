import type { Bank } from '../../type/quiz.ts'
import { sectionOf } from '../../core/sections.ts'
import { types } from '../../core/defaults.ts'
import { accountOf } from '../usage/usage.ts'
import { additions } from './dedupe.ts'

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
  const questions = [...bank.questions]
  for (const index of additions(bank.questions, incoming.questions)) {
    const q = incoming.questions[index]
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
    const mappedTopics = note.topics.map(t => ({
      ...t, ...(t.refs ? { refs: remap(t.refs) } : {}),
      ...(t.points ? { points: t.points.map(p => ({ ...p, ...(p.refs ? { refs: remap(p.refs) } : {}) })) } : {}),
    }))
    if (i < 0) notes.push({ ...note, section, refs, topics: mappedTopics })
    else {
      const prev = notes[i]
      const join = (a?: string, b?: string) => [...new Set([a, b].filter(Boolean))].join('\n')
      const topics = [...prev.topics]
      for (const t of mappedTopics) {
        const j = topics.findIndex(x => x.title === t.title && x.content === t.content)
        if (j < 0) topics.push(t)
        else {
          const previous = topics[j]
          const points = [...(previous.points ?? [])]
          for (const p of t.points ?? []) {
            const k = points.findIndex(x => x.title === p.title && x.content === p.content)
            if (k < 0) points.push(p)
            else points[k] = { ...points[k], refs: [...new Set([...(points[k].refs ?? []), ...(p.refs ?? [])])] }
          }
          topics[j] = { ...previous, ...(points.length ? { points } : {}),
            ...((previous.refs || t.refs) ? { refs: [...new Set([...(previous.refs ?? []), ...(t.refs ?? [])])] } : {}) }
        }
      }
      notes[i] = {
        ...prev,
        usageIds:[...new Set([...(prev.usageIds??[]),...(note.usageIds??[])])],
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
