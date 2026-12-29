import type { Question, Bank } from '../../type/quiz.ts'
import { sectionOf } from '../../core/sections.ts'

function clip(value: string | undefined, max: number) {
  const text = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
  if (!text) return undefined
  return text.length > max ? text.slice(0, max - 1) + '…' : text
}

function fileNameOf(raw?: string) {
  if (typeof raw !== 'string') return undefined
  const trimmed = raw.trim()
  if (!trimmed || trimmed === '粘贴的资料' || trimmed === '粘贴的模板') return undefined
  const base = trimmed.replace(/\\/g, '/').split('/').filter(Boolean).pop()
  return clip(base, 80)
}

export function questionTopicContext(q: Question, bank: Bank) {
  const bankName = /^(?:[A-Za-z]:)?[/\\]/.test(bank.name) ? fileNameOf(bank.name) : clip(bank.name, 80)
  const section = sectionOf(q, bank.pages)
  // sectionOf can infer a folder name. Use it for local matching only.
  const chapter = section !== '默认章节' ? clip(q.section, 80) : undefined
  const sourceRefs = new Set(q.source.refs)
  const files = Array.from(
    new Set(
      bank.pages
        .filter((p) => sourceRefs.has(p.id))
        .map((p) => fileNameOf(p.file))
        .filter((name): name is string => Boolean(name)),
    ),
  )
  if (!files.length) {
    const fallback = fileNameOf(bank.file)
    if (fallback) files.push(fallback)
  }
  const sourceFile = files.length ? files.slice(0, 3).join('、') : undefined

  const knowledgePoints = new Set<string>()
  const addPoint = (title: string | undefined, refs: string[] | undefined) => {
    if (knowledgePoints.size >= 3 || !refs?.some(r => sourceRefs.has(r))) return
    const shortTitle = clip(title, 40)
    if (shortTitle) knowledgePoints.add(shortTitle)
  }
  for (const note of bank.notes ?? []) {
    if (note.section.trim() !== section) continue
    for (const topic of note.topics ?? []) {
      addPoint(topic.title, topic.refs)
      for (const point of topic.points ?? []) addPoint(point.title, point.refs)
      if (knowledgePoints.size >= 3) break
    }
    if (knowledgePoints.size >= 3) break
  }

  const context = {
    ...(bankName ? { 题库: bankName } : {}),
    ...(chapter ? { 章节: chapter } : {}),
    ...(sourceFile ? { 来源文件: sourceFile } : {}),
    ...(knowledgePoints.size ? { 相关知识点: [...knowledgePoints] } : {}),
  }
  return Object.keys(context).length ? context : undefined
}

/** Include the fields that cannot change while a paid explanation is in flight. */
export function explanationFingerprint(q: Question) {
  return JSON.stringify([q.section,q.type,q.stem,q.options,q.left,q.source,q.answer,q.rubric])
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
