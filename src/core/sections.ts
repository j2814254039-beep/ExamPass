import type { Question, Page } from '../type/quiz.ts'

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
