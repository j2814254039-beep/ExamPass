import type { SourceDoc } from '../../type/import.ts'
import type { Page } from '../../type/quiz.ts'
import { textPages } from './files.ts'

export function flattenPages(docs: SourceDoc[], pasted: string, skip: Set<string>, pastedName: string): Page[] {
  const out: Page[] = []
  let seq = 0
  for (const doc of docs) {
    if (doc.error) continue
    for (const p of doc.pages) {
      if (!p.text || skip.has(`${doc.path}::${p.id}`)) continue
      out.push({ ...p, id: 'P' + ++seq, file: doc.path })
    }
  }
  if (pasted.trim()) {
    for (const p of textPages(pasted)) {
      if (!p.text) continue
      out.push({ ...p, id: 'P' + ++seq, file: pastedName })
    }
  }
  return out
}

export function docChars(doc: SourceDoc) {
  return doc.pages.reduce((s, p) => s + p.text.length, 0)
}
