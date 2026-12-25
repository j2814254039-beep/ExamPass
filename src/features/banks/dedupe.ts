import type { Question } from '../../core/quiz.ts'

function signature(q: Question) {
  return JSON.stringify([q.type, q.stem.trim(), q.left, q.options, q.answer.values, q.source.kind])
}

export function additions(existing: Question[], incoming: Question[]) {
  const seen = new Set(existing.map(signature))
  return incoming.flatMap((q, index) => {
    const key = signature(q)
    if (seen.has(key)) return []
    seen.add(key)
    return [index]
  })
}

function grams(q: Question) {
  const s = q.stem
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\p{P}\s]/gu, '')
    .slice(0, 512)
  const tokens = new Set<string>()
  if (s.length === 1) tokens.add(s)
  for (let i = 1; i < s.length; i++) tokens.add(s.slice(i - 1, i + 1))
  return tokens
}

// Retrieve the closest existing stem per new question. Neither full banks nor notes leave this index.
export function similar(existing: Question[], incoming: Question[], indices: number[]) {
  const postings = new Map<string, number[]>()
  const sizes = existing.map((q, i) => {
    const tokens = grams(q)
    for (const token of tokens) {
      const list = postings.get(token)
      if (list) list.push(i)
      else postings.set(token, [i])
    }
    return tokens.size
  })
  const pairs: Pair[] = []
  for (const index of indices) {
    const q = incoming[index]
    const tokens = grams(q)
    const counts = new Map<number, number>()
    for (const token of tokens) {
      for (const i of postings.get(token) ?? []) {
        if (existing[i].type === q.type) counts.set(i, (counts.get(i) ?? 0) + 1)
      }
    }
    let best: Pair | undefined
    for (const [old, n] of counts) {
      const score = (2 * n) / (sizes[old] + tokens.size)
      if (score >= 0.38 && (!best || score > best.score)) best = { index, old, score }
    }
    if (best) pairs.push(best)
  }
  return pairs.sort((a, b) => b.score - a.score)
}

export type Pair = { index: number; old: number; score: number }
export const maxPairs = 20
export const maxChars = 8000
function questionData(q: Question) {
  return {
    题干: q.stem,
    左项: q.left?.map(({ id, text }) => ({ id, text })),
    选项: q.options.map(({ id, text }) => ({ id, text })),
    答案: q.answer.values,
  }
}
export function planChecks(pairs: Pair[], existing: Question[], incoming: Question[]) {
  const batches: { pairs: Pair[]; content: string }[] = []
  let tooLong = 0
  for (const pair of pairs) {
    const item = JSON.stringify({
      编号: pair.index + 1,
      题型: incoming[pair.index].type,
      新题: questionData(incoming[pair.index]),
      已有: questionData(existing[pair.old]),
    })
    if (item.length + 2 > maxChars) {
      tooLong++
      continue
    }
    const last = batches.at(-1)
    if (!last || last.pairs.length === maxPairs || last.content.length + 1 + item.length > maxChars)
      batches.push({ pairs: [pair], content: '[' + item + ']' })
    else {
      last.pairs.push(pair)
      last.content = last.content.slice(0, -1) + ',' + item + ']'
    }
  }
  return { batches, tooLong }
}

export function checkedPairs(raw: unknown, pairs: Pair[]) {
  const ids = (raw as { duplicates?: unknown } | null)?.duplicates
  if (!Array.isArray(ids) || ids.some((id) => !pairs.some((p) => p.index + 1 === id)))
    throw Error('AI 没有返回有效的核对结果，已保留全部待查题。')
  return pairs.filter((p) => ids.includes(p.index + 1))
}
