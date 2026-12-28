import type { MaterialDoc, ChapterNote } from '../../type/materials.ts'
import { prepare, splitTruncatedJob } from '../import/batch.ts'
import { runAiRequest, aiScope } from '../ai/requestState.ts'
import { generateDocumentNotes } from '../../api/chapters.ts'
import { LengthLimitError } from '../../api/completion.ts'

export function documentJobs(pages: MaterialDoc['pages']) {
  return prepare(pages, { mode: 'original', count: 0, templates: [], notes: '', materialOnly: true })
}

export function organizeMaterial(doc: MaterialDoc, save: (notes: ChapterNote[]) => void) {
  return runAiRequest<string>(
    aiScope('generate-notes', doc.id),
    async (_, progress) => {
      const jobs = documentJobs(doc.pages)
      const results: ChapterNote[] = []
      const names = new Set<string>()
      for (let i = 0; i < jobs.length; i++) {
        progress(`正在整理第 ${i + 1} / ${jobs.length} 批`)
        let notes: ChapterNote[]
        try {
          notes = await generateDocumentNotes(jobs[i], doc.id)
        } catch (error) {
          const parts = error instanceof LengthLimitError ? splitTruncatedJob(jobs[i], true) : []
          if (!parts.length) throw error
          jobs.splice(i--, 1, ...parts)
          continue
        }
        for (const note of notes) {
          let section = note.section
          for (let n = 2; names.has(section); n++) section = note.section + '（' + n + '）'
          names.add(section)
          results.push({ ...note, section })
        }
      }
      if (!results.length) throw Error('未能整理出章节，请检查原文。')
      save(results)
      return `已整理「${doc.name}」的 ${results.length} 章资料。`
    },
    (e) => '原文和已有笔记已保留。' + (e instanceof Error ? e.message : '整理失败，请重试。'),
  )
}
