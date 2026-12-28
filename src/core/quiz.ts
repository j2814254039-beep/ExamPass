import { normalizeQuestionDisplay, type QuestionDisplay } from './questionDisplay.ts'
import type { Annotation, Annotations } from '../features/reading/annotations.ts'
import type { AssistantState } from '../features/ai/assistant.ts'
import type { Keyword, ReadingPrefs } from '../features/reading/reading.ts'
import type { Rate, Usage } from '../features/usage/usage.ts'

export const types = {
  single_choice: '单选题',
  multiple_choice: '多选题',
  true_false: '判断题',
  fill_blank: '填空题',
  short_answer: '问答题',
  matching: '配对题',
}
export type Page = { id: string; label: string; text: string; file?: string }
export type Item = { id: string; text: string }
type Evidence = { refs: string[]; origin: 'ai' | 'material' }
export type Question = {
  section?: string
  type: keyof typeof types
  stem: string
  display?: QuestionDisplay
  options: Item[]
  left?: Item[]
  source: { kind: 'original' | 'derived'; refs: string[] }
  answer: { origin: Evidence['origin'] | 'missing' | 'user'; refs: string[]; values: string[] }
  explanation: Evidence & { text: string; comparison?: boolean; usageId?: string }
  rubric: null | (Evidence & { criteria: { criterion: string; points: number }[] })
}
export type DialogMessage = { role: 'user' | 'assistant'; content: string; usageId?: string; images?: import('../features/ai/chatImages.ts').ChatImage[] }
export type Attempt = { at?: number; ms?: number; values: string[]; correct: boolean | null; feedback?: string; usageId?: string }
export type Entry = {
  uid?:string
  annotations?: Annotation[]
  draft?: string[]
  result?: Attempt
  history?: Attempt[]
  saved?: boolean
  wrong?: boolean
  messages?: DialogMessage[]
}
export type Review = { refs: string[]; reason: string }
export type ChapterPoint = { title: string; content: string; refs?: string[] }
export type ChapterTopic = ChapterPoint & { points?: ChapterPoint[] }
export type ChapterNote = {
  usageIds?: string[]
  fallback?: boolean
  keywords?: Keyword[]
  section: string
  summary: string
  topics: ChapterTopic[]
  trap?: string
  code?: string
  refs: string[]
}
export type Bank = {
  practice?:import('../features/practice/session.ts').SessionConfig
  rounds?: import('../features/practice/progress.ts').Round[]
  run?: import('../features/practice/progress.ts').Run
  annotations?: Annotations
  usageId?: string
  id: string
  name: string
  file: string
  pages: Page[]
  questions: Question[]
  notes?: ChapterNote[]
  review: Review[]
  entries: Record<number, Entry>
  index: number
  onlyOriginal?: boolean
}
export type MaterialDoc = {
  batchId?: string
  notes?: ChapterNote[]
  annotations?: Annotations
  id: string
  name: string
  pages: Page[]
  addedAt: number
}
export type ThemeId =
  | 'anime'
  | 'sakura'
  | 'night'
  | 'manga'
  | 'minimal-light'
  | 'minimal-dark'
  | 'steins-gate'
  | 'steins-gate-light'
export const THEMES: {
  id: ThemeId
  name: string
  desc: string
  swatches: [string, string, string]
  minimal?: boolean
  hidden?: boolean
  artFrom?: ThemeId
}[] = [
  { id: 'anime', name: '晴空物语', desc: '海蓝、云白与晴空下的纸飞机', swatches: ['#f0faff', '#006b9e', '#ffabbf'] },
  { id: 'sakura', name: '樱花手账', desc: '莓粉花影，搭配奶油色纸页', swatches: ['#fff6f2', '#ae385b', '#ffe3e7'] },
  { id: 'night', name: '星夜护眼', desc: '紫蓝夜空与月光金，适合夜间练习', swatches: ['#251f3e', '#c8b9ff', '#ffdc88'] },
  { id: 'manga', name: '学园漫画', desc: '明黄与墨黑，搭配漫画网点', swatches: ['#fffaeb', '#241e28', '#ffcf29'] },
  { id: 'minimal-light', name: '极简纯白', desc: '无二次元插画，清爽黑白极简', swatches: ['#ffffff', '#18181b', '#e4e4e7'], minimal: true },
  { id: 'minimal-dark', name: '极简暗黑', desc: '无二次元插画，纯粹深黑护眼', swatches: ['#0f1115', '#f4f4f5', '#27272a'], minimal: true },
  {
    id: 'steins-gate',
    name: '命运石之门 · 暗',
    desc: '夜间实验室 · 白大褂与辉光管',
    swatches: ['#101718', '#ff9b48', '#6be6c1'],
    hidden: true,
  },
  {
    id: 'steins-gate-light',
    name: '命运石之门 · 明',
    desc: '秋叶原白昼 · 卡其便服与实验日志',
    swatches: ['#f4efe3', '#ab4110', '#136458'],
    hidden: true,
  },
]
export type AiConfig = {
  materialReplyTokens?: import('../features/ai/replyLimit.ts').ReplyLimit
  rate?: Rate
  apiUrl: string
  model: string
  temperature?: number
  frequencyPenalty?: number
  presencePenalty?: number
  systemPrompt?: string
}
export const DEFAULT_AI_CONFIG: AiConfig = {
  apiUrl: 'https://api.deepseek.com/chat/completions',
  model: 'deepseek-flash',
}
export const ANSWER_MATCHES = { strict: '严格匹配', ignore_case: '忽略大小写', initial_case: '允许首字母大小写不同' } as const
export type AnswerMatch = keyof typeof ANSWER_MATCHES
export type TutorTemplate = {id:string;label:string;prompt:string;phase:'before'|'after'|'all'}
export const DEFAULT_TUTOR_TEMPLATES:TutorTemplate[]=[
  {id:'hint',label:'给我一点提示',prompt:'给我一点提示，先不要说答案。',phase:'before'},
  {id:'conditions',label:'拆解题干条件',prompt:'帮我拆解一下题干的关键条件。',phase:'before'},
  {id:'reasoning',label:'分析我的思路',prompt:'我的思路哪里可以改进？',phase:'after'},
  {id:'concepts',label:'梳理核心考点',prompt:'这道题对应的核心考点是什么？',phase:'after'},
]
export type Data = {
  dictionaryAdditions?: import('../features/dictionary/dictionary.ts').DictionaryAdditions
  dictionaryUsageIds?: Record<string,string>
  tutorTemplates?:TutorTemplate[]
  answerMatch?: AnswerMatch
  instant?:boolean
  schemaVersion?: number
  reading?: ReadingPrefs
  usage?: Usage[]
  banks: Bank[]
  active: string
  persona: string
  memory: string
  remember: boolean
  materials?: MaterialDoc[]
  theme?: ThemeId
  steinsGateUnlocked?: boolean
  decorations?: boolean
  introDismissed?: boolean
  introPage?: string
  ai?: Partial<AiConfig>
  assistant?: AssistantState
}

const clean = (s: string) => s.replace(/\s/g, '')
const nonempty = (x: unknown): x is string => typeof x === 'string' && x.trim().length > 0
export function fileSection(file?: string) {
  if (!file || file === '粘贴的资料' || file === '粘贴的模板') return ''
  const parts = file.replace(/\\/g, '/').split('/').filter(Boolean)
  const base = parts.pop()!.replace(/\.[^.]+$/, '').trim()
  const parent = parts.pop()?.trim()
  return parent && parent !== base ? `${parent} · ${base}` : base
}
export function sectionOf(q: Question, pages: Page[]) {
  if (typeof q.section === 'string' && q.section.trim()) return q.section.trim()
  const src = pages.find((p) => q.source.refs.includes(p.id))
  return fileSection(src?.file) || '默认章节'
}

const CN_DIGITS: Record<string, number> = {
  零: 0,
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
}

function parseCnNumber(s: string): number | null {
  if (!s) return null
  if (s === '十') return 10
  if (s.includes('十')) {
    const [tens, ones] = s.split('十')
    const t = tens ? CN_DIGITS[tens] : 1
    const o = ones ? CN_DIGITS[ones] : 0
    if (t === undefined || o === undefined) return null
    return t * 10 + o
  }
  return CN_DIGITS[s] ?? null
}

function orderNumber(text: string): number | null {
  const s = text.trim()
  const en =
    s.match(/(?:chapter|ch|unit|lesson|part|module|lecture|section)\s*[_.\- ]*0*(\d{1,3})(?=$|[^0-9])/i) ||
    s.match(/第\s*0*(\d{1,3})\s*[章节讲单元篇部分课]/) ||
    s.match(/^0*(\d{1,3})(?:[.、．_\-\s]|$)/)
  if (en) return Number(en[1])
  const cn =
    s.match(/第\s*([一二三四五六七八九十]{1,3})\s*[章节讲单元篇部分课]/) ||
    s.match(/^([一二三四五六七八九十]{1,3})[、.．\s]/)
  if (cn) return parseCnNumber(cn[1])
  return null
}

export function compareNatural(a: string, b: string): number {
  const na = orderNumber(a)
  const nb = orderNumber(b)
  if (na !== null && nb !== null && na !== nb) return na - nb
  if (na !== null && nb === null) return -1
  if (na === null && nb !== null) return 1
  return a.localeCompare(b, 'zh-Hans-CN', { numeric: true, sensitivity: 'base' })
}

export function sortSections(list: Iterable<string>): string[] {
  return Array.from(new Set(list)).sort(compareNatural)
}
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

// Offline recognition only accepts explicit answer keys. Unkeyed notes are left for DeepSeek.
function oneItem(text: string) {
  const pair = text.trim().match(/^([A-Z]|\d+)[.、．:：)]\s*(.+)$/i)
  return pair ? { id: pair[1], text: pair[2].trim() } : null
}

function matchTable(lines: string[]) {
  const start = lines.findIndex((s) => /^column a\tcolumn b/i.test(s))
  if (start <= 0) return
  const left: Item[] = [],
    options: Item[] = []
  let i = start + 1
  for (; i < lines.length; i++) {
    const [a, b] = lines[i].split('\t')
    const l = oneItem(a),
      r = b && oneItem(b)
    if (!l || !r) break
    left.push(l)
    options.push(r)
  }
  const pairs = new Map<string, string>()
  for (const row of lines.slice(i)) {
    if (/^answer\s*:/i.test(row)) {
      for (const pair of row.matchAll(/(\w+)\s*[-–—]\s*(\w+)/g)) pairs.set(pair[1], pair[2])
      break
    }
    const [a, b] = row.split('\t')
    const key = oneItem(a)?.id
    if (key && b) pairs.set(key, b.trim().split(/[.、\s]/)[0])
  }
  const values = left.map((o) => pairs.get(o.id) || '')
  if (!left.length || values.some((v) => !v)) return
  return { stem: lines[start - 1], left, options, values }
}

// A trailing answer sheet is accepted only after an explicit heading, within
// the same document, and for question numbers unique in that document.
export const answerHeading = /^(?:#{1,6}\s*)?(?:参考答案|正确答案|答案汇总|答案|answer\s*key|answers)\s*[：:]?\s*$/i
const numbered = /^\s*(\d+)[.、．)]\s*/
const splitQuestions = (text: string) => text.split(/\n(?=[ \t]*(?![^\n]*\t)(?:\d+[.、．)]|题目[：:]))/)
function separateAnswerSheets(pages: Page[]) {
  const groups = new Map<string, Page[]>()
  for (const page of pages) {
    const key = page.file ?? ''
    groups.set(key, [...(groups.get(key) ?? []), page])
  }
  const heads = new Map<string, string>()
  const keys = new Map<string, Map<string, { value: string; ref: string } | null>>()
  const questionCounts = new Map<string, Map<string, number>>()
  for (const [file, items] of groups) {
    let inAnswers = false
    const answers = new Map<string, { value: string; ref: string } | null>()
    const counts = new Map<string, number>()
    for (const page of items) {
      const body: string[] = []
      for (const line of page.text.split('\n')) {
        if (answerHeading.test(line.trim())) { inAnswers = true; continue }
        if (!inAnswers) { body.push(line); continue }
        // Numbered entries need an explicit delimiter; never infer a key
        // from its position or borrow one from a different file.
        const matches = [...line.matchAll(/(?:^|[ \t]+)(\d+)[.、．)）：:]\s*(.+?)(?=[ \t]+\d+[.、．)）：:]|$)/g)]
        for (const match of matches) {
          const n = String(Number(match[1]))
          const value = match[2].trim()
          if (value) answers.set(n, answers.has(n) ? null : { value, ref: page.id })
        }
      }
      const text = body.join('\n')
      heads.set(page.id, text)
      for (const part of splitQuestions(text)) {
        const n = part.match(numbered)?.[1]
        if (n) counts.set(String(Number(n)), (counts.get(String(Number(n))) ?? 0) + 1)
      }
    }
    keys.set(file, answers)
    questionCounts.set(file, counts)
  }
  return { heads, keys, questionCounts }
}
// Extract only explicitly labelled prose. Do not consume the next section
// when a Word paragraph also contains its heading or instructions.
const explanationLabel = /^\s*(?:答案解析|解析|详解|解题思路|explanation|solution|rationale)\s*[:：]\s*/i
export function materialExplanation(text: string) {
  const lines = text.split(/\r?\n/)
  const index = lines.findIndex(line => explanationLabel.test(line))
  if (index < 0) return ''
  const rest = lines.slice(index + 1)
  const boundary = rest.findIndex(line =>
    /^[A-Z][A-Z &-]{5,}$/.test(line.trim()) ||
    /^(?:#{1,6}\s|(?:section|chapter|part|unit)\s+[\dA-Z]+\b|第.{1,8}[章节部分]|\d+[.、．)]\s*|(?:answer|答案|题目)\s*[:：])/i.test(line.trim()))
  return [lines[index].replace(explanationLabel, ''), ...rest.slice(0, boundary < 0 ? rest.length : boundary)].join('\n').trim()
}

export function localExtract(pages: Page[]) {
  const questions: Question[] = []
  const review: Review[] = []
  const sheets = separateAnswerSheets(pages)
  for (const page of pages) {
    const info = { origin: 'material' as const, refs: [page.id] }
    const source = { kind: 'original' as const, refs: info.refs }
    const section = fileSection(page.file) || undefined
    for (const part of splitQuestions(sheets.heads.get(page.id) ?? page.text)) {
      const rawLines = part.split(/\n/).filter(s => s.trim())
      const lines = rawLines.map(s => s.trim())
      const table = matchTable(lines)
      if (table) {
        const { left, options, values, stem } = table
        const text = left
          .map((item, i) => `${item.text} → ${options.find((o) => o.id === values[i])?.text}`)
          .join('\n')
        questions.push({
          section,
          type: 'matching',
          stem,
          left,
          options,
          source,
          answer: { ...info, values },
          explanation: { ...info, text, comparison: true },
          rubric: null,
        })
        continue
      }
      const inline = lines.findIndex((l) => /^(?:(?:正确|参考)?答案|answer)\s*[:：]/i.test(l))
      const number = lines[0]?.match(numbered)?.[1]
      const file = page.file ?? ''
      const n = number ? String(Number(number)) : ''
      const tail = n && sheets.questionCounts.get(file)?.get(n) === 1 ? sheets.keys.get(file)?.get(n) : null
      if (inline === 0) continue
      const explanationIndex = lines.findIndex(line => explanationLabel.test(line))
      const a = inline > 0 ? inline : explanationIndex > 0 ? explanationIndex : lines.length
      const key = inline > 0 ? lines[a].replace(/^[^：:]*[：:]\s*/, '').trim() : tail?.value || ''
      const answerInfo = inline > 0 ? info : tail ? { ...info, refs: [tail.ref] } : info
      const expl = explanationIndex > 0 ? materialExplanation(rawLines.slice(explanationIndex).join('\n')) : ''
      const from = lines.slice(0, a).findIndex((l) => /^[A-Z][.、．:：)]\s*.+$/.test(l))
      const stem = rawLines
        .slice(0, from > 0 ? from : a)
        .join('\n').trim()
        .replace(/^(?:\d+[.、．)]|题目[：:])\s*/, '')
      let type: Question['type'],
        values: string[],
        options: Item[] = []
      let text = ''
      if (!key) {
        // Only keep unmistakable numbered questions offline; prose still
        // requires intelligent extraction, and ambiguous answer keys stay pending.
        if (!number || !stem.trim()) continue
        if (from > 0) {
          const choices = lines.slice(from, a).map(oneItem)
          if (choices.length < 2 || choices.some(c=>!c)) continue
          options = choices as Item[]
          type = /多选|multiple choice/i.test(stem) ? 'multiple_choice' : 'single_choice'
        } else if (/_{2,}/.test(stem)) type = 'fill_blank'
        else if (/判断题|true\s*[/／]\s*false/i.test(stem)) type = 'true_false'
        else if (/[？?]$/.test(stem) || /^(?:简述|说明|解释|论述|请回答)/.test(stem)) type = 'short_answer'
        else continue
        questions.push({ section, stem, type, options, source,
          answer: { origin:'missing', refs:[], values:[] },
          explanation:{...info,text:expl}, rubric:null })
        continue
      }
      if (from > 0) {
        const choices = lines.slice(from, a).map(oneItem)
        if (choices.some((c) => !c)) {
          review.push({ refs: info.refs, reason: '选项跨行或不完整，建议用 AI 核对' })
          continue
        }
        options = choices as Item[]
        const ids = key.match(/^([A-Z](?:[、,，\s]*[A-Z])*)(?:$|[.、．:：)])/)
        if (!ids) {
          review.push({ refs: info.refs, reason: '无法确定选项答案' })
          continue
        }
        values = Array.from(ids[1].replace(/[、,，\s]/g, ''))
        type = values.length > 1 ? 'multiple_choice' : 'single_choice'
        text = options
          .filter((o) => values.includes(o.id))
          .map((o) => o.id + '. ' + o.text)
          .join('\n')
      } else if (/^(true|false|正确|错误|对|错|T|F)[.。]?$/i.test(key)) {
        type = 'true_false'
        values = [/^(true|正确|对|T)[.。]?$/i.test(key) ? '正确' : '错误']
        text = stem + ' → ' + key
      } else if ((stem.match(/_{2,}/g) || []).length === 1) {
        type = 'fill_blank'
        values = [key]
        text = stem.replace(/_{2,}/, () => key)
      } else {
        review.push({ refs: info.refs, reason: '题型或答案需 AI 识别' })
        continue
      }
      questions.push({
        section,
        stem,
        type,
        options,
        source,
        answer: { ...answerInfo, values },
        explanation: { ...(expl ? info : { ...info, refs: [...new Set([...info.refs, ...answerInfo.refs])] }), text: expl || text, comparison: !expl },
        rubric: null,
      })
    }
  }
  return validate({ questions, review, notice: '' }, pages)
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
