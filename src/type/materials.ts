import type { Keyword, Annotations } from './reading.ts'
import type { Page, Bank, Question } from './quiz.ts'

export type MaterialSource = Bank | MaterialDoc

export type ChapterPoint = { title: string; content: string; refs?: string[] }

export type ChapterTopic = ChapterPoint & { points?: ChapterPoint[] }

export type ChapterNote = {
  usageIds?: string[]
  fallback?: boolean
  keywords?: Keyword[]
  section: string
  summary: string
  topics: ChapterTopic[]
  trap?: string
  code?: string
  refs: string[]
}

export type MaterialDoc = {
  batchId?: string
  notes?: ChapterNote[]
  annotations?: Annotations
  id: string
  name: string
  pages: Page[]
  addedAt: number
}

export type MaterialNoteHit = {
  bank: Bank | MaterialDoc
  note: ChapterNote
}

export type MaterialFileHit = {
  doc: DocEntry
  page: Page
}

export type MaterialFocus = {
  bankId: string
  file: string
  pageIds: string[]
  section?: string
  questionStem?: string
  chapter?: boolean
}

export type DocEntry = {
  key: string
  bank?: Bank
  materialId?: string
  annotations?: MaterialSource['annotations']
  groupLabel: string
  file: string
  pages: Page[]
}

export type MaterialGroup = {
  id: string
  name: string
  sources: MaterialSource[]
  files: DocEntry[]
}

export type ChapterOption = {
  section: string
  questionCount: number
  pageCount: number
  hasExistingNote: boolean
}

export type ChapterGenerationScope = {
  sections: string[]
  questions: Question[]
  pages: Page[]
}

export type ChapterNoteMerge = {
  notes: ChapterNote[]
  updated: number
  preserved: number
  fallback: number
  missing: number
  changed: boolean
}

export type Layout = 'mind' | 'tree'

export type Selection = { topic: number; point?: number }
