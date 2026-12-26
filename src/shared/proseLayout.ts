import type { MarkdownKind, MarkdownPart } from './markdown.ts'

export type MarkdownLayoutPart =
  | MarkdownPart
  | { kind: 'paragraph'; start: number; end: number; children: MarkdownPart[] }
  | { kind: 'separator'; start: number; end: number }

const CJK_RE = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g
const BLANK_LINE = /\r?\n[ \t]*(?:\r?\n[ \t]*)+/g
const BLANK_LINE_TEST = /\r?\n[ \t]*\r?\n/
const SENTENCE_END = /(?:[。！？]+[”’"'」』）】》\]]*|[.!?]+["')\]]*(?=\s|$))/g
const SENTENCE_TAIL = /(?:[。！？!?]+[”’"'」』）】》\]]*|[.!?]+["')\]]*)\s*$/
const PROSE_MIN_CHARS = 240
const PROSE_MAX_UNIT = 210
const FLOW_KINDS = new Set<MarkdownKind>(['text', 'code', 'bold', 'italic', 'strike', 'link', 'formula'])

function isFlowPart(p: MarkdownPart) {
  return FLOW_KINDS.has(p.kind) && !(p.kind === 'formula' && p.block)
}
function visibleText(text: string, p: MarkdownPart, proseOnly = false): string {
  if (proseOnly && (p.kind === 'code' || p.kind === 'formula')) return ''
  return p.children
    ? p.children.map((child) => visibleText(text, child, proseOnly)).join('')
    : text.slice(p.start, p.end)
}
function looksLikeAssessment(text: string) {
  const first =
    text
      .split(/\r?\n/)
      .find((line) => line.trim())
      ?.trim() || ''
  if (/^(?:题干|题目|问题|【题干】|【题目】|请回答(?:下列|以下)|请选择(?:下列|以下))/.test(first)) return true
  return (text.match(/(?:^|[\n、，,；;])\s*[A-H][.、．:：)）]\s*\S/g) || []).length >= 2
}
function isLongChineseProse(text: string) {
  const cleaned = text.replace(/https?:\/\/[^\s)]+/g, '')
  const compact = cleaned.replace(/\s/g, '')
  if (compact.length < PROSE_MIN_CHARS) return false
  const cjk = (cleaned.match(CJK_RE) || []).length
  return cjk >= 90 && cjk / compact.length >= 0.45 && !looksLikeAssessment(cleaned)
}
/** True when prose needs display paragraphs even though the source is plain text. */
export function needsProseLayout(text: string) {
  if (BLANK_LINE_TEST.test(text)) return true
  const clean = text
    .replace(/^ {0,3}(?:#{1,6}[ \t]+|>[ \t]?|(?:[-+*]|\d+[.)])[ \t]+)/gm, '')
    .replace(/\[([^\]\n]+)\]\(https?:\/\/[^\s)]+\)/g, '$1')
    .replace(/`+|\*\*|__|~~/g, '')
  return isLongChineseProse(clean)
}
function slicePart(p: MarkdownPart, start: number, end: number): MarkdownPart {
  return { ...p, start, end }
}
function splitProseParts(text: string, parts: MarkdownPart[]) {
  if (!isLongChineseProse(parts.map((p) => visibleText(text, p, true)).join(''))) return [parts]
  const atoms = parts.map((p) => visibleText(text, p)),
    ends: number[] = []
  let total = 0
  const add = (end: number, start: number) => {
    if (end > start && end > (ends.at(-1) ?? 0)) ends.push(end)
  }
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i],
      value = atoms[i]
    if (p.kind === 'text') {
      for (const m of value.matchAll(SENTENCE_END)) {
        let end = m.index! + m[0].length
        while (end < value.length && /\s/.test(value[end])) end++
        add(total + end, total)
      }
    } else if (p.kind !== 'code' && p.kind !== 'formula' && SENTENCE_TAIL.test(value))
      add(total + value.length, total)
    total += value.length
  }
  const cuts = ends.filter((end) => end < total)
  if (!cuts.length) return [parts]
  const count = Math.min(Math.ceil(total / PROSE_MAX_UNIT), cuts.length + 1)
  if (count < 2) return [parts]
  const sentenceEnds = [...cuts, total],
    targets: number[] = []
  let first = 0,
    last = 0
  for (let unit = 0; unit < count - 1; unit++) {
    const remaining = count - unit,
      goal = last + (total - last) / remaining
    const maxIndex = sentenceEnds.length - remaining
    let best = first,
      bestDistance = Infinity
    for (let i = first; i <= maxIndex; i++) {
      const distance = Math.abs(sentenceEnds[i] - goal)
      if (distance > bestDistance) break
      best = i
      bestDistance = distance
    }
    targets.push(sentenceEnds[best])
    first = best + 1
    last = sentenceEnds[best]
  }
  targets.push(total)
  const chunks = targets.map(() => [] as MarkdownPart[])
  total = 0
  let unit = 0
  for (let index = 0; index < parts.length; index++) {
    const p = parts[index],
      length = atoms[index].length
    let local = 0
    while (local < length) {
      while (unit < targets.length - 1 && total + local >= targets[unit]) unit++
      const end = Math.min(length, targets[unit] - total)
      if (end > local) {
        if (local === 0 && end === length) chunks[unit].push(p)
        else if (p.kind === 'text') chunks[unit].push(slicePart(p, p.start + local, p.start + end))
        else {
          chunks[unit].push(p)
          local = length
          continue
        }
      }
      local = end
    }
    total += length
  }
  const prose = chunks.filter((chunk) => chunk.length)
  return prose.length > 1 ? prose : [parts]
}
function asParagraph(children: MarkdownPart[]): MarkdownLayoutPart {
  return { kind: 'paragraph', start: children[0].start, end: children.at(-1)!.end, children }
}
function layoutFlow(text: string, input: MarkdownPart[]): MarkdownLayoutPart[] {
  const out: MarkdownLayoutPart[] = []
  let flow = input
  if (flow[0]?.kind === 'text') {
    const first = flow[0],
      raw = text.slice(first.start, first.end),
      leading = raw.match(/^\r?\n+/)
    if (leading) {
      out.push({ kind: 'separator', start: first.start, end: first.start + leading[0].length })
      flow =
        leading[0].length === raw.length
          ? flow.slice(1)
          : [slicePart(first, first.start + leading[0].length, first.end), ...flow.slice(1)]
    }
  }
  if (!flow.length) return out
  if (!flow.some((p) => p.kind === 'text' && BLANK_LINE_TEST.test(text.slice(p.start, p.end)))) {
    const prose = splitProseParts(text, flow)
    out.push(...(prose.length === 1 ? flow : prose.map(asParagraph)))
    return out
  }
  let current: MarkdownPart[] = []
  const flush = () => {
    if (!current.length) return
    const visible = current.map((p) => visibleText(text, p)).join('')
    if (!visible.trim()) {
      out.push({ kind: 'separator', start: current[0].start, end: current.at(-1)!.end })
      current = []
      return
    }
    out.push(...splitProseParts(text, current).map(asParagraph))
    current = []
  }
  for (const p of flow) {
    if (p.kind !== 'text') {
      current.push(p)
      continue
    }
    const raw = text.slice(p.start, p.end)
    let local = 0
    for (const m of raw.matchAll(BLANK_LINE)) {
      if (m.index! > local) current.push(slicePart(p, p.start + local, p.start + m.index!))
      flush()
      out.push({ kind: 'separator', start: p.start + m.index!, end: p.start + m.index! + m[0].length })
      local = m.index! + m[0].length
    }
    if (local < raw.length) current.push(slicePart(p, p.start + local, p.end))
  }
  flush()
  return out
}
/** Display-only paragraph layout. Every returned leaf still maps to the original source. */
export function layoutMarkdownParts(text: string, parts: MarkdownPart[]): MarkdownLayoutPart[] {
  const out: MarkdownLayoutPart[] = []
  let flow: MarkdownPart[] = []
  const flush = () => {
    if (flow.length) {
      out.push(...layoutFlow(text, flow))
      flow = []
    }
  }
  for (const p of parts) {
    if (isFlowPart(p)) flow.push(p)
    else {
      flush()
      out.push(p)
    }
  }
  flush()
  return out
}
