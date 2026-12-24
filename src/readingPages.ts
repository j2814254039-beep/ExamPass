import { markdownParts } from './markdown.ts'

export type ReadingRange = { start: number; end: number }

// Keep original offsets so highlights survive paging and reassembly is lossless.
export function splitReadingPages(text: string, target = 900): ReadingRange[] {
  target = Math.max(20, Math.floor(target) || 900)
  if (!text.length) return [{ start: 0, end: 0 }]
  if (text.length <= target) return [{ start: 0, end: text.length }]
  // Do not divide a Markdown fence, an inline expression, or a bare code block.
  const protectedRanges = [
    ...Array.from(text.matchAll(/^```[^\n]*\n[\s\S]*?^```[ \t]*(?:\r?$)/gm), m => ({ start: m.index!, end: m.index! + m[0].length })),
    ...Array.from(text.matchAll(/`[^`\n]+`|\*\*[^*\n]+\*\*/g), m => ({ start: m.index!, end: m.index! + m[0].length })),
    ...markdownParts(text).filter(p => p.kind === 'block'),
  ].sort((a,b) => a.start-b.start)
  const spans: ReadingRange[] = []
  for (const r of protectedRanges) {
    const last = spans.at(-1)
    if (last && r.start < last.end) last.end = Math.max(last.end, r.end)
    else spans.push({ start: r.start, end: r.end })
  }
  function upperBound(list: number[], value: number) {
    let lo = 0, hi = list.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (list[mid] <= value) lo = mid + 1; else hi = mid
    }
    return lo
  }
  const spanStarts = spans.map(r => r.start)
  const enclosing = (p: number) => {
    const r = spans[upperBound(spanStarts, p) - 1]
    return r && r.start < p && p < r.end ? r : undefined
  }
  const safe = (p: number) => !enclosing(p)
  const boundaries = [
    Array.from(text.matchAll(/\n[ \t]*\n+/g), m => m.index! + m[0].length),
    Array.from(text.matchAll(/[。！？；](?:[”’"）)\]」』]*)\s*|[.!?](?:[”’"）)\]」』]*)(?=\s|$)\s*|\n/g), m => m.index! + m[0].length),
    Array.from(text.matchAll(/\s+/g), m => m.index! + m[0].length),
  ].map(group => group.filter(safe))
  const out: ReadingRange[] = []
  let start = 0
  while (text.length - start > target) {
    const min = start + Math.floor(target * .55), ideal = start + target
    const max = Math.min(text.length, start + Math.floor(target * 1.3))
    let end: number | undefined
    for (const group of boundaries) {
      const i = upperBound(group, ideal)
      const before = group[i - 1] >= min ? group[i - 1] : undefined
      const after = group[i] <= max ? group[i] : undefined
      if (before !== undefined || after !== undefined) {
        end = before !== undefined && (after === undefined || ideal-before <= after-ideal) ? before : after
        break
      }
    }
    if (end === undefined) {
      end = ideal
      // An indivisible code fragment may exceed a page on its own.
      const blocked = enclosing(end)
      if (blocked) end = blocked.end
      // Don't divide a Unicode surrogate pair.
      if (end < text.length && /[\uDC00-\uDFFF]/.test(text[end])) end++
    }
    if (end <= start) break
    out.push({ start, end: Math.min(end, text.length) })
    start = end
  }
  if (start < text.length) out.push({ start, end: text.length })
  return out
}
