import { scanFormulas } from '../../shared/markdown.ts'

// A formula that fits in one batch should move to the next batch intact.
// Keep a hard limit even for a malformed or excessively long expression.
export function textCut(text: string, limit: number) {
  if (text.length <= limit) return text.length
  const range = scanFormulas(text.slice(0, limit * 2)).find(r => r.start < limit && r.end > limit)
  if (range && range.start > 0 && range.end - range.start <= limit) return range.start
  return limit > 1 && /[\uD800-\uDBFF]/.test(text[limit - 1]) ? limit - 1 : limit
}
