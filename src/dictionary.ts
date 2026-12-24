import { gunzipSync, strFromU8 } from 'fflate'

export function normalizeWord(input: string) {
  return input
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[‑‐]/g, '-')
    .replace(/^[\s\p{P}]+|[\s\p{P}]+$/gu, '')
    .replace(/\s+/g, ' ')
}

export function readDictionary(bytes: Uint8Array) {
  const entries = new Map<string, { word: string; phonetic: string; meaning: string }>()
  const roots = new Map<string, string>()
  for (const line of strFromU8(gunzipSync(bytes)).split('\n')) {
    if (!line) continue
    const [word, phonetic, translation, variants] = line.split('\t')
    entries.set(word, { word, phonetic, meaning: translation.replaceAll('\\n', '\n') })
    if (variants) {
      for (const form of variants.split('|')) {
        if (!roots.has(form)) roots.set(form, word)
      }
    }
  }
  // The bundled rows are sorted, so even a miss only needs a prefix search.
  const words = [...entries.keys()]
  function search(input: string) {
    const key = normalizeWord(input)
    const root = roots.get(key)
    const entry = entries.get(key) ?? (root ? entries.get(root) : undefined)
    const suggestions: string[] = []
    if (!entry && key) {
      let lo = 0,
        hi = words.length
      while (lo < hi) {
        const mid = (lo + hi) >>> 1
        if (words[mid] < key) lo = mid + 1
        else hi = mid
      }
      for (let i = lo; i < lo + 4 && words[i]?.startsWith(key); i++) suggestions.push(words[i])
    }
    return { entry, root, suggestions }
  }
  return search
}

// Unpack once, only when a reader actually looks up a word.
let search: ReturnType<typeof readDictionary> | undefined
export function offlineLookup(input: string) {
  if (!search) {
    const raw = atob(__DICTIONARY__)
    const bytes = new Uint8Array(raw.length)
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
    search = readDictionary(bytes)
  }
  return search(input)
}
