import type { Bank, Page } from '../type/quiz.ts'
import type { MaterialDoc, MaterialFocus, ChapterNote, DocEntry } from '../type/materials.ts'
import { useMemo } from 'react'
import { buildCatalog } from '../features/materials/catalog.ts'
import { getAiRequest, aiScope } from '../features/ai/requestState.ts'

export function useMaterialCatalog(
  banks: Bank[],
  materials: MaterialDoc[],
  focus: MaterialFocus | null,
  search: string,
) {
  const groups = useMemo(() => {
    if (focus) {
      const bank = banks.find((b) => b.id === focus.bankId)
      if (!bank) return []
      const [group] = buildCatalog([bank], [])
      group.files = group.files.flatMap((file) => {
        if (!focus.chapter && (!focus.file || file.file === focus.file)) return [file]
        const pages = file.pages.filter((p) => focus.pageIds.includes(p.id))
        return pages.length ? [{ ...file, pages }] : []
      })
      return [group]
    }
    return buildCatalog(banks, materials, (m) => {
      const task = getAiRequest(aiScope('generate-notes', m.id))
      return (
        task.busy ||
        !!task.error ||
        m.pages.some((p) => {
          const state = getAiRequest(aiScope('page-qa', undefined, 'mat::' + m.id, p.id))
          return state.busy || state.pending || state.value
        })
      )
    })
  }, [banks, materials, focus])
  const sources = useMemo(() => groups.flatMap((g) => g.sources), [groups])
  const entries = useMemo(() => groups.flatMap((g) => g.files), [groups])
  const query = search.trim().toLowerCase()
  const noteHits = useMemo(() => {
    if (!query) return []
    const hits: { bank: Bank | MaterialDoc; note: ChapterNote }[] = []
    for (const bank of sources) {
      for (const note of bank.notes || []) {
        const blob = [
          note.section,
          ...(bank.annotations?.['chapter:' + note.section] ?? []).map((item) => item.text),
          note.summary,
          note.trap || '',
          note.code || '',
          ...note.topics.flatMap((t) => [
            t.title,
            t.content,
            ...(t.points ?? []).flatMap((p) => [p.title, p.content]),
          ]),
        ]
          .join(' ')
          .toLowerCase()
        if (blob.includes(query)) hits.push({ bank, note })
      }
    }
    return hits
  }, [sources, query])

  const fileHits = useMemo(() => {
    if (!query) return []
    const hits: { doc: DocEntry; page: Page }[] = []
    for (const doc of entries) {
      for (const p of doc.pages) {
        if (
          doc.annotations?.['page:' + p.id]?.some((item) => item.text.toLowerCase().includes(query)) ||
          p.text.toLowerCase().includes(query) ||
          doc.file.toLowerCase().includes(query) ||
          doc.groupLabel.toLowerCase().includes(query)
        ) {
          hits.push({ doc, page: p })
        }
      }
    }
    return hits
  }, [entries, query])

  return { groups, sources, entries, query, noteHits, fileHits }
}
