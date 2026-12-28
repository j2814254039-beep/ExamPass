import type { Page } from '../../type/quiz.ts'
import { textCut } from './cut.ts'
import { answerHeading } from './localExtract.ts'
import type { Part } from '../../type/import.ts'
import { estimateTokens, outputTarget } from './budget.ts'

// These are batching hints, never requirements for accepting a question.
const maxChars = 9000

const maxQuestions = 12

const start =
  /^(?:(?:question\s*|q\s*|题\s*)(\d+)\b|第\s*(\d+)\s*题|(\d+)(?:[、)）:：]|[.．](?!\d))|题目[：:])/i

const sectionHeading =
  /^(?:#{1,6}\s+|第[一二三四五六七八九十百\d]+[章篇节]|[一二三四五六七八九十]+[、.．]|(?:chapter|section|unit)\s+\w+)/i

const sharedHeading =
  /(?:共用题干|共用材料|阅读(?:以下|下列|下面)|根据(?:以下|下面|下列)(?:材料|短文|资料)|read the following|questions?\s*\d+\s*[-–~至]\s*\d+\s+(?:refer|are based))/i

const answer = /^(?:Answer|答案|参考答案|Solution)\s*[:：]/i

const tableHeader = /^(?:题号|questions?|no\.?)\s*[：:]?\s*[|\s]+(\d+(?:[|\s]+\d+)+)[|\s]*$/i

const tableAnswers = /^(?:参考答案|答案|answers?|key)\s*[：:]?\s*[|\s]+(.+)$/i

const keyEntry = /(?:^|[ \t]+)(\d+)(?:[、)）：:]|[.．](?!\d))\s*(.+?)(?=[ \t]+\d+(?:[、)）：:]|[.．](?!\d))|$)/g

type Line = { page: Page; text: string; number?: string; question?: boolean; answer?: boolean }

function scan(pages: Page[], materialOnly: boolean) {
  const lines: Line[] = []
  let fence = ''
  let sheet = -1
  const breaks = [0]
  let hasKey = false
  for (const page of pages) {
    for (const text of page.text.split('\n')) {
      const line: Line = { page, text }
      const value = text.trim()
      const marker = value.match(/^(?:```|~~~)/)?.[0]
      if (marker) fence = fence === marker ? '' : fence || marker
      if (!marker && !fence) {
        if (sheet > 0 && hasKey && sectionHeading.test(value) && !answerHeading.test(value)) {
          // A heading after numbered answers may start a new exercise set.
          breaks.push(lines.length)
          sheet = -1
          hasKey = false
        }
        if (answerHeading.test(value)) sheet = lines.length
        if (!materialOnly && sheet < 0 && tableHeader.test(value.replace(/^\|\s*/, ''))) {
          sheet = lines.length
          lines.push({ page, text: '参考答案' })
        }
        const match = !value.includes('\t') && value.match(start)
        if (match) {
          line.question = true
          const n = match[1] || match[2] || match[3]
          if (n) line.number = String(Number(n))
        }
        line.answer = answer.test(value)
        if (sheet > 0 && (line.number || tableAnswers.test(value))) hasKey = true
      }
      lines.push(line)
    }
  }
  return { lines, sheet, breaks }
}

function readKeys(lines: Line[], sheet: number) {
  const keys = new Map<string, Line[] | null>()
  if (sheet <= 0) return keys
  const counts = new Map<string, number>()
  for (const { number } of lines.slice(0, sheet)) {
    if (number) counts.set(number, (counts.get(number) || 0) + 1)
  }
  if (!counts.size) return keys
  let columns: string[] = []
  let row: Line[] | null = null
  for (const line of lines.slice(sheet + 1)) {
    if (!line.text.trim()) continue
    const value = line.text.trim().replace(/^\|\s*/, '')
    const header = value.match(tableHeader)
    if (header) {
      columns = header[1].split(/[|\s]+/)
      continue
    }
    if (columns.length && /^[\s|:\-]+$/.test(value)) continue
    const answers = columns.length && value.match(tableAnswers)
    if (answers) {
      const values = answers[1].split(/[|\s]+/).filter(Boolean)
      for (const [i, number] of columns.entries()) {
        const n = String(Number(number))
        keys.set(
          n,
          counts.get(n) === 1 && !keys.has(n) && columns.length === values.length
            ? [{ page: line.page, text: n + '. ' + values[i] }]
            : null,
        )
      }
      columns = []
      row = null
      continue
    }
    const matches = [...line.text.matchAll(keyEntry)]
    if (!matches.length) {
      if (!keys.size && sectionHeading.test(value)) continue
      if (!keys.size || /^[A-H][.、．)）]/i.test(line.text.trim())) return new Map<string, Line[] | null>()
      row?.push(line)
      continue
    }
    for (const m of matches) {
      const n = String(Number(m[1]))
      // A new, unmatched number may actually be a question after an inline key.
      if (!counts.has(n)) return new Map<string, Line[] | null>()
      row = counts.get(n) === 1 && !keys.has(n) ? [{ page: line.page, text: m[0].trim() }] : null
      keys.set(n, row)
    }
  }
  return keys
}

// Preserve page IDs across cuts so AI citations still point to the original document.
function fragments(lines: Line[]) {
  const byId = new Map<string, Page>()
  for (const { page, text } of lines) {
    const previous = byId.get(page.id)
    if (previous) previous.text += '\n' + text
    else byId.set(page.id, { ...page, text })
  }
  return [...byId.values()].filter((p) => p.text.trim())
}

function units(lines: Line[], force: boolean) {
  const numbered = lines.some((l) => l.question)
  const out: Line[][] = []
  let current: Line[] = []
  let seen = false
  function flush() {
    if (current.some((l) => l.text.trim())) out.push(current)
    current = []
    seen = false
  }
  for (const line of lines) {
    if (
      numbered
        ? line.question && seen
        : current.length &&
          (line.page !== current.at(-1)?.page ||
            !line.text.trim() ||
            (seen &&
              line.text.trim() &&
              !/^(?:解析|详解|explanation|rationale)\s*[:：]/i.test(line.text.trim())))
    )
      flush()
    current.push(line)
    if (numbered ? line.question : line.answer) seen = true
  }
  flush()
  // Fall back to lines and finally Unicode characters for continuous prose.
  const result: Line[][] = []
  for (const group of out) {
    const size = group.reduce((s, l) => s + l.text.length + 1, 0)
    if (
      (size <= maxChars && !(force && out.length === 1 && !numbered && size > 1000)) ||
      (group.some((l) => l.question) && size < maxChars * 2)
    ) {
      result.push(group)
      continue
    }
    const limit = force ? Math.min(maxChars, Math.ceil(size / 2)) : maxChars
    let buffer: Line[] = []
    let used = 0
    for (const line of group) {
      let rest = line.text
      if (used + rest.length + 1 > limit && used) {
        result.push(buffer)
        buffer = []
        used = 0
      }
      while (rest.length > limit) {
        const cut = textCut(rest,limit)
        result.push([{ ...line, text: rest.slice(0, cut) }])
        rest = rest.slice(cut)
      }
      buffer.push({ ...line, text: rest })
      used += rest.length + 1
    }
    if (buffer.length) result.push(buffer)
  }
  return result.filter((group) => group.some((l) => l.text.trim()))
}

export function partition(pages: Page[], force = false, materialOnly = false): Part[] {
  const { lines, sheet, breaks } = scan(pages, materialOnly)
  if (!materialOnly && breaks.length > 1) {
    return breaks.flatMap((offset, i) => {
      const section = fragments(lines.slice(offset, breaks[i + 1]))
      return partition(section, false)
    })
  }
  const keys = readKeys(lines, materialOnly ? -1 : sheet)
  const items = units(keys.size ? lines.slice(0, sheet) : lines, force)
  const batches: Line[][] = []
  let chars = 0,
    questions = 0,
    output = 0
  for (const [index, group] of items.entries()) {
    const entries = group.flatMap((l) => (l.number ? (keys.get(l.number) ?? []) : []))
    const texts = [...group, ...entries].map((l) => l.text).join('\n')
    const size = texts.length + 1
    const count = Math.max(group.filter((l) => l.answer).length, group.filter((l) => l.question).length)
    // Include quoted source, explanations, and the repeated JSON structure per question.
    const expected = estimateTokens(texts) + count * 480
    if (
      !index ||
      (force
        ? index === Math.ceil(items.length / 2)
        : chars + size > maxChars || questions + count > maxQuestions || output + expected > outputTarget)
    ) {
      batches.push([])
      chars = questions = output = 0
    }
    for (const line of group) batches.at(-1)!.push(line)
    chars += size
    questions += count
    output += expected
  }
  if (batches.length <= 1 && !keys.size)
    return [{ pages, body: pages, numbers: [],
      warning: !materialOnly && sheet>0 ? '答案表格式未能明确配对，请核对原文。' : undefined }]
  let shared = ''
  let lastSharedNumber = 0
  return batches.map((batch) => {
    const first = batch.find((line) => line.number)?.number
    if (!first || Number(first) > lastSharedNumber || sectionHeading.test(batch[0].text.trim())) shared = ''
    const inherited = shared
    for (let i = 0; i < batch.length; i++) {
      const line = batch[i]
      if (line.question) continue
      if (sectionHeading.test(line.text.trim())) shared = ''
      if (!sharedHeading.test(line.text)) continue
      const range = line.text.match(/(\d+)\s*(?:[-–—~～至到])\s*(\d+)/)
      lastSharedNumber = Number(range?.[2] || 0)
      const context = [line.text]
      while (i + 1 < batch.length && !batch[i + 1].question) context.push(batch[++i].text)
      shared = context.join('\n').slice(0, 2400)
    }
    // The separate shared passage has its own range. Never smuggle it back through the tail.
    let passage = -1,
      lastQuestion = -1
    batch.forEach((line, index) => {
      if (sharedHeading.test(line.text)) passage = index
      if (line.question) lastQuestion = index
    })
    const body = fragments(batch)
    const numbers = batch.flatMap((l) => (l.number ? [l.number] : []))
    const rows = numbers.flatMap((n) => keys.get(n) ?? [])
    const warning = numbers.some((n) => keys.get(n) === null)
      ? '题号或答案重复、表格错位，未自动匹配歧义答案，请核对原文。'
      : sheet > 0 && !materialOnly && !keys.size
        ? '答案表格式未能明确配对，请核对原文。'
        : undefined
    const excerpt = rows.length ? fragments([...batch, lines[sheet], ...rows]) : body
    const tail = passage < 0 ? body : lastQuestion > passage ? fragments(batch.slice(lastQuestion)) : []
    return { pages: excerpt, body: tail, numbers, warning, shared: inherited || undefined }
  })
}
