import type { Annotation, Annotations } from './annotations.ts'
import type { AssistantState } from './assistant.ts'
import type { Keyword, ReadingPrefs } from './reading.ts'
import type { Rate, Usage } from './usage.ts'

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
  options: Item[]
  left?: Item[]
  source: { kind: 'original' | 'derived'; refs: string[] }
  answer: Evidence & { values: string[] }
  explanation: Evidence & { text: string; comparison?: boolean }
  rubric: null | (Evidence & { criteria: { criterion: string; points: number }[] })
}
export type DialogMessage = { role: 'user' | 'assistant'; content: string }
export type Attempt = { at?: number; ms?: number; values: string[]; correct: boolean; feedback?: string }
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
export type ChapterNote = {
  keywords?: Keyword[]
  section: string
  summary: string
  topics: { title: string; content: string }[]
  trap?: string
  code?: string
  refs: string[]
}
export type Bank = {
  practice?:import('./session.ts').SessionConfig
  rounds?: import('./progress.ts').Round[]
  run?: import('./progress.ts').Run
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
export type Data = {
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
  if (!refsOk(q.source.refs) || !evidence(q.answer) || !evidence(q.explanation)) return '缺少可查证的引用'
  if (!nonempty(q.explanation.text)) return '缺少文字解析'
  const values = q.answer.values
  if (!Array.isArray(values) || !values.length || !values.every(nonempty)) return '答案缺失'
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
      q.left!.length !== values.length ||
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
  if (q.type === 'true_false' && !['正确', '错误'].includes(values[0])) return '判断题答案不明确'
  if (!['multiple_choice', 'fill_blank', 'matching'].includes(q.type) && values.length !== 1)
    return '答案数量不符'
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
  for (const q of batch.questions) {
    const reason = problem(q, pages, allowNew)
    if (reason) {
      review.push({ reason, refs: refs(q?.source?.refs) })
      continue
    }
    const normalized: Question = { ...q, section: sectionOf(q, pages) }
    const key = JSON.stringify([q.type, clean(q.stem), q.type === 'matching' ? q.left : null, q.options])
    const idx = unique.get(key)
    const prior = idx === undefined ? null : questions[idx]
    if (!prior) {
      unique.set(key, questions.length)
      questions.push(normalized)
    } else if (prior.source.kind === q.source.kind)
      prior.source.refs = [...new Set([...prior.source.refs, ...q.source.refs])]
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

export function localExtract(pages: Page[]) {
  const questions: Question[] = []
  const review: Review[] = []
  for (const page of pages) {
    const info = { origin: 'material' as const, refs: [page.id] }
    const source = { kind: 'original' as const, refs: info.refs }
    const section = fileSection(page.file) || undefined
    for (const part of page.text.split(/\n(?=[ \t]*(?![^\n]*\t)(?:\d+[.、．)]|题目[：:]))/)) {
      const lines = part
        .split(/\n/)
        .map((s) => s.trim())
        .filter(Boolean)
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
      const a = lines.findIndex((l) => /^(?:(?:正确|参考)?答案|answer)\s*[:：]/i.test(l))
      if (a < 1) continue
      const key = lines[a].replace(/^[^：:]*[：:]\s*/, '').trim()
      const expl = lines[a + 1]?.match(/^(?:解析|explanation)\s*[:：]\s*(.*)/i)?.[1]
      const from = lines.slice(0, a).findIndex((l) => /^[A-Z][.、．:：)]\s*.+$/.test(l))
      const stem = lines
        .slice(0, from > 0 ? from : a)
        .join('\n')
        .replace(/^(?:\d+[.、．)]|题目[：:])\s*/, '')
      let type: Question['type'],
        values: string[],
        options: Item[] = []
      let text = ''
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
        answer: { ...info, values },
        explanation: { ...info, text: expl || text, comparison: !expl },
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
