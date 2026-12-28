import type { Question, Page, Review } from './quiz.ts'
import type { MergeTarget } from './banks.ts'
import type { ChapterNote } from './materials.ts'

export type ImportReadResult = {
  message: string
  toast?: { title: string; detail: string; expiresAt: number }
}

export type AnswerItem = {
  id: string
  type: Question['type']
  stem: string
  options: Question['options']
  left?: Question['left']
  section?: string
  explanation?: string
}

export type AnswerRequest = (items: AnswerItem[], bankId: string) => Promise<unknown[]>

export type AnswerProgress = { total: number; checked: number; filled: number; held: number; splits: number }

export type Mode = 'original' | 'extend' | 'style'

export type Plan = {
  materialOnly?: boolean
  merge?: MergeTarget
  mode: Mode
  generateMissingAnswers?: boolean
  count: number
  notes: string
  templates: Page[]
}

export type Job = {
  existing?: MergeTarget['outline']
  pages: Page[]
  sourcePages?: Page[]
  numbers?: string[]
  warning?: string
  shared?: string
  sampled?: boolean
  depth?: number
  label: string
  templates: Page[]
  templateOnly: boolean
  includeNotes?: boolean
  customScope?: boolean
  outline?: string
  syllabus?: string[]
  heading?: string
  preceding?: string
}

export type Result = {
  materialOnly?: boolean
  questions: Question[]
  review: Review[]
  notice: string
  recovery?: { added: number; explanations: number }
  notes?: ChapterNote[]
}

export type Part = { pages: Page[]; body: Page[]; numbers: string[]; warning?: string; shared?: string }

export type Picked = { path: string; file: () => Promise<File> }

export type SourceDoc = { path: string; pages: Page[]; error?: string }
