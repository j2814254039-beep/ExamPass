import type { Bank, Question, Page, Review } from '../../type/quiz.ts'
import { localExtract, materialExplanation } from './localExtract.ts'

type Source = Pick<Bank, 'pages' | 'questions' | 'review'>

const compact = (text: string) => text.replace(/\s/g, '')

const identity = (q: Question) =>
  JSON.stringify([
    q.type,
    compact(q.stem),
    q.left?.map((o) => compact(o.text)),
    q.options.map((o) => compact(o.text)),
  ])

// Only compare within the cited source. A page can contain several exercises,
// and the same opening sentence can precede completely different code.
const unnumbered = (stem: string) =>
  compact(stem.trim().replace(/^(?:\d+(?:[、．)）]|\.(?!\d))|题目[：:]|第\s*\d+\s*题)\s*/, ''))

function sameExercise(a: Question, b: Question) {
  return (
    unnumbered(a.stem) === unnumbered(b.stem) &&
    a.options.length === b.options.length &&
    a.options.every((item, i) => compact(item.text) === compact(b.options[i].text)) &&
    JSON.stringify(a.left?.map((o) => compact(o.text))) ===
      JSON.stringify(b.left?.map((o) => compact(o.text)))
  )
}

function nearbySection(pages: Page[], at: number, byRef: Map<string, Question[]>) {
  const neighbor = (step: number) => {
    for (let i = at + step; pages[i] && pages[i].file === pages[at].file; i += step) {
      const section = byRef.get(pages[i].id)?.[0].section
      if (section) return section
    }
  }
  const before = neighbor(-1),
    after = neighbor(1)
  if (before && after && before !== after) return
  return before || after
}

// Reuse the offline parser and its normal source/option/answer validation.
// Never change existing question positions: study entries and rounds rely on them.
export function reconcileOriginals({ pages, questions, review }: Source, allowAdd = true, importing = false) {
  const byRef = new Map<string, Question[]>()
  const known = new Set<string>()
  for (const q of questions) {
    if (q.source.kind !== 'original') continue
    known.add(identity(q))
    for (const ref of q.source.refs) {
      const rows = byRef.get(ref) ?? []
      rows.push(q)
      byRef.set(ref, rows)
    }
  }
  const local = localExtract(pages)
  const localCounts = new Map<string, number>()
  for (const q of local.questions) {
    for (const ref of q.source.refs) localCounts.set(ref, (localCounts.get(ref) || 0) + 1)
  }
  const positions = new Map(pages.map((p, i) => [p.id, i]))
  const added: Question[] = []
  const restored = new Map<Question, Question['explanation']>()
  const answers = new Map<Question, Question['answer']>()
  const recovered = new Set<string>()
  const pending: Review[] = []
  const invalidText = (r: Review) => ['原文中未找到完整题干', '选项内容或顺序与原文不符'].includes(r.reason)
  const blocked = new Set(review.filter((r) => !invalidText(r)).flatMap((r) => r.refs))

  for (const q of local.questions) {
    const refs = q.source.refs
    const candidates = [...new Set(refs.flatMap((ref) => byRef.get(ref) ?? []))]
    const matches = candidates.filter((old) => sameExercise(old, q))
    const explicit = q.explanation.text && !q.explanation.comparison
    if (matches.length) {
      const old = matches[0]
      if (matches.length !== 1 || old.type !== q.type || refs.some((ref) => blocked.has(ref))) continue
      if (
        importing &&
        old.answer.origin === 'missing' &&
        q.answer.origin === 'material' &&
        old.options.every((option, i) => option.id === q.options[i].id)
      )
        answers.set(old, q.answer)
      if (
        explicit &&
        (!old.explanation.text.trim() ||
          old.explanation.comparison ||
          (importing && old.explanation.origin === 'ai')) &&
        (!old.answer.values.length || JSON.stringify(old.answer.values) === JSON.stringify(q.answer.values))
      ) {
        restored.set(old, q.explanation)
      }
      continue
    }
    // Don't infer a new question from a prose heading, an ambiguous answer
    // sheet or a flagged conflict. Custom scope can intentionally exclude items.
    if (known.has(identity(q)) || q.answer.origin !== 'material' || refs.some((ref) => blocked.has(ref)))
      continue
    if (candidates.length && refs.every((ref) => localCounts.get(ref) === 1)) {
      pending.push({ refs, reason: '同一出处的题面或选项存在差异，请核对原题。' })
      continue
    }
    if (!allowAdd) {
      pending.push({ refs, reason: '原文中另有带答案的题目，请核对是否符合补充要求。' })
      continue
    }
    const section = nearbySection(pages, positions.get(refs[0])!, byRef) || q.section
    added.push({
      ...q,
      section,
      explanation: explicit ? q.explanation : { origin: 'material', refs, text: '' },
    })
    known.add(identity(q))
    for (const ref of refs) if (localCounts.get(ref) === 1) recovered.add(ref)
  }
  // A labelled explanation can exist even without a machine-readable answer.
  // Only use a single, clearly anchored question from a single cited fragment.
  for (const [ref, rows] of byRef) {
    if (rows.length !== 1 || blocked.has(ref) || localCounts.has(ref)) continue
    const [q] = rows
    if (q.source.refs.length !== 1 || q.explanation.text.trim()) continue
    const source = pages[positions.get(ref)!]?.text
    if (!source || !source.includes(q.stem) || (source.match(/^\s*\d+[.、．)]/gm)?.length ?? 0) > 1) continue
    const tail = source.slice(source.indexOf(q.stem) + q.stem.length)
    const text = materialExplanation(tail)
    if (text) restored.set(q, { origin: 'material', refs: [ref], text })
  }
  for (const item of local.review) {
    if (
      item.refs.some(
        (ref) => byRef.has(ref) || recovered.has(ref) || review.some((r) => r.refs.includes(ref)),
      )
    )
      continue
    pending.push(item)
  }
  const remaining = review.filter((r) => !(invalidText(r) && r.refs.length === 1 && recovered.has(r.refs[0])))
  return {
    questions: questions
      .map((q) => {
        const explanation = restored.get(q)
        const answer = answers.get(q)
        return explanation || answer
          ? { ...q, explanation: explanation ?? q.explanation, answer: answer ?? q.answer }
          : q
      })
      .concat(added),
    review: remaining.concat(pending),
    added,
    explanations: restored.size,
  }
}

export function repairBank(bank: Bank) {
  return reconcileOriginals(bank)
}
