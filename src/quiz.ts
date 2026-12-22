export const types = {
  single_choice: '单选题',
  multiple_choice: '多选题',
  true_false: '判断题',
  fill_blank: '填空题',
  short_answer: '问答题',
}
export type Page = { id: string; label: string; text: string }
type Evidence = { refs: string[]; origin: 'ai' | 'material' }
export type Question = {
  type: keyof typeof types
  stem: string
  options: { id: string; text: string }[]
  source: { kind: 'original' | 'derived'; refs: string[] }
  answer: Evidence & { values: string[] }
  explanation: Evidence & { text: string }
  rubric: null | (Evidence & { criteria: { criterion: string; points: number }[] })
}
export type DialogMessage = { role: 'user' | 'assistant'; content: string }
export type Attempt = { values: string[]; correct: boolean; feedback?: string }
export type Entry = {
  draft?: string[]
  result?: Attempt
  history?: Attempt[]
  saved?: boolean
  wrong?: boolean
  messages?: DialogMessage[]
}
export type Review = { refs: string[]; reason: string }
export type Bank = {
  id: string
  name: string
  file: string
  pages: Page[]
  questions: Question[]
  review: Review[]
  entries: Record<number, Entry>
  index: number
  onlyOriginal?: boolean
}
export type Data = { banks: Bank[]; active: string; persona: string; memory: string; remember: boolean }

const clean = (s: string) => s.replace(/\s/g, '')
const nonempty = (x: unknown): x is string => typeof x === 'string' && x.trim().length > 0
export function correctAnswer(q: Question, values: string[]) {
  const expected = q.answer.values
  return (
    values.length === expected.length &&
    (q.type === 'multiple_choice'
      ? expected.every((x) => values.includes(x))
      : expected.every((x, i) => x.trim() === values[i].trim()))
  )
}
export function citations(q: Question, pages: Page[], full = true) {
  const refs = new Set([
    ...q.source.refs,
    ...(full ? [...q.answer.refs, ...q.explanation.refs, ...(q.rubric?.refs || [])] : []),
  ])
  return pages.filter((p) => refs.has(p.id))
}

// Model data is untrusted. Reject individual invalid entries without losing usable originals.
function problem(q: Question, pages: Page[], allowNew: boolean): string | undefined {
  const refsOk = (refs: string[]) =>
    Array.isArray(refs) && refs.length > 0 && refs.every((r) => pages.some((p) => p.id === r))
  const evidence = (ev: Evidence) => ev && ['ai', 'material'].includes(ev.origin) && refsOk(ev.refs)
  if (!q || !Object.hasOwn(types, q.type) || !nonempty(q.stem) || !Array.isArray(q.options))
    return '题干或题型不完整'
  if (q.source?.kind !== 'original' && !(allowNew && q.source?.kind === 'derived'))
    return '题目来源不符合本次出题范围'
  if (!refsOk(q.source.refs) || !evidence(q.answer) || !evidence(q.explanation)) return '缺少可查证的引用'
  if (!nonempty(q.explanation.text)) return '缺少文字解析'
  const values = q.answer.values
  if (!Array.isArray(values) || !values.length || !values.every(nonempty)) return '答案缺失'
  const choice = q.type === 'single_choice' || q.type === 'multiple_choice'
  if (choice) {
    if (q.options.length < 2 || !q.options.every((o) => o && nonempty(o.text) && nonempty(o.id)))
      return '选项不完整'
    const ids = new Set(q.options.map((o) => o.id))
    if (
      ids.size !== q.options.length ||
      new Set(values).size !== values.length ||
      !values.every((x) => ids.has(x))
    )
      return '答案与选项不匹配'
  } else if (q.options.length) return '题型和选项不符'
  if (q.type === 'true_false' && !['正确', '错误'].includes(values[0])) return '判断题答案不明确'
  if (!['multiple_choice', 'fill_blank'].includes(q.type) && values.length !== 1) return '答案数量不符'
  if (q.type === 'short_answer') {
    const rubric = q.rubric
    if (
      !rubric ||
      !evidence(rubric) ||
      !Array.isArray(rubric.criteria) ||
      rubric.criteria.length === 0 ||
      rubric.criteria.some(
        (c) => !c || !nonempty(c.criterion) || !Number.isSafeInteger(c.points) || c.points < 1,
      )
    )
      return '缺少有效的评分标准'
  } else if (q.rubric != null) return '评分标准与题型不符'
  if (q.source.kind === 'original') {
    const text = clean(
      citations(q, pages, false)
        .map((p) => p.text)
        .join(''),
    )
    let pos = text.indexOf(clean(q.stem))
    if (pos < 0) return '原文中未找到完整题干'
    pos += clean(q.stem).length
    for (const option of q.options) {
      const value = clean(option.text)
      pos = text.indexOf(value, pos)
      if (pos < 0) return '选项内容或顺序与原文不符'
      pos += value.length
    }
  }
}
export function validate(raw: unknown, pages: Page[], allowNew = false) {
  const batch = raw as { questions: Question[]; review: Review[]; notice: string }
  if (
    !batch ||
    !Array.isArray(batch.questions) ||
    !Array.isArray(batch.review) ||
    typeof batch.notice !== 'string'
  )
    throw Error('出题结果不完整，请缩小资料范围后重试。')
  const questions: Question[] = [],
    review: Review[] = []
  const refs = (ids: string[]) =>
    pages.filter((p) => Array.isArray(ids) && ids.includes(p.id)).map((p) => p.id)
  for (const r of batch.review) if (nonempty(r?.reason)) review.push({ reason: r.reason, refs: refs(r.refs) })
  for (const q of batch.questions) {
    const reason = problem(q, pages, allowNew)
    if (reason) {
      review.push({ reason, refs: refs(q?.source?.refs) })
      continue
    }
    const prior = questions.find(
      (item) =>
        clean(item.stem) === clean(q.stem) && JSON.stringify(item.options) === JSON.stringify(q.options),
    )
    if (!prior) questions.push(q)
    else if (prior.source.kind === q.source.kind)
      prior.source.refs = [...new Set([...prior.source.refs, ...q.source.refs])]
    else if (q.source.kind === 'original') questions[questions.indexOf(prior)] = q
  }
  return { questions, review, notice: batch.notice }
}

// Also accept well-formed exported exercises without network access.
export function localExtract(pages: Page[]) {
  const questions: Question[] = []
  for (const page of pages) {
    for (const part of page.text.split(/\n(?=\s*(?:\d+[.、．]|题目[：:]))/)) {
      const lines = part
        .trim()
        .split(/\n/)
        .map((l) => l.trim())
        .filter(Boolean)
      const a = lines.findIndex((l) => /^(?:参考)?答案[：:]/.test(l))
      if (a < 3 || !/^解析[：:]/.test(lines[a + 1] || '')) continue
      const options = lines.slice(1, a).map((l) => l.match(/^([A-Z])[.、．:：)]\s*(.+)$/))
      if (options.some((o) => !o)) continue
      const values = lines[a]
        .split(/[：:]/)[1]
        .replace(/[、,，\s]/g, '')
        .split('')
      const info = { origin: 'material' as const, refs: [page.id] }
      questions.push({
        stem: lines[0].replace(/^(?:\d+[.、．]|题目[：:])\s*/, ''),
        type: values.length > 1 ? 'multiple_choice' : 'single_choice',
        source: { kind: 'original', refs: [page.id] },
        options: options.map((o) => ({ id: o![1], text: o![2] })),
        answer: { ...info, values },
        explanation: { ...info, text: lines[a + 1].slice(3).trim() },
        rubric: null,
      })
    }
  }
  return validate({ questions, review: [], notice: '' }, pages)
}

export function gradeResult(q: Question, raw: unknown) {
  const points = q.rubric!.criteria
  const result = raw as { items: { earned: number; comment: string }[] }
  if (
    !Array.isArray(result?.items) ||
    result.items.length !== points.length ||
    result.items.some(
      (x, i) =>
        !x ||
        !Number.isInteger(x.earned) ||
        x.earned < 0 ||
        x.earned > points[i].points ||
        !nonempty(x.comment),
    )
  )
    throw Error('评分信息不完整，请重试。')
  const sum = points.reduce((s, x) => s + x.points, 0),
    score = result.items.reduce((s, x) => s + x.earned, 0)
  const feedback = [
    `AI 评分  ${score} / ${sum} 分`,
    ...result.items.map((x, i) => `${x.earned}/${points[i].points}　${x.comment}`),
  ].join('\n')
  return { correct: sum === score, feedback }
}
