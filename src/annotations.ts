import type { Keyword } from './reading.ts'
import { keywordRanges } from './reading.ts'
export const swatches = { gold: '暖黄', mint: '薄荷', rose: '粉红' }
export type PresetColor = keyof typeof swatches
export type Color = PresetColor | (string & {})
export const isPresetColor = (c?: string): c is PresetColor => Boolean(c && c in swatches)
export const isHexColor = (c?: string): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)
export const colorLabel = (c: Color) => (isPresetColor(c) ? swatches[c] : '自定义 ' + c)
export type Anchor = { field: string; start: number; quote: string }
type Revision = { text: string; color: Color; at: number }
export type Annotation = Revision & { id: string; anchor?: Anchor; created: number; history: Revision[] }
export type Annotations = Record<string, Annotation[]>

export function saveAnnotation(
  items: Annotation[],
  text: string,
  color: Color,
  anchor?: Anchor,
  original?: Annotation,
) {
  const at = Date.now()
  const item = {
    id: original?.id ?? crypto.randomUUID(),
    text: text.trim(),
    color,
    anchor,
    created: original?.created ?? at,
    at,
    history: original
      ? [{ text: original.text, color: original.color, at: original.at }, ...original.history]
      : [],
  }
  return [item, ...items.filter((i) => i.id !== item.id)]
}

// Re-anchor an unambiguous excerpt after regeneration. Ambiguous excerpts stay in the log.
export function fragments(text: string, field: string, items: Annotation[], keywords?: Keyword[]) {
  const terms = keywordRanges(text, keywords)
  const marks = items.flatMap(({ anchor, color }) => {
    if (!anchor?.quote || anchor.field !== field) return []
    let { start, quote } = anchor
    if (!text.startsWith(quote, start)) {
      start = text.indexOf(quote)
      if (start < 0 || start !== text.lastIndexOf(quote)) return []
    }
    return [{ start, end: start + quote.length, color }]
  })
  if (!terms.length && !marks.length) return
  const points = [
    ...new Set([0, text.length, ...[...terms, ...marks].flatMap((r) => [r.start, r.end])]),
  ].sort((a, b) => a - b)
  let t = 0
  return points.slice(0, -1).map((start, i) => {
    while (t < terms.length && terms[t].end <= start) t++
    const kind = terms[t]?.start <= start ? terms[t].kind : undefined
    const color = marks.find((r) => r.start <= start && start < r.end)?.color
    return { start, text: text.slice(start, points[i + 1]), kind, color }
  })
}
