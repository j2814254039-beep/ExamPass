import type { ThemeId } from './quiz.ts'
import type { PresetColor } from './annotations.ts'

export const categories = { concept: '概念', focus: '重点', trap: '易错' }
export type Kind = keyof typeof categories
export type Keyword = { term: string; kind: Kind }
export type ReadingPrefs = {
  size?: number
  strength?: number
  colors?: Partial<Record<ThemeId, Partial<Record<Kind, string>>>>
  highlights?: Partial<Record<ThemeId, Partial<Record<PresetColor, string>>>>
}

export const keywordRule =
  '每章还要在同一对象给出 keywords 数组，例如 "keywords":[{"term":"后进先出","kind":"concept"}]。选 3～8 个短语，term 必须原样出现在 summary、topics 或 trap 中，kind 只能是 concept（概念）、focus（重点）或 trap（易错）。原文保持纯文本，不插入 HTML、Markdown 或颜色代码。'

export function keywordsFrom(raw: unknown, parts: string[]): Keyword[] {
  const terms = new Map<string, Keyword>()
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const term = typeof item?.term === 'string' && item.term.trim()
      const kind = item?.kind
      if (!term || term.length > 32 || /[<>\r\n]/.test(term) || terms.has(term)) continue
      if (kind !== 'concept' && kind !== 'focus' && kind !== 'trap') continue
      if (parts.some((part) => part.includes(term))) terms.set(term, { term, kind })
      if (terms.size === 12) break
    }
  }
  return [...terms.values()]
}

// Treat keywords as literals, preferring the longest phrase starting at each position.
export function keywordRanges(text: string, keywords: Keyword[] = []) {
  const ranges: { start: number; end: number; kind: Kind }[] = []
  if (!keywords.length) return ranges
  const terms = [...keywords].filter((k) => k.term).sort((a, b) => b.term.length - a.term.length)
  for (let pos = 0; pos < text.length;) {
    const match = terms.find((k) => text.startsWith(k.term, pos))
    if (match) {
      ranges.push({ start: pos, end: pos + match.term.length, kind: match.kind })
      pos += match.term.length
    } else pos++
  }
  return ranges
}
