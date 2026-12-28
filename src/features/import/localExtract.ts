import type { Item, Page, Question, Review } from '../../type/quiz.ts'
import { fileSection } from '../../core/sections.ts'
import { validate } from '../../core/quiz.ts'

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

const numbered = /^\s*(\d+)(?:[、)）]|[.．](?!\d))\s*/

const splitQuestions = (text: string) => text.split(/\n(?=[ \t]*(?![^\n]*\t)(?:\d+(?:[、)）]|[.．](?!\d))|题目[：:]))/)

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
        const matches = [...line.matchAll(/(?:^|[ \t]+)(\d+)(?:[、)）：:]|[.．](?!\d))\s*(.+?)(?=[ \t]+\d+(?:[、)）：:]|[.．](?!\d))|$)/g)]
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
    /^(?:#{1,6}\s|(?:section|chapter|part|unit)\s+[\dA-Z]+\b|第.{1,8}[章节部分]|\d+(?:[、)）]|[.．](?!\d))\s*|(?:answer|答案|题目)\s*[:：])/i.test(line.trim()))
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
        .replace(/^(?:\d+(?:[、)）]|[.．](?!\d))|题目[：:])\s*/, '')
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
