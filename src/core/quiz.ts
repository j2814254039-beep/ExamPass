import { damagedText } from '../shared/formula.ts'
import type { Question, Page, Bank, Evidence, Item, Review } from '../type/quiz.ts'
import type { AnswerMatch } from '../type/settings.ts'
import { types } from './defaults.ts'
import { normalizeQuestionDisplay } from './questionDisplay.ts'
import { sectionOf } from './sections.ts'

const clean = (s: string) => s.replace(/\s/g, '')

const nonempty = (x: unknown): x is string => typeof x === 'string' && x.trim().length > 0

export const hasAnswer = (q: Question) => q.answer.values.length > 0

export function responseCount(q: Question) {
  if (q.type === 'matching') return q.left?.length || 1
  if (q.type === 'fill_blank') return q.answer.values.length || Math.max(1, (q.stem.match(/_{2,}|[（(]\s*[）)]/g) || []).length)
  return 1
}

export function manualAnswer(q: Question, raw: string): Question {
  const lines = (q.type==='fill_blank' && responseCount(q)===1 ? [raw.trim()] : raw.trim().split(/[、,，\n]+/)).map(v=>v.trim()).filter(Boolean)
  if (!lines.length) throw Error('请输入参考答案。')
  const values = q.type === 'short_answer' ? [raw.trim()] : lines
  const ids = new Set(q.options.map(o=>o.id))
  if (['single_choice','multiple_choice','matching'].includes(q.type) && (new Set(values).size !== values.length || !values.every(v=>ids.has(v)))) throw Error('请填写有效的选项编号。')
  if (q.type === 'true_false' && !['正确','错误'].includes(values[0])) throw Error('请输入正确或错误。')
  if (q.type !== 'multiple_choice' && values.length !== responseCount(q)) throw Error('答案数量不匹配。')
  return {...q, answer: {origin:'user', refs:[], values}, explanation:{origin:'material',refs:q.source.refs,text:''},rubric:null}
}

export function correctAnswer(q: Question, values: string[], mode: AnswerMatch = 'strict') {
  const expected = q.answer.values
  const normalize = (value: string) => {
    const s = value.trim()
    if (q.type !== 'fill_blank') return s
    if (mode === 'ignore_case') return s.toLowerCase()
    if (mode === 'initial_case') return s.replace(/^[A-Z]/, c => c.toLowerCase())
    return s
  }
  return (
    expected.length > 0 && values.length === expected.length &&
    (q.type === 'multiple_choice'
      ? expected.every((x) => values.includes(x))
      : expected.every((x, i) => normalize(x) === normalize(values[i])))
  )
}

export function citations(q: Question, pages: Page[], full = true) {
  const refs = new Set([
    ...q.source.refs,
    ...(full ? [...q.answer.refs, ...q.explanation.refs, ...(q.rubric?.refs || [])] : []),
  ])
  return pages.filter((p) => refs.has(p.id))
}

export function originSummary(q: Question, bank: Bank) {
  const src = bank.pages.find((p) => q.source.refs.includes(p.id))
  const file = src?.file?.split('/').pop() || bank.file
  return src ? `${file} · ${src.label}` : file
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
  if (!refsOk(q.source.refs) || !q.answer || !evidence(q.explanation)) return '缺少可查证的引用'
  if (damagedText(q.stem) || q.options.some(item => damagedText(item?.text)) ||
      (Array.isArray(q.left) && q.left.some(item => damagedText(item?.text))) ||
      (Array.isArray(q.answer.values) && q.answer.values.some(damagedText)))
    return '题干、选项或答案有未识别的公式或乱码，请核对原页'
  const missingEquation = /(?:(?:下列|如下|以下)(?:微分|积分)?方程|^(?:例?\d+[.．、)]?)?求(?:解)?(?:微分|积分)?方程(?:的(?:通解|所有解|特解))?)[：:。.]?$/
  if (q.type === 'short_answer' && missingEquation.test(clean(q.stem)))
    return '题干中的方程不完整，请核对原页'
  const values = q.answer.values
  const missing = q.answer.origin === 'missing' && q.source.kind === 'original'
  const manual = q.answer.origin === 'user' && q.source.kind === 'original'
  if (!Array.isArray(values) || (missing ? values.length !== 0 : !values.length || !values.every(nonempty))) return '答案缺失'
  if (!missing && !manual && !evidence(q.answer as Evidence)) return '缺少可查证的答案引用'
  if ((missing || manual) && (!Array.isArray(q.answer.refs) || q.answer.refs.length)) return '答案来源无效'
  const choice = q.type === 'single_choice' || q.type === 'multiple_choice'
  const validList = (items: Item[] | undefined) =>
    Array.isArray(items) &&
    items.length >= 2 &&
    items.every((o) => o && nonempty(o.text) && nonempty(o.id)) &&
    new Set(items.map((o) => o.id)).size === items.length
  if (q.type === 'matching') {
    if (
      !validList(q.left) ||
      !validList(q.options) ||
      (!missing && q.left!.length !== values.length) ||
      new Set(values).size !== values.length ||
      !values.every((v) => q.options.some((o) => o.id === v))
    )
      return '配对题的左右两列或对应答案不完整'
  } else if (choice) {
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
  if (!missing && q.type === 'true_false' && !['正确', '错误'].includes(values[0])) return '判断题答案不明确'
  if (!missing && !['multiple_choice', 'fill_blank', 'matching'].includes(q.type) && values.length !== 1)
    return '答案数量不符'
  if (q.type === 'short_answer' && !(missing || manual)) {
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
    const start = pos + clean(q.stem).length
    for (const list of q.type === 'matching' ? [q.left!, q.options] : [q.options]) {
      pos = start
      for (const option of list) {
        const value = clean(option.text)
        pos = text.indexOf(value, pos)
        if (pos < 0) return '选项内容或顺序与原文不符'
        pos += value.length
      }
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
  const unique = new Map<string, number>()
  for (const candidate of batch.questions) {
    // Explanation is optional. Never retain unverified prose or let a missing
    // explanation discard an otherwise well-formed, sourced question/answer.
    const ex = candidate?.explanation
    const hasExplanation = nonempty(ex?.text) && ['ai', 'material'].includes(ex.origin)
      && Array.isArray(ex.refs) && ex.refs.length > 0 && ex.refs.every(id => pages.some(p => p.id === id))
    const q: Question = candidate && !hasExplanation
      ? { ...candidate, explanation: { origin: 'material', text: '', refs: Array.isArray(candidate.source?.refs) ? candidate.source.refs : [] } }
      : candidate
    const reason = problem(q, pages, allowNew)
    if (reason) {
      review.push({ reason, refs: refs(q?.source?.refs) })
      continue
    }
    const normalized: Question = { ...q, display: normalizeQuestionDisplay(q), section: sectionOf(q, pages) }
    const key = JSON.stringify([q.type, clean(q.stem), q.type === 'matching' ? q.left : null, q.options])
    const idx = unique.get(key)
    const prior = idx === undefined ? null : questions[idx]
    if (!prior) {
      unique.set(key, questions.length)
      questions.push(normalized)
    } else if (prior.source.kind === q.source.kind) {
      const refs = [...new Set([...prior.source.refs, ...q.source.refs])]
      if (!hasAnswer(prior) && hasAnswer(q)) questions[idx!] = {...normalized,source:{...normalized.source,refs}}
      else {
        prior.source = { ...prior.source, refs }
        if (!prior.display && normalized.display) prior.display = normalized.display
        if (!prior.explanation.text && q.explanation.text && JSON.stringify(prior.answer.values) === JSON.stringify(q.answer.values))
          prior.explanation = q.explanation
      }
    }
    else if (q.source.kind === 'original') questions[idx!] = normalized
  }
  return { questions, review, notice: batch.notice }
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
