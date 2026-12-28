type Path = (string | number)[]

type Piece = { key: string; sub: number; order: number; text: string; heading: boolean; score: number }

const TITLE = /^(?:title|name|section|heading|label|subject|章节|标题|主题|考点|知识点)$/i

const GENERIC = /(?:这一章|这一节|本章|这章|全章|整章|本节|这节|整节|第\s*[0-9一二三四五六七八九十百]+\s*[章节讲]|讲了什么|讲什么|有哪些|有什么|是什么|怎么理解|如何理解|介绍一下|解释一下|整理|讲解|说明|告诉我|说说|看看|整体|概览|大纲|总结|概括|梳理|复习|小结|框架|核心|重点|要点|主要|内容|知识脉络|知识点|考点|高频|掌握|概念|定义|怎么|如何|为什么|哪些|什么|帮我|请问|一下|东西)/g

const STOP_CHARS = new Set('的了是在和与及或中对为把被有吗呢么怎哪什这那请帮我你它他她个些种里上下中时地得着过并而就都也还很更最'.split(''))

const STOP_WORDS = new Set(['what', 'how', 'why', 'the', 'this', 'that', 'chapter', 'section', 'summary', 'overview', 'explain', 'please', 'about', 'and', 'for', 'with', 'is', 'are', 'of', 'to', 'in', 'on', 'an', 'a', 'tell', 'me', 'give', 'main', 'points', 'content', 'key', 'important'])

const pathKey = (path: Path) => JSON.stringify(path)

function questionTerms(question: string) {
  const clean = question.toLowerCase().replace(GENERIC, ' ')
  const terms = new Map<string, number>()
  const add = (term: string, weight: number) => {
    if (term && !terms.has(term)) terms.set(term, weight)
  }
  for (const term of clean.match(/[a-z][a-z0-9_+#.-]*\([^)]*\)/g) ?? []) add(term, 4)
  for (const term of clean.match(/[a-z0-9_+#.-]{2,}/g) ?? []) if (!STOP_WORDS.has(term)) add(term, 3)
  for (const run of clean.match(/\p{Script=Han}+/gu) ?? []) {
    if (run.length > 1 && run.length <= 12) add(run, 4)
    for (let i = 0; i < run.length; i++) {
      const char = run[i]
      if (STOP_CHARS.has(char)) continue
      add(char, 1)
      if (i + 1 < run.length && !STOP_CHARS.has(run[i + 1])) add(run.slice(i, i + 2), 2)
    }
  }
  return [...terms].slice(0, 96).map(([term, weight]) => ({ term, weight }))
}

function scoreText(text: string, hint: string, terms: { term: string; weight: number }[]) {
  if (!terms.length) return 0
  const body = text.toLowerCase()
  const context = hint.toLowerCase()
  return terms.reduce((score, { term, weight }) => score + (body.includes(term) ? weight * 4 : context.includes(term) ? weight : 0), 0)
}

function isHeading(line: string) {
  const text = line.trim()
  if (!text) return false
  if (/^#{1,6}\s+\S/.test(text)) return true
  if (/^(?:第\s*[0-9一二三四五六七八九十百]+\s*[章节讲单元篇部分]|Chapter\s+\d+|Unit\s+\d+|Section\s+\d+|\d+(?:\.\d+)+|[一二三四五六七八九十]+[、.．])\s*\S*/i.test(text)) return true
  const code = /[{};=<>`|]|^\s*(?:```|~~~|#include\b|import\s|(?:def|class|function|const|let|var|if|for|while|return)\b)/.test(text)
  return text.length <= 32 && !/[。！？.!?；;，,：:]/.test(text) && !/^\s*(?:[-*+]|\d+[.)])\s/.test(text) && !code
}

function splitText(text: string, max: number) {
  const out: { text: string; heading: boolean }[] = []
  for (const line of text.split(/\r?\n/).map((value) => value.trimEnd()).filter((value) => value.trim())) {
    const heading = isHeading(line)
    for (let pos = 0; pos < line.length; ) {
      let end = Math.min(line.length, pos + max)
      if (end < line.length) {
        const window = line.slice(pos, end)
        const cut = Math.max(...['。', '！', '？', '；'].map((mark) => window.lastIndexOf(mark)))
        if (cut >= Math.floor(max * 0.55)) end = pos + cut + 1
        if (end < line.length && end > pos + 1 && /[\uDC00-\uDFFF]/.test(line[end])) end--
      }
      // Coalesce short lines before ranking to avoid thousands of near-identical JSON rebuilds.
      const chunk = line.slice(pos,end)
      const previous = out.at(-1)
      if(previous && !previous.heading && !heading && previous.text.length + chunk.length + 1 <= max)
        previous.text += '\n' + chunk
      else out.push({ text: chunk, heading: heading && pos === 0 })
      pos = end
    }
  }
  return out
}

function fieldWords(field: string) {
  const name = field.toLowerCase()
  if (/summary|摘要|总结/.test(name)) return 'summary 总结 摘要 概览'
  if (/trap|易错|注意|陷阱/.test(name)) return 'trap 易错 陷阱 提醒'
  if (/code|代码|公式/.test(name)) return 'code 代码 公式 示例'
  return field
}

function jsonPieces(root: unknown, terms: { term: string; weight: number }[], chunkSize: number) {
  const pieces: Piece[] = []
  const byPath = new Map<string, Piece[]>()
  let order = 0
  const walk = (value: unknown, path: Path, hint: string) => {
    const key = pathKey(path)
    const field = typeof path.at(-1) === 'string' ? String(path.at(-1)) : ''
    const titleField = TITLE.test(field)
    const fieldHint = [hint, field, fieldWords(field)].filter(Boolean).join(' ').slice(0, 360)
    if (typeof value === 'string') {
      if (!value) return
      const list = byPath.get(key) ?? []
      byPath.set(key, list)
      splitText(value, chunkSize).forEach((part, sub) => {
        const heading = titleField || part.heading
        const piece: Piece = { key, sub, order: order++, text: part.text, heading, score: scoreText(part.text, fieldHint, terms) }
        pieces.push(piece)
        list.push(piece)
      })
      return
    }
    if (Array.isArray(value)) return value.forEach((item, index) => walk(item, [...path, index], hint))
    if (value && typeof value === 'object') {
      const entries = Object.entries(value as Record<string, unknown>)
      const labels = entries.flatMap(([name, item]) => typeof item === 'string' && TITLE.test(name) ? [item.slice(0, 120)] : [])
      const nextHint = [hint, ...labels].join(' ').slice(0, 320)
      entries.forEach(([name, item]) => walk(item, [...path, name], nextHint))
      return
    }
    pieces.push({ key, sub: 0, order: order++, text: String(value), heading: false, score: 0 })
  }
  walk(root, [], '')
  return { pieces, byPath }
}

function spread<T>(items: T[], count: number) {
  if (items.length <= count) return [...items]
  if (count <= 1) return items.length ? [items.at(-1)!] : []
  const indexes = new Set(Array.from({ length: count }, (_, i) => Math.round(i * (items.length - 1) / (count - 1))))
  return [...indexes].map((index) => items[index])
}

function join(parts: Piece[], index: (piece: Piece) => number) {
  let text = ''
  let previous = -2
  for (const piece of parts) {
    if (text) text += index(piece) === previous + 1 ? '\n' : '\n…\n'
    text += piece.text
    previous = index(piece)
  }
  return text
}

function choose(pieces: Piece[], selected: Set<Piece>, fits: (piece: Piece) => boolean, budget: number) {
  // Once the selection is full, avoid repeatedly serializing the entire chapter for each remaining line.
  let misses = 0
  const tried = new Set<Piece>()
  const take = (list: Piece[], cap = budget) => {
    let used = 0
    for (const piece of list) {
      if (used >= cap || misses >= 24) break
      if (tried.has(piece)) continue
      tried.add(piece)
      if (fits(piece)) {
        misses = 0
        selected.add(piece)
        used += piece.text.length
      } else misses++
    }
  }
  const relevant = pieces.filter((piece) => piece.score > 0).sort((a, b) => b.score - a.score || a.order - b.order)
  take(relevant, Math.floor(budget * 0.55))
  const body = pieces.filter((piece) => !piece.heading)
  take([...body.slice(-Math.max(1, Math.min(4, Math.floor(budget / 2500) || 1)))].reverse())
  const headings = pieces.filter((piece) => piece.heading)
  const titles = [...headings].sort((a, b) => b.score - a.score || a.order - b.order)
  take(headings.length > 1 ? [headings[0], headings.at(-1)!] : headings)
  take(titles, Math.floor(budget * 0.35))
  const span = Math.max(3, Math.min(16, Math.floor(budget / 700) || 3))
  for (const list of [spread(body, span), relevant, titles, spread(body, Math.max(span, 24)), body, pieces]) take(list)
}

function buildJson(root: unknown, byPath: Map<string, Piece[]>, picked: Map<string, Set<number>>): unknown {
  const walk = (value: unknown, path: Path): unknown => {
    const key = pathKey(path)
    const selected = picked.get(key)
    if (typeof value === 'string') {
      if (!selected?.size) return undefined
      const parts = (byPath.get(key) ?? []).filter((piece) => selected.has(piece.sub))
      return join(parts, (piece) => piece.sub)
    }
    if (value === null || typeof value !== 'object') return selected?.has(0) ? value : undefined
    if (Array.isArray(value)) {
      const list = value.map((item, index) => walk(item, [...path, index])).filter((item) => item !== undefined)
      return list.length ? list : undefined
    }
    const out: Record<string, unknown> = {}
    for (const [name, item] of Object.entries(value as Record<string, unknown>)) {
      const built = walk(item, [...path, name])
      if (built !== undefined) out[name] = built
    }
    return Object.keys(out).length ? out : undefined
  }
  return walk(root, [])
}

// Offline selection: question hits, tail key points, titles, then spread coverage.
export function prepareStudyContext(context: string, question: string, limit = 12000): string {
  const budget = Number.isNaN(limit) ? 12000 : Math.max(0, Math.floor(limit))
  if (!context || context.length <= budget) return context
  if (!budget) return ''
  const terms = questionTerms(question)
  const chunkSize = Math.max(24, Math.min(600, Math.floor(budget / 4) || 24))
  let parsed: unknown
  let isJson = true
  try { parsed = JSON.parse(context) } catch { isJson = false }
  if (isJson) {
    const { pieces, byPath } = jsonPieces(parsed, terms, chunkSize)
    const picked = new Map<string, Set<number>>()
    const selected = new Set<Piece>()
    const serialize = () => { const built = buildJson(parsed, byPath, picked); return built === undefined ? '' : JSON.stringify(built) }
    choose(pieces, selected, (piece) => {
      const set = picked.get(piece.key) ?? new Set<number>()
      set.add(piece.sub)
      picked.set(piece.key, set)
      if (serialize().length <= budget) return true
      set.delete(piece.sub)
      if (!set.size) picked.delete(piece.key)
      return false
    }, budget)
    const output = serialize()
    if (output) return output
    const empty = Array.isArray(parsed) ? '[]' : parsed && typeof parsed === 'object' ? '{}' : JSON.stringify(parsed) ?? ''
    return empty.length <= budget ? empty : ''
  }
  const raw = splitText(context, chunkSize)
  if (!raw.length) return context.slice(0, budget)
  if (!raw[0].heading) raw[0].heading = true
  const trail: string[] = []
  const pieces: Piece[] = raw.map((part, index) => {
    if (part.heading) {
      trail.push(part.text)
      if (trail.length > 2) trail.shift()
    }
    const hint = trail.join(' ')
    return { key: '', sub: index, order: index, text: part.text, heading: part.heading, score: scoreText(part.text, hint, terms) }
  })
  const selected = new Set<Piece>()
  const serialize = () => join([...selected].sort((a, b) => a.order - b.order), (piece) => piece.order)
  choose(pieces, selected, (piece) => {
    selected.add(piece)
    if (serialize().length <= budget) return true
    selected.delete(piece)
    return false
  }, budget)
  return serialize() || context.slice(0, budget)
}
